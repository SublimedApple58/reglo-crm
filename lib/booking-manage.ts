import { and, eq, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { BOOKING_MARK, bookingLabel, type Duration, isDuration } from "@/lib/booking"
import { bookablePeople, freeSlotsOf } from "@/lib/booking-server"
import { isFree } from "@/lib/booking"
import { stageChangeText } from "@/lib/constants"
import { db } from "@/lib/db"
import { activities, autoscuole, focusOutcomes, notifications, users } from "@/lib/db/schema"
import { sendBookingCancelled, sendBookingConfirmation } from "@/lib/email"
import { CRM_URL } from "@/lib/crm-url"
import { getGoogleCalendarClient } from "@/lib/google/client"
import { createFollowUp, syncFollowUp } from "@/lib/google/follow-up-events"
import { groupIdsOf } from "@/lib/groups"
import { demoIdOf as idOf, manageUrl } from "@/lib/booking-token"
import { instantFromWall, wallFromInstant } from "@/lib/rome-time"

// Riprogramma e Annulla di una demo prenotata online (Gabriele, 10/12/2026, come Cal.com).
// Il prospect arriva con un link personale /prenota/demo/<token> (email di conferma, promemoria,
// invito Google, pagina dopo la prenotazione). Il token è l'id dell'attività della demo firmato con
// AUTH_SECRET (lib/booking-token.ts): niente colonne nuove nel database e nessuno indovina il link di un altro.

/** Riga aggiunta all'attività della demo quando il prospect la annulla: la pagina ne legge il motivo. */
const CANCEL_MARK = "Annullata dal cliente"

/** Righe scritte dalla prenotazione nell'attività (detailsOf in booking-server). */
function details(body: string) {
  const lines = body.split("\n")
  const get = (p: string) => lines.find((l) => l.startsWith(p))?.slice(p.length).trim() ?? ""
  const school = get("Autoscuola: ")
  const minutes = Number(get("Durata: ").replace(/\D/g, ""))
  const cancelLine = lines.find((l) => l.startsWith(`${CANCEL_MARK}`))
  return {
    name: lines[0].startsWith(`${BOOKING_MARK} da `) ? lines[0].slice(`${BOOKING_MARK} da `.length) : "",
    email: get("Email: "),
    phone: get("Telefono: "),
    autoscuola: school.replace(/\s*\([^)]*\)\s*$/, ""),
    guests: get("Ospiti: ").split(",").map((g) => g.trim()).filter(Boolean),
    minutes: (isDuration(minutes) ? minutes : 45) as Duration,
    cancelReason: cancelLine ? cancelLine.slice(CANCEL_MARK.length).replace(/^[:.\s]+/, "") : null,
    cancelledByClient: !!cancelLine,
  }
}

export type ManagedDemo = {
  token: string
  state: "scheduled" | "cancelled" | "past"
  /** Ora italiana «YYYY-MM-DDTHH:mm». */
  start: string
  minutes: Duration
  name: string
  email: string
  guests: string[]
  autoscuola: string
  meetLink: string | null
  sales: { name: string; email: string; slug: string | null }
  cancelReason: string | null
  cancelledBy: string
}

async function demoRow(id: number) {
  const [row] = await db
    .select({ a: activities, salesName: users.name, salesEmail: users.email })
    .from(activities)
    .innerJoin(users, eq(activities.userId, users.id))
    .where(and(eq(activities.id, id), eq(activities.type, "meeting")))
  if (!row || !row.a.scheduledAt || !(row.a.body ?? "").startsWith(`${BOOKING_MARK} da `)) return null
  return row
}

export async function loadDemo(token: string): Promise<ManagedDemo | null> {
  const id = idOf(token)
  if (!id) return null
  const row = await demoRow(id)
  if (!row) return null
  const d = details(row.a.body ?? "")
  const start = row.a.scheduledAt!
  const person = (await bookablePeople()).find((p) => p.id === row.a.userId)
  const state = row.a.status === "cancelled" ? "cancelled" : start.getTime() + d.minutes * 60_000 < Date.now() || row.a.status === "completed" ? "past" : "scheduled"
  return {
    token,
    state,
    start: wallFromInstant(start),
    minutes: d.minutes,
    name: d.name,
    email: d.email,
    guests: d.guests,
    autoscuola: d.autoscuola,
    meetLink: row.a.meetLink,
    sales: { name: row.salesName, email: row.salesEmail, slug: person?.slug ?? null },
    cancelReason: d.cancelReason,
    cancelledBy: d.cancelledByClient ? d.email || d.name : row.salesName,
  }
}

