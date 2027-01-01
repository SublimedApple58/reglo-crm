import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { loadAvailability } from "@/lib/availability-data"
import { type Availability } from "@/lib/availability"
import { FIXED_GUESTS, TEAM_LINK_OWNERS, anySlots, BOOKING_MARK, type BookingData, bookingLabel, bookingSlug, bookingWeeks, type Busy, type DaySlots, DURATIONS, type Duration, freeSlots, isFree, mergeSlots, phoneDigits, TEAM, TEAM_SLUGS } from "@/lib/booking"
import { addDays } from "@/lib/availability"
import { stageChangeText } from "@/lib/constants"
import { db } from "@/lib/db"
import { activities, autoscuole, notifications, oauthTokens, users } from "@/lib/db/schema"
import { type RequestData } from "@/lib/notifications"
import { sendBookingConfirmation, sendBookingRequest } from "@/lib/email"
import { getGoogleCalendarClient } from "@/lib/google/client"
import { createFollowUp } from "@/lib/google/follow-up-events"
import { groupIdsOf } from "@/lib/groups"
import { instantFromWall } from "@/lib/rome-time"
import { CRM_URL } from "@/lib/crm-url"
import { demoToken, manageUrl } from "@/lib/booking-token"

// Lato server delle prenotazioni online (regole in lib/booking.ts). Pagine pubbliche: niente login,
// quindi qui non si legge mai la sessione e ai client arrivano solo id, nome, colore e foto.

export type BookablePerson = { id: string; slug: string; name: string; color: string; avatar: string | null; role: string }

/** Chi riceve le prenotazioni di un link: la pagina del team (TEAM_SLUGS) o una persona sola. */
export async function peopleOf(slug: string): Promise<BookablePerson[]> {
  const all = await bookablePeople()
  const team = () => TEAM_SLUGS.flatMap((s) => all.filter((p) => p.slug === s))
  if (slug === TEAM) return team()
  const own = all.filter((p) => p.slug === slug)
  // Il link personale di chi ha quello del team prenota sul team
  return own.some((p) => TEAM_LINK_OWNERS.includes(p.id)) ? team() : own
}

/** Stati da cui una prenotazione porta in Appuntamento: più avanti nel percorso non si torna indietro. */
const MOVABLE = new Set(["da_chiamare", "non_risponde", "da_richiamare", "no_show", "da_risentire", "nuove_features", "non_interessato", "non_chiuso", "non_valido", "ex_cliente"])

/** Utenti attivi con Google collegato: gli unici che possono ricevere prenotazioni. */
export async function bookablePeople(): Promise<BookablePerson[]> {
  const all = await db
    .select({ id: users.id, name: users.name, color: users.color, avatar: users.avatar, role: users.role })
    .from(users)
    .where(eq(users.active, true))
    .orderBy(asc(users.createdAt))
  const tokens = await db.select({ userId: oauthTokens.userId }).from(oauthTokens).where(eq(oauthTokens.provider, "google"))
  const connected = new Set(tokens.map((t) => t.userId))
  return all.filter((p) => connected.has(p.id)).map((p) => ({ ...p, slug: bookingSlug(p, all) }))
}

/**
 * Impegni su Google, letti evento per evento (non con freebusy) per poter saltare quelli del CRM che non
 * occupano il sales: i richiami «Richiamare …» (`crmCallbackOf`) e i follow up «Conferma demo»
 * (`crmFollowUpOf`), brevi telefonate che non devono togliere orari alle prenotazioni (Gabriele, 11/12/2026).
 * Come freebusy: contano solo gli eventi «occupato» (non «libero»), non rifiutati, anche di un giorno intero.
 */
async function busyOf(userId: string): Promise<Busy[] | null> {
  const calendar = await getGoogleCalendarClient(userId)
  if (!calendar) return null
  const weeks = bookingWeeks()
  const out: Busy[] = []
  let pageToken: string | undefined
  do {
    const res = await calendar.events.list({
      calendarId: "primary",
      timeMin: instantFromWall(`${weeks[0]}T00:00`).toISOString(),
      timeMax: instantFromWall(`${addDays(weeks[weeks.length - 1], 7)}T00:00`).toISOString(),
      singleEvents: true,
      maxResults: 2500,
      pageToken,
      fields: "nextPageToken,items(status,transparency,start,end,attendees(self,responseStatus),extendedProperties/private)",
    })
    for (const e of res.data.items ?? []) {
      if (e.status === "cancelled" || e.transparency === "transparent") continue
      const crm = e.extendedProperties?.private
      if (crm?.crmCallbackOf || crm?.crmFollowUpOf) continue
      if (e.attendees?.some((a) => a.self && a.responseStatus === "declined")) continue
      const start = e.start?.dateTime ? Date.parse(e.start.dateTime) : e.start?.date ? instantFromWall(`${e.start.date}T00:00`).getTime() : NaN
      const end = e.end?.dateTime ? Date.parse(e.end.dateTime) : e.end?.date ? instantFromWall(`${e.end.date}T00:00`).getTime() : NaN
      if (Number.isFinite(start) && Number.isFinite(end)) out.push({ start, end })
    }
    pageToken = res.data.nextPageToken ?? undefined
  } while (pageToken)
  return out
}

