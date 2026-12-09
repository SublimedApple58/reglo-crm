import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { loadAvailability } from "@/lib/availability-data"
import { type Availability } from "@/lib/availability"
import { anySlots, BOOKING_MARK, type BookingData, bookingLabel, bookingSlug, bookingWeeks, type Busy, type DaySlots, DURATIONS, type Duration, freeSlots, isFree, mergeSlots, phoneDigits, TEAM, TEAM_SLUGS } from "@/lib/booking"
import { addDays } from "@/lib/availability"
import { stageChangeText } from "@/lib/constants"
import { db } from "@/lib/db"
import { activities, autoscuole, oauthTokens, users } from "@/lib/db/schema"
import { sendBookingConfirmation, sendBookingRequest } from "@/lib/email"
import { getGoogleCalendarClient } from "@/lib/google/client"
import { createFollowUp } from "@/lib/google/follow-up-events"
import { groupIdsOf } from "@/lib/groups"
import { instantFromWall, storedFromWall, wallFromInstant, wallLabel } from "@/lib/rome-time"

// Lato server delle prenotazioni online (regole in lib/booking.ts). Pagine pubbliche: niente login,
// quindi qui non si legge mai la sessione e ai client arrivano solo id, nome, colore e foto.

export type BookablePerson = { id: string; slug: string; name: string; color: string; avatar: string | null; role: string }