/** Avviso nella campanella del venditore: dati come una richiesta, più il motivo o l'orario di prima. */
async function notifySales(kind: "annullata" | "spostata", salesId: string, autoscuolaId: string, d: ReturnType<typeof details>, start: string, extra: { reason?: string; from?: string }) {
  await db.insert(notifications).values({
    userId: salesId,
    kind,
    autoscuolaId,
    status: "info",
    data: { start, minutes: d.minutes, name: d.name, email: d.email, phone: d.phone, autoscuola: d.autoscuola, town: "", province: "", guests: d.guests, notes: "", eventId: null, ...extra },
  })
}

export async function cancelDemo(token: string, reason: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const id = idOf(token)
  const row = id ? await demoRow(id) : null
  if (!row) return { ok: false, error: "Questa prenotazione non esiste più." }
  if (row.a.status !== "scheduled" || row.a.scheduledAt!.getTime() < Date.now()) return { ok: false, error: "Questa demo non si può più annullare." }
  const why = reason.replace(/\s+/g, " ").trim().slice(0, 500)

  // Prima si segna annullata: due clic veloci non fanno due volte il resto
  const body = `${row.a.body}\n${CANCEL_MARK}${why ? `: ${why}` : ""}`
  const done = await db
    .update(activities)
    .set({ status: "cancelled", body })
    .where(and(eq(activities.id, row.a.id), eq(activities.status, "scheduled")))
    .returning({ id: activities.id })
  if (done.length === 0) return { ok: false, error: "Questa demo è già stata annullata." }

  const d = details(row.a.body ?? "")
  const start = wallFromInstant(row.a.scheduledAt!)
  const autoscuolaId = row.a.autoscuolaId

  // Google: via la demo e il suo follow up; Google avvisa il prospect e gli ospiti
  if (row.a.calendarEventId) {
    try {
      const calendar = await getGoogleCalendarClient(row.a.userId)
      if (calendar) {
        await syncFollowUp(calendar, row.a.calendarEventId, { remove: true })
        await calendar.events.delete({ calendarId: "primary", eventId: row.a.calendarEventId, sendUpdates: "all" })
      }
    } catch (e) {
      console.error("Demo annullata: evento Google non tolto", e)
    }
    await db.delete(focusOutcomes).where(eq(focusOutcomes.calendarEventId, row.a.calendarEventId))
  }

  await db.insert(activities).values({
    autoscuolaId,
    userId: row.a.userId,
    type: "note",
    title: "Demo annullata dal cliente",
    body: `${d.name || "Il cliente"} ha annullato la demo di ${bookingLabel(start)}.${why ? `\nMotivo: ${why}` : ""}`,
    source: "prenotazione",
  })

  // Da Appuntamento a Da richiamare: il venditore deve risentirlo
  const [school] = await db.select({ stageId: autoscuole.stageId }).from(autoscuole).where(eq(autoscuole.id, autoscuolaId))
  if (school?.stageId === "appuntamento") {
    const ids = await groupIdsOf(autoscuolaId)
    await db.update(autoscuole).set({ stageId: "da_richiamare" }).where(inArray(autoscuole.id, ids))
    await db.insert(activities).values({
      autoscuolaId,
      userId: row.a.userId,
      type: "stage_change",
      title: "Stato cambiato",
      body: `${stageChangeText("appuntamento", "da_richiamare")}\nDemo annullata dal cliente.`,
      source: "prenotazione",
    })
  }

  await notifySales("annullata", row.a.userId, autoscuolaId, d, start, { reason: why })

  // Email al prospect: annullata, con il link per prenotarne un'altra con lo stesso venditore
  if (d.email) {
    const [sales] = await db.select({ name: users.name, email: users.email, phone: users.phone }).from(users).where(eq(users.id, row.a.userId))
    const slug = (await bookablePeople()).find((p) => p.id === row.a.userId)?.slug
    try {
      await sendBookingCancelled({
        to: d.email,
        name: d.name,
        autoscuola: d.autoscuola,
        when: bookingLabel(start),
        minutes: d.minutes,
        meetLink: null,
        bookAgain: `${CRM_URL}/prenota${slug ? `/${slug}` : ""}`,
        sales: { name: sales?.name ?? "Reglo", email: sales?.email ?? "", phone: sales?.phone ?? null },
      })
    } catch (e) {
      console.error("Email di annullamento non inviata", e)
    }
  }
  revalidatePath("/pipeline")
  revalidatePath(`/autoscuola/${autoscuolaId}`)
  return { ok: true }
}