type Schedule = { availability: Availability; busy: Busy[] | null }

/** Disponibilità e impegni di ognuno; con Google scollegato o in errore `busy` resta null (nessun orario). */
async function schedulesOf(people: BookablePerson[]): Promise<Record<string, Schedule>> {
  const availability = await loadAvailability(people.map((p) => p.id), "booking")
  const entries = await Promise.all(
    people.map(async (p) => {
      try {
        return [p.id, { availability: availability[p.id], busy: await busyOf(p.id) }] as const
      } catch (e) {
        console.error("Orari di prenotazione non letti", p.id, e)
        return [p.id, { availability: availability[p.id], busy: null }] as const
      }
    })
  )
  return Object.fromEntries(entries)
}

const slotsFrom = (s: Schedule, minutes: Duration) => (s.busy ? freeSlots(s.availability, s.busy, new Date(), minutes) : [])

/** Orari liberi di una persona sola (Riprogramma: la demo resta allo stesso venditore). */
export async function freeSlotsOf(person: BookablePerson, minutes: Duration) {
  const schedules = await schedulesOf([person])
  return slotsFrom(schedules[person.id], minutes)
}

export type SlotsByDuration = Record<Duration, DaySlots[]>

/** Orari liberi del link per ogni durata, uniti se sono più persone. */
export async function slotsOfLink(people: BookablePerson[]): Promise<SlotsByDuration> {
  const schedules = await schedulesOf(people)
  return Object.fromEntries(
    DURATIONS.map((m) => [m, mergeSlots(people.map((p) => slotsFrom(schedules[p.id], m)))])
  ) as SlotsByDuration
}

/** Autoscuola già nel CRM con la stessa email o lo stesso telefono, sede principale se in un gruppo. */
async function findAutoscuola(email: string, phone: string) {
  const digits = phoneDigits(phone)
  const tail = digits.slice(-9)
  const rows = await db
    .select({ id: autoscuole.id, name: autoscuole.name, owner: autoscuole.owner, phone: autoscuole.phone, email: autoscuole.email, stageId: autoscuole.stageId, assignedTo: autoscuole.assignedTo, groupId: autoscuole.groupId, isGroupPrimary: autoscuole.isGroupPrimary })
    .from(autoscuole)
    .where(
      sql`lower(${autoscuole.email}) = ${email} OR (length(${tail}) >= 8 AND right(regexp_replace(coalesce(${autoscuole.phone}, ''), '\\D', '', 'g'), 9) = ${tail})`
    )
    .orderBy(asc(autoscuole.createdAt))
    .limit(10)
  return rows.find((r) => !r.groupId || r.isGroupPrimary) ?? rows[0] ?? null
}

export type BookingResult =
  | { ok: true; when: string; meetLink: string | null; emailSent: boolean; request: boolean; salesName: string; token: string | null }
  | { ok: false; error: string; taken?: boolean }

/** Tra chi può prendere la demo: chi segue già l'autoscuola, altrimenti uno a caso (le demo si dividono). */
function pick(candidates: BookablePerson[], assignedTo: string | null | undefined) {
  return candidates.find((p) => p.id === assignedTo) ?? candidates[Math.floor(Math.random() * candidates.length)]
}