/** Chi riceve le prenotazioni di un link: la pagina del team (TEAM_SLUGS) o una persona sola. */
export async function peopleOf(slug: string): Promise<BookablePerson[]> {
  const all = await bookablePeople()
  return slug === TEAM ? TEAM_SLUGS.flatMap((s) => all.filter((p) => p.slug === s)) : all.filter((p) => p.slug === slug)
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

async function busyOf(userId: string): Promise<Busy[] | null> {
  const calendar = await getGoogleCalendarClient(userId)
  if (!calendar) return null
  const weeks = bookingWeeks()
  const res = await calendar.freebusy.query({
    requestBody: {
      timeMin: instantFromWall(`${weeks[0]}T00:00`).toISOString(),
      timeMax: instantFromWall(`${addDays(weeks[weeks.length - 1], 7)}T00:00`).toISOString(),
      timeZone: "Europe/Rome",
      items: [{ id: "primary" }],
    },
  })
  return (res.data.calendars?.primary?.busy ?? []).map((b) => ({ start: Date.parse(b.start!), end: Date.parse(b.end!) }))
}

type Schedule = { availability: Availability; busy: Busy[] | null }

/** Disponibilità e impegni di ognuno; con Google scollegato o in errore `busy` resta null (nessun orario). */
async function schedulesOf(people: BookablePerson[]): Promise<Record<string, Schedule>> {
  const availability = await loadAvailability(people.map((p) => p.id))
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
    .select({ id: autoscuole.id, stageId: autoscuole.stageId, assignedTo: autoscuole.assignedTo, groupId: autoscuole.groupId, isGroupPrimary: autoscuole.isGroupPrimary })
    .from(autoscuole)
    .where(
      sql`lower(${autoscuole.email}) = ${email} OR (length(${tail}) >= 8 AND right(regexp_replace(coalesce(${autoscuole.phone}, ''), '\\D', '', 'g'), 9) = ${tail})`
    )
    .orderBy(asc(autoscuole.createdAt))
    .limit(10)
  return rows.find((r) => !r.groupId || r.isGroupPrimary) ?? rows[0] ?? null
}

export type BookingResult =
  | { ok: true; when: string; meetLink: string | null; emailSent: boolean; request: boolean; salesName: string }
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

  const [sales] = await db.select({ email: users.email, phone: users.phone }).from(users).where(eq(users.id, person.id))

  // Autoscuola: quella già nel CRM, oppure una nuova assegnata al venditore scelto
  let autoscuolaId: string
  let previousStage: string | null = null
  if (existing) {
    autoscuolaId = existing.id
    previousStage = existing.stageId
  } else {
    autoscuolaId = `as_${Date.now()}`
    await db.insert(autoscuole).values({
      id: autoscuolaId,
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
  }

  // Chi segue già l'autoscuola viene invitato, così la demo compare anche sul suo calendario
  const guests = [{ email: data.email, displayName: data.name }, ...data.guests.map((email) => ({ email, displayName: "" }))]
  if (existing?.assignedTo && existing.assignedTo !== person.id) {
    const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, existing.assignedTo))
    if (owner?.email) guests.push({ email: owner.email, displayName: "" })
  }

  const start = instantFromWall(data.start)
  const end = new Date(start.getTime() + data.minutes * 60_000)
  const title = `Demo con ${data.autoscuola}`
  const crmLink = `${process.env.NEXTAUTH_URL ?? ""}/autoscuola/${autoscuolaId}`
  const details = [
    `${BOOKING_MARK} da ${data.name}`,
    `Autoscuola: ${data.autoscuola} (${data.town}, ${data.province})`,
    `Durata: ${data.minutes} min`,
    `Telefono: ${data.phone}`,
    `Email: ${data.email}`,
    ...(data.guests.length ? [`Ospiti: ${data.guests.join(", ")}`] : []),
    ...(data.notes ? [`Note: ${data.notes}`] : []),
  ].join("\n")

  const event = await calendar.events.insert({
    calendarId: "primary",
    conferenceDataVersion: 1,
    // Google manda l'invito al prospect: la demo gli arriva sul suo calendario
    sendUpdates: "all",
    requestBody: {
      summary: title,
      description: `${details}\n\nLink CRM: ${crmLink}`,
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

  await db.insert(activities).values({
    autoscuolaId,
    userId: person.id,
    type: "meeting",
    title,
    body: details,
    meetLink,
    calendarEventId: eventId,
    scheduledAt: start,
  })

  // Già nel CRM: in Appuntamento (tutto il gruppo) se non è più avanti; se non era di nessuno, al venditore scelto
  if (existing) {
    const ids = await groupIdsOf(existing.id)
    if (MOVABLE.has(existing.stageId)) {
      await db
        .update(autoscuole)
        .set({ stageId: "appuntamento", lostReason: null, recontactAt: null })
        .where(inArray(autoscuole.id, ids))
      await db.insert(activities).values({
        autoscuolaId,
        userId: person.id,
        type: "stage_change",
        title: "Stato cambiato",
        body: `${stageChangeText(previousStage, "appuntamento")}\nDemo prenotata online.`,
      })
    }
    if (!existing.assignedTo) {
      await db.update(autoscuole).set({ assignedTo: person.id }).where(and(inArray(autoscuole.id, ids), sql`${autoscuole.assignedTo} IS NULL`))
    }
  } else {
    await db.insert(activities).values({
      autoscuolaId,
      userId: person.id,
      type: "stage_change",
      title: "Stato cambiato",
      body: `${stageChangeText(null, "appuntamento")}\nNuova autoscuola: demo prenotata online.`,
    })
  }

  revalidatePath("/pipeline")
  revalidatePath(`/autoscuola/${autoscuolaId}`)

  const when = bookingLabel(data.start)
  let emailSent = false
  try {
    emailSent = await sendBookingConfirmation({
      to: data.email,
      name: data.name,
      autoscuola: data.autoscuola,
      when,
      minutes: data.minutes,
      meetLink,
      sales: { name: person.name, email: sales?.email ?? "", phone: sales?.phone ?? null },
    })
  } catch (e) {
    console.error("Email di conferma non inviata", e)
  }

  return { ok: true, when, meetLink, emailSent, request: false, salesName: person.name }
}

type Existing = Awaited<ReturnType<typeof findAutoscuola>>

/**
 * Orario fuori disponibilità: niente invito al prospect. L'autoscuola va in «Da richiamare» con il
 * richiamo adesso (in cima a Focus), e sul calendario del venditore compare la richiesta, senza ospiti:
 * il venditore chiama, conferma l'orario e fissa la demo dal CRM.
 */
async function createRequest(data: BookingData, person: BookablePerson, existing: Existing): Promise<BookingResult> {
  const [sales] = await db.select({ email: users.email, phone: users.phone }).from(users).where(eq(users.id, person.id))
  const nowWall = wallFromInstant(new Date())
  const callback = { followUpAt: storedFromWall(nowWall), callbackContact: "titolare" }

  let autoscuolaId: string
  let previousStage: string | null = null
  let moved = false
  if (existing) {
    autoscuolaId = existing.id
    previousStage = existing.stageId
    const ids = await groupIdsOf(existing.id)
    if (MOVABLE.has(existing.stageId)) {
      moved = existing.stageId !== "da_richiamare"
      await db.update(autoscuole).set({ stageId: "da_richiamare", lostReason: null, recontactAt: null, ...callback }).where(inArray(autoscuole.id, ids))
    }
    if (!existing.assignedTo) {
      await db.update(autoscuole).set({ assignedTo: person.id }).where(and(inArray(autoscuole.id, ids), sql`${autoscuole.assignedTo} IS NULL`))
    }
  } else {
    autoscuolaId = `as_${Date.now()}`
    moved = true
    await db.insert(autoscuole).values({
      id: autoscuolaId,
      name: data.autoscuola,
      owner: data.name,
      province: data.province,
      town: data.town,
      phone: data.phone,
      email: data.email,
      stageId: "da_richiamare",
      assignedTo: person.id,
      pipelineValue: 0,
      students: 0,
      lastContact: 0,
      ...callback,
    })
  }

  const when = bookingLabel(data.start)
  const details = [
    `Richiesta online da ${data.name}: demo ${when} (${data.minutes} min), fuori dagli orari liberi. Da confermare.`,
    `Autoscuola: ${data.autoscuola} (${data.town}, ${data.province})`,
    `Telefono: ${data.phone}`,
    `Email: ${data.email}`,
    ...(data.guests.length ? [`Ospiti: ${data.guests.join(", ")}`] : []),
    ...(data.notes ? [`Note: ${data.notes}`] : []),
  ].join("\n")

  await db.insert(activities).values({
    autoscuolaId,
    userId: person.id,
    type: moved ? "stage_change" : "note",
    title: moved ? "Stato cambiato" : "Richiesta di demo",
    body: moved
      ? `${stageChangeText(previousStage, "da_richiamare")}\nRichiamo programmato: ${wallLabel(nowWall)} · Titolare\n${details}`
      : details,
  })

  // Promemoria sul calendario del venditore, senza ospiti: nessun invito parte
  try {
    const calendar = await getGoogleCalendarClient(person.id)
    if (calendar) {
      const start = instantFromWall(data.start)
      await calendar.events.insert({
        calendarId: "primary",
        sendUpdates: "none",
        requestBody: {
          summary: `Richiesta demo: ${data.autoscuola} (da confermare)`,
          description: `${details}\n\nLink CRM: ${process.env.NEXTAUTH_URL ?? ""}/autoscuola/${autoscuolaId}`,
          start: { dateTime: start.toISOString(), timeZone: "Europe/Rome" },
          end: { dateTime: new Date(start.getTime() + data.minutes * 60_000).toISOString(), timeZone: "Europe/Rome" },
          status: "tentative",
          transparency: "transparent",
          colorId: "5",
          extendedProperties: { private: { crmRequest: "1", crmAutoscuola: autoscuolaId } },
        },
      })
    }
  } catch (e) {
    console.error("Richiesta non messa in calendario", e)
  }

  revalidatePath("/pipeline")
  revalidatePath(`/autoscuola/${autoscuolaId}`)

  let emailSent = false
  try {
    emailSent = await sendBookingRequest({
      to: data.email,
      name: data.name,
      autoscuola: data.autoscuola,
      when,
      minutes: data.minutes,
      meetLink: null,
      sales: { name: person.name, email: sales?.email ?? "", phone: sales?.phone ?? null },
    })
  } catch (e) {
    console.error("Email di richiesta non inviata", e)
  }

  return { ok: true, when, meetLink: null, emailSent, request: true, salesName: person.name }
}