export async function rescheduleDemo(token: string, startWall: string, minutes: Duration, reason: string): Promise<{ ok: true } | { ok: false; error: string; taken?: boolean }> {
  const id = idOf(token)
  const row = id ? await demoRow(id) : null
  if (!row) return { ok: false, error: "Questa prenotazione non esiste più." }
  if (row.a.status !== "scheduled" || row.a.scheduledAt!.getTime() < Date.now()) return { ok: false, error: "Questa demo non si può più spostare." }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(startWall)) return { ok: false, error: "Scegliete giorno e ora." }

  const person = (await bookablePeople()).find((p) => p.id === row.a.userId)
  if (!person) return { ok: false, error: "Le prenotazioni sono momentaneamente chiuse. Riprovate più tardi." }
  if (!isFree(await freeSlotsOf(person, minutes), startWall)) return { ok: false, taken: true, error: "Questo orario non è più libero: sceglietene un altro." }
  const calendar = await getGoogleCalendarClient(person.id)
  if (!calendar || !row.a.calendarEventId) return { ok: false, error: "Le prenotazioni sono momentaneamente chiuse. Riprovate più tardi." }

  const d = details(row.a.body ?? "")
  const from = wallFromInstant(row.a.scheduledAt!)
  const start = instantFromWall(startWall)
  const end = new Date(start.getTime() + minutes * 60_000)
  const why = reason.replace(/\s+/g, " ").trim().slice(0, 500)

  // Stesso evento e stesso Meet, nuovo orario: Google manda l'aggiornamento a tutti
  const event = await calendar.events.patch({
    calendarId: "primary",
    eventId: row.a.calendarEventId,
    sendUpdates: "all",
    requestBody: {
      start: { dateTime: start.toISOString(), timeZone: "Europe/Rome" },
      end: { dateTime: end.toISOString(), timeZone: "Europe/Rome" },
    },
  })
  const hadFollowUp = !!event.data.extendedProperties?.private?.crmFollowUpId
  try {
    if (hadFollowUp) await syncFollowUp(calendar, row.a.calendarEventId, { start })
    else await createFollowUp(calendar, { id: row.a.calendarEventId, title: row.a.title, start, autoscuolaId: row.a.autoscuolaId })
  } catch (e) {
    console.error("Follow up della demo spostata non aggiornato", e)
  }

  const body = (row.a.body ?? "").replace(/^Durata: .*$/m, `Durata: ${minutes} min`)
  await db.update(activities).set({ scheduledAt: start, plannedMinutes: minutes, body }).where(eq(activities.id, row.a.id))
  await db.insert(activities).values({
    autoscuolaId: row.a.autoscuolaId,
    userId: row.a.userId,
    type: "note",
    title: "Demo spostata dal cliente",
    body: `${d.name || "Il cliente"} ha spostato la demo da ${bookingLabel(from)} a ${bookingLabel(startWall)}.${why ? `\nMotivo: ${why}` : ""}`,
    source: "prenotazione",
  })
  await notifySales("spostata", row.a.userId, row.a.autoscuolaId, { ...d, minutes }, startWall, { from, reason: why })

  const [sales] = await db.select({ email: users.email, phone: users.phone }).from(users).where(eq(users.id, person.id))
  try {
    await sendBookingConfirmation({
      to: d.email,
      name: d.name,
      autoscuola: d.autoscuola,
      when: bookingLabel(startWall),
      minutes,
      meetLink: row.a.meetLink,
      manageLink: manageUrl(row.a.id),
      moved: true,
      sales: { name: person.name, email: sales?.email ?? "", phone: sales?.phone ?? null },
    })
  } catch (e) {
    console.error("Email della demo spostata non inviata", e)
  }

  revalidatePath("/pipeline")
  revalidatePath(`/autoscuola/${row.a.autoscuolaId}`)
  return { ok: true }
}