export async function createBooking(data: BookingData): Promise<BookingResult> {
  const people = await peopleOf(data.slug)
  if (people.length === 0) return { ok: false, error: "Questo link non è più attivo." }

  // Si ricontrolla l'orario al momento della conferma: intanto potrebbe averlo preso qualcun altro
  const schedules = await schedulesOf(people)
  const free = people.filter((p) => isFree(slotsFrom(schedules[p.id], data.minutes), data.start))
  const existing = await findAutoscuola(data.email, data.phone)

  if (free.length === 0) {
    if (!data.request) return { ok: false, taken: true, error: "Questo orario non è più libero: sceglietene un altro." }
    if (!isFree(anySlots(new Date(), data.minutes), data.start)) return { ok: false, error: "Scegliete un altro orario." }
    return createRequest(data, pick(people, existing?.assignedTo), existing)
  }

  const person = pick(free, existing?.assignedTo)
  const calendar = await getGoogleCalendarClient(person.id)
  if (!calendar) return { ok: false, error: "Le prenotazioni sono momentaneamente chiuse. Riprovate più tardi." }

  const autoscuolaId = await placeInAppuntamento(data, person, existing, "Demo prenotata online.")
  const demo = toRequestData(data, null)
  const { meetLink, activityId } = await scheduleDemo(calendar, person.id, autoscuolaId, existing?.assignedTo ?? null, demo)

  revalidatePath("/pipeline")
  revalidatePath(`/autoscuola/${autoscuolaId}`)

  const when = bookingLabel(data.start)
  const emailSent = await confirmationEmail(person.id, person.name, demo, meetLink, activityId)
  return { ok: true, when, meetLink, emailSent, request: false, salesName: person.name, token: demoToken(activityId) }
}

type Existing = Awaited<ReturnType<typeof findAutoscuola>>
type Calendar = NonNullable<Awaited<ReturnType<typeof getGoogleCalendarClient>>>

function toRequestData(data: BookingData, eventId: string | null): RequestData {
  return {
    start: data.start,
    minutes: data.minutes,
    name: data.name,
    email: data.email,
    phone: data.phone,
    autoscuola: data.autoscuola,
    town: data.town,
    province: data.province,
    guests: data.guests,
    notes: data.notes ?? "",
    eventId,
  }
}

function detailsOf(d: RequestData) {
  return [
    `${BOOKING_MARK} da ${d.name}`,
    `Autoscuola: ${d.autoscuola}${[d.town, d.province].filter(Boolean).length ? ` (${[d.town, d.province].filter(Boolean).join(", ")})` : ""}`,
    `Durata: ${d.minutes} min`,
    `Telefono: ${d.phone}`,
    `Email: ${d.email}`,
    ...(d.guests.length ? [`Ospiti: ${d.guests.join(", ")}`] : []),
    ...(d.notes ? [`Note: ${d.notes}`] : []),
  ].join("\n")
}

/**
 * L'autoscuola della prenotazione va in Appuntamento (anche con una richiesta fuori orario, Gabriele
 * 10/12/2026): quella già nel CRM, con i dati mancanti completati, oppure una nuova del venditore scelto.
 */
async function placeInAppuntamento(data: BookingData, person: BookablePerson, existing: Existing, why: string) {
  if (!existing) {
    const id = `as_${Date.now()}`
    await db.insert(autoscuole).values({
      id,
      name: data.autoscuola,
      owner: data.name,
      province: data.province,
      town: data.town,
      phone: data.phone,
      email: data.email,
      stageId: "appuntamento",
      assignedTo: person.id,
      pipelineValue: 0,
      students: 0,
      lastContact: 0,
    })
    await db.insert(activities).values({
      autoscuolaId: id,
      userId: person.id,
      type: "stage_change",
      title: "Stato cambiato",
      body: `${stageChangeText(null, "appuntamento")}\nNuova autoscuola. ${why}`,
      source: "prenotazione",
    })
    return id
  }

  // Già nel CRM: in Appuntamento (tutto il gruppo) se non è più avanti; se non era di nessuno, al venditore scelto
  const ids = await groupIdsOf(existing.id)
  if (MOVABLE.has(existing.stageId)) {
    await db
      .update(autoscuole)
      .set({ stageId: "appuntamento", lostReason: null, recontactAt: null, followUpAt: null })
      .where(inArray(autoscuole.id, ids))
    await db.insert(activities).values({
      autoscuolaId: existing.id,
      userId: person.id,
      type: "stage_change",
      title: "Stato cambiato",
      body: `${stageChangeText(existing.stageId, "appuntamento")}\n${why}`,
      source: "prenotazione",
    })
  }
  if (!existing.assignedTo) {
    await db.update(autoscuole).set({ assignedTo: person.id }).where(and(inArray(autoscuole.id, ids), sql`${autoscuole.assignedTo} IS NULL`))
  }
  await mergeContact(existing, data, existing.assignedTo ?? person.id)
  return existing.id
}

/**
 * Dati scritti dal prospect: riempiono solo i campi vuoti della scheda. Quelli diversi dai dati del CRM
 * non sovrascrivono niente: finiscono in una nota nello storico della scheda, mai nell'evento Google
 * (lo legge anche il prospect).
 */
