import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { loadAvailability } from "@/lib/availability-data"
import { BOOKING_MARK, BOOKING_MINUTES, type BookingData, bookingLabel, bookingSlug, bookingWeeks, type Busy, type DaySlots, freeSlots, isFree, phoneDigits } from "@/lib/booking"
import { addDays } from "@/lib/availability"
import { stageChangeText } from "@/lib/constants"
import { db } from "@/lib/db"
import { activities, autoscuole, oauthTokens, users } from "@/lib/db/schema"
import { sendBookingConfirmation } from "@/lib/email"
import { getGoogleCalendarClient } from "@/lib/google/client"
import { createFollowUp } from "@/lib/google/follow-up-events"
import { groupIdsOf } from "@/lib/groups"
import { instantFromWall } from "@/lib/rome-time"

// Lato server delle prenotazioni online (regole in lib/booking.ts). Pagine pubbliche: niente login,
// quindi qui non si legge mai la sessione e ai client arrivano solo id, nome, colore e foto.

export type BookablePerson = { id: string; slug: string; name: string; color: string; avatar: string | null; role: string }

/** Chi compare nella pagina del team (/prenota): i venditori. Gli altri hanno solo il link personale. */
export const TEAM_ROLES = new Set(["sales", "both"])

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

/** Orari liberi di ognuno; chi non ha disponibilità o ha Google scollegato resta senza orari. */
export async function slotsOf(people: BookablePerson[]): Promise<Record<string, DaySlots[]>> {
  const availability = await loadAvailability(people.map((p) => p.id))
  const entries = await Promise.all(
    people.map(async (p) => {
      try {
        const busy = await busyOf(p.id)
        return [p.id, busy ? freeSlots(availability[p.id], busy) : []] as const
      } catch (e) {
        console.error("Orari di prenotazione non letti", p.id, e)
        return [p.id, []] as const
      }
    })
  )
  return Object.fromEntries(entries)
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
  | { ok: true; when: string; meetLink: string | null; emailSent: boolean }
  | { ok: false; error: string; taken?: boolean }

export async function createBooking(data: BookingData): Promise<BookingResult> {
  const people = await bookablePeople()
  const person = people.find((p) => p.slug === data.slug)
  if (!person) return { ok: false, error: "Questo link non è più attivo." }

  // Si ricontrolla l'orario al momento della conferma: intanto potrebbe averlo preso qualcun altro
  const slots = (await slotsOf([person]))[person.id]
  if (!isFree(slots, data.start)) return { ok: false, taken: true, error: "Questo orario non è più libero: sceglietene un altro." }

  const calendar = await getGoogleCalendarClient(person.id)
  if (!calendar) return { ok: false, error: "Le prenotazioni sono momentaneamente chiuse. Riprovate più tardi." }

  const [sales] = await db.select({ email: users.email, phone: users.phone }).from(users).where(eq(users.id, person.id))

  // Autoscuola: quella già nel CRM, oppure una nuova assegnata al venditore scelto
  const existing = await findAutoscuola(data.email, data.phone)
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
  const guests = [{ email: data.email, displayName: data.name }]
  if (existing?.assignedTo && existing.assignedTo !== person.id) {
    const [owner] = await db.select({ email: users.email }).from(users).where(eq(users.id, existing.assignedTo))
    if (owner?.email) guests.push({ email: owner.email, displayName: "" })
  }

  const start = instantFromWall(data.start)
  const end = new Date(start.getTime() + BOOKING_MINUTES * 60_000)
  const title = `Demo con ${data.autoscuola}`
  const crmLink = `${process.env.NEXTAUTH_URL ?? ""}/autoscuola/${autoscuolaId}`
  const details = [
    `${BOOKING_MARK} da ${data.name}`,
    `Autoscuola: ${data.autoscuola} (${data.town}, ${data.province})`,
    `Telefono: ${data.phone}`,
    `Email: ${data.email}`,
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
      meetLink,
      sales: { name: person.name, email: sales?.email ?? "", phone: sales?.phone ?? null },
    })
  } catch (e) {
    console.error("Email di conferma non inviata", e)
  }

  return { ok: true, when, meetLink, emailSent }
}