async function mergeContact(existing: NonNullable<Existing>, data: BookingData, userId: string) {
  const fill: Partial<typeof autoscuole.$inferInsert> = {}
  const added: string[] = []
  const different: string[] = []
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

  if (!existing.owner?.trim()) {
    fill.owner = data.name
    added.push(`Titolare: ${data.name}`)
  } else if (!same(existing.owner, data.name)) different.push(`Nome: ${data.name} (nel CRM: ${existing.owner})`)

  if (!existing.phone?.trim()) {
    fill.phone = data.phone
    added.push(`Telefono: ${data.phone}`)
  } else if (phoneDigits(existing.phone).slice(-9) !== phoneDigits(data.phone).slice(-9)) {
    different.push(`Telefono: ${data.phone} (nel CRM: ${existing.phone})`)
  }

  if (!existing.email?.trim()) {
    fill.email = data.email
    added.push(`Email: ${data.email}`)
  } else if (!same(existing.email, data.email)) different.push(`Email: ${data.email} (nel CRM: ${existing.email})`)

  if (!same(existing.name, data.autoscuola)) different.push(`Autoscuola: ${data.autoscuola} (nel CRM: ${existing.name})`)

  if (added.length) await db.update(autoscuole).set(fill).where(eq(autoscuole.id, existing.id))
  if (!added.length && !different.length) return
  await db.insert(activities).values({
    autoscuolaId: existing.id,
    userId,
    type: "note",
    title: "Dati dalla prenotazione online",
    body: [
      ...(added.length ? ["Aggiunti alla scheda:", ...added] : []),
      ...(different.length ? ["Diversi da quelli nel CRM (non cambiati):", ...different] : []),
    ].join("\n"),
    source: "prenotazione",
  })
}

/**
 * La demo vera: evento Google con Meet sul calendario del venditore, il prospect e gli ospiti invitati
 * (Google manda l'invito), follow up automatico e riga nello storico. Usata dalla prenotazione e dalla
 * conferma di una richiesta dalla campanella.
 */
export async function scheduleDemo(calendar: Calendar, salesId: string, autoscuolaId: string, followerId: string | null, d: RequestData) {
  // Chi segue già l'autoscuola viene invitato, così la demo compare anche sul suo calendario
  const guests = [{ email: d.email, displayName: d.name }, ...d.guests.map((email) => ({ email, displayName: "" }))]
  // Più l'ospite fisso del venditore (Daniel → Gabriele Torta, FIXED_GUESTS), una volta sola
  for (const extra of [followerId, FIXED_GUESTS[salesId]]) {
    if (!extra || extra === salesId) continue
    const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, extra))
    if (owner?.email && !guests.some((g) => g.email.toLowerCase() === owner.email.toLowerCase())) guests.push({ email: owner.email, displayName: "" })
  }

  const start = instantFromWall(d.start)
  const end = new Date(start.getTime() + d.minutes * 60_000)
  const title = `Demo con ${d.autoscuola}`
  const details = detailsOf(d)
  const event = await calendar.events.insert({
    calendarId: "primary",
    conferenceDataVersion: 1,
    // Google manda l'invito al prospect: la demo gli arriva sul suo calendario
    sendUpdates: "all",
    requestBody: {
      summary: title,
      description: `${details}\n\nLink CRM: ${CRM_URL}/autoscuola/${autoscuolaId}`,
      start: { dateTime: start.toISOString(), timeZone: "Europe/Rome" },
      end: { dateTime: end.toISOString(), timeZone: "Europe/Rome" },
      attendees: guests.map((g) => ({ email: g.email, ...(g.displayName ? { displayName: g.displayName } : {}) })),
      conferenceData: { createRequest: { requestId: `reglo-prenota-${Date.now()}`, conferenceSolutionKey: { type: "hangoutsMeet" } } },
      extendedProperties: { private: { crmKind: "demo", crmBooking: "1", crmAutoscuola: autoscuolaId } },
    },
  })
  const eventId = event.data.id ?? null
  const meetLink = event.data.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri ?? null

  if (eventId) {
    try {
      await createFollowUp(calendar, { id: eventId, title, start, autoscuolaId })
    } catch (e) {
      console.error("Follow up automatico non creato", e)
    }
  }

  const [activity] = await db
    .insert(activities)
    .values({
      autoscuolaId,
      userId: salesId,
      type: "meeting",
      title,
      body: details,
      meetLink,
      calendarEventId: eventId,
      scheduledAt: start,
      plannedMinutes: d.minutes,
      source: "prenotazione",
    })
    .returning({ id: activities.id })

  // Nell'invito il link per spostarla o annullarla (lo legge il prospect), come Cal.com
  if (eventId) {
    try {
      await calendar.events.patch({
        calendarId: "primary",
        eventId,
        sendUpdates: "none",
        requestBody: { description: `${details}\n\nPer spostare o annullare la demo: ${manageUrl(activity.id)}\n\nLink CRM: ${CRM_URL}/autoscuola/${autoscuolaId}` },
      })
    } catch (e) {
      console.error("Link di gestione non messo nell'invito", e)
    }
  }
  return { eventId, meetLink, activityId: activity.id }
}

/** Email di conferma al prospect (Resend; senza chiave non parte niente). */
export async function confirmationEmail(salesId: string, salesName: string, d: RequestData, meetLink: string | null, activityId: number) {
  const [sales] = await db.select({ email: users.email, phone: users.phone }).from(users).where(eq(users.id, salesId))
  try {
    return await sendBookingConfirmation({
      to: d.email,
      name: d.name,
      autoscuola: d.autoscuola,
      when: bookingLabel(d.start),
      minutes: d.minutes as Duration,
      meetLink,
      manageLink: manageUrl(activityId),
      sales: { name: salesName, email: sales?.email ?? "", phone: sales?.phone ?? null },
    })
  } catch (e) {
    console.error("Email di conferma non inviata", e)
    return false
  }
}

/**
 * Orario fuori disponibilità (Gabriele, 10/12/2026): l'autoscuola va comunque in Appuntamento, al
 * venditore arriva la richiesta nella campanella (la card in Pipeline ha il riquadro giallo finché non la
 * gestisce) e sul suo calendario compare «Richiesta demo … (da confermare)», senza ospiti. Al prospect
 * nessun invito: solo l'email «abbiamo ricevuto la richiesta». L'invito parte quando il venditore conferma.
 */
async function createRequest(data: BookingData, person: BookablePerson, existing: Existing): Promise<BookingResult> {
  const when = bookingLabel(data.start)
  const autoscuolaId = await placeInAppuntamento(data, person, existing, `Richiesta online: demo ${when} fuori dagli orari liberi, da confermare.`)
  const salesId = existing?.assignedTo ?? person.id
  const salesName = salesId === person.id ? person.name : ((await db.select({ name: users.name }).from(users).where(eq(users.id, salesId)))[0]?.name ?? person.name)
  const details = detailsOf(toRequestData(data, null))

  // Promemoria sul calendario del venditore, senza ospiti: nessun invito parte
  let eventId: string | null = null
  try {
    const calendar = await getGoogleCalendarClient(salesId)
    if (calendar) {
      const start = instantFromWall(data.start)
      const event = await calendar.events.insert({
        calendarId: "primary",
        sendUpdates: "none",
        requestBody: {
          summary: `Richiesta demo: ${data.autoscuola} (da confermare)`,
          description: `${details}\n\nLink CRM: ${CRM_URL}/autoscuola/${autoscuolaId}`,
          start: { dateTime: start.toISOString(), timeZone: "Europe/Rome" },
          end: { dateTime: new Date(start.getTime() + data.minutes * 60_000).toISOString(), timeZone: "Europe/Rome" },
          status: "tentative",
          transparency: "transparent",
          colorId: "5",
          extendedProperties: { private: { crmRequest: "1", crmAutoscuola: autoscuolaId } },
        },
      })
      eventId = event.data.id ?? null
    }
  } catch (e) {
    console.error("Richiesta non messa in calendario", e)
  }

  await db.insert(notifications).values({ userId: salesId, kind: "richiesta", autoscuolaId, data: toRequestData(data, eventId) })
  await db.insert(activities).values({
    autoscuolaId,
    userId: salesId,
    type: "note",
    title: "Richiesta di demo",
    body: `Richiesta online da ${data.name}: demo ${when} (${data.minutes} min), fuori dagli orari liberi. Da confermare dalla campanella.\n${details}`,
    source: "prenotazione",
  })

  revalidatePath("/pipeline")
  revalidatePath(`/autoscuola/${autoscuolaId}`)

  const [sales] = await db.select({ email: users.email, phone: users.phone }).from(users).where(eq(users.id, salesId))
  let emailSent = false
  try {
    emailSent = await sendBookingRequest({
      to: data.email,
      name: data.name,
      autoscuola: data.autoscuola,
      when,
      minutes: data.minutes,
      meetLink: null,
      sales: { name: salesName, email: sales?.email ?? "", phone: sales?.phone ?? null },
    })
  } catch (e) {
    console.error("Email di richiesta non inviata", e)
  }

  return { ok: true, when, meetLink: null, emailSent, request: true, salesName, token: null }
}
