import { and, eq, inArray, like } from "drizzle-orm"
import { db } from "@/lib/db"
import { activities, autoscuole } from "@/lib/db/schema"
import { CRM_URL } from "@/lib/crm-url"
import { getGoogleCalendarClient } from "@/lib/google/client"
import { instantFromWall } from "@/lib/rome-time"
import { CALLBACK_CONTACTS, type CallbackContact } from "@/lib/callback"

// Prossimo richiamo su Google Calendar (Gabriele, 9/12/2026): un evento di 10 minuti sul calendario
// di chi segue l'autoscuola, legato all'autoscuola con extendedProperties (crmCallbackOf).
// Cambiare il richiamo sposta l'evento (toglie i futuri e ne crea uno nuovo), toglierlo lo cancella.
// Se Google non è collegato o risponde male, il richiamo resta comunque salvato nel CRM.

export const CALLBACK_MINUTES = 10

/** Calendari dove cercare: di chi segue l'autoscuola e di chi sta lavorando. */
async function calendarsOf(userIds: (string | null | undefined)[]) {
  const ids = [...new Set(userIds.filter((u): u is string => !!u))]
  const out = []
  for (const id of ids) {
    const calendar = await getGoogleCalendarClient(id).catch(() => null)
    if (calendar) out.push({ userId: id, calendar })
  }
  return out
}

/** Cancella gli eventi di richiamo ancora da venire di queste autoscuole. */
async function removeFuture(calendars: Awaited<ReturnType<typeof calendarsOf>>, autoscuolaIds: string[]) {
  const now = new Date().toISOString()
  for (const { calendar } of calendars) {
    for (const id of autoscuolaIds) {
      const list = await calendar.events.list({
        calendarId: "primary",
        privateExtendedProperty: [`crmCallbackOf=${id}`],
        timeMin: now,
        singleEvents: true,
        maxResults: 20,
      })
      for (const e of list.data.items ?? []) {
        if (e.id) await calendar.events.delete({ calendarId: "primary", eventId: e.id }).catch(() => {})
      }
    }
  }
}

/**
 * Richiami fissati prima del 9/12: hanno ancora il vecchio evento «Follow-up con …» (attività
 * «scheduled» con il suo evento Google). Quando il richiamo cambia o viene tolto, quello va via:
 * dal calendario di chi l'aveva creato, e l'attività passa ad annullata, come faceva il vecchio codice.
 */
async function removeOldFollowUps(autoscuolaIds: string[]) {
  const old = await db
    .select({ id: activities.id, userId: activities.userId, eventId: activities.calendarEventId })
    .from(activities)
    .where(
      and(
        inArray(activities.autoscuolaId, autoscuolaIds),
        like(activities.title, "Follow-up con%"),
        eq(activities.status, "scheduled")
      )
    )
  for (const a of old) {
    if (a.eventId) {
      const calendar = await getGoogleCalendarClient(a.userId).catch(() => null)
      await calendar?.events.delete({ calendarId: "primary", eventId: a.eventId }).catch(() => {})
    }
    await db.update(activities).set({ status: "cancelled" }).where(eq(activities.id, a.id))
  }
}

/**
 * Allinea Google al richiamo: wall = ora italiana «YYYY-MM-DDTHH:mm», null = richiamo tolto.
 * Non lancia mai: un errore di Google non deve far perdere il richiamo.
 */
export async function syncCallbackEvent(
  autoscuolaId: string,
  groupIds: string[],
  wall: string | null,
  contact: CallbackContact | null | undefined,
  actingUserId: string
) {
  try {
    const [school] = await db
      .select({ name: autoscuole.name, phone: autoscuole.phone, assignedTo: autoscuole.assignedTo })
      .from(autoscuole)
      .where(eq(autoscuole.id, autoscuolaId))
    if (!school) return
    const calendars = await calendarsOf([school.assignedTo, actingUserId])
    if (!calendars.length) return
    const ids = groupIds.length ? groupIds : [autoscuolaId]
    await removeOldFollowUps(ids)
    await removeFuture(calendars, ids)
    if (!wall) return

    const start = instantFromWall(wall)
    if (start.getTime() < Date.now() - 60_000) return
    const end = new Date(start.getTime() + CALLBACK_MINUTES * 60_000)
    const who = CALLBACK_CONTACTS.find((c) => c.id === (contact || "titolare"))!.label
    const link = `${CRM_URL}/autoscuola/${autoscuolaId}`
    // Sul calendario di chi la segue; se non ha Google collegato, su quello di chi l'ha fissato
    const target = calendars.find((c) => c.userId === school.assignedTo) ?? calendars[0]
    await target.calendar.events.insert({
      calendarId: "primary",
      requestBody: {
        summary: `Richiamare ${school.name} · ${who}`,
        description: [school.phone ? `Telefono: ${school.phone}` : "", `Link CRM: ${link}`].filter(Boolean).join("\n"),
        start: { dateTime: start.toISOString(), timeZone: "Europe/Rome" },
        end: { dateTime: end.toISOString(), timeZone: "Europe/Rome" },
        extendedProperties: { private: { crmKind: "callback", crmCallbackOf: autoscuolaId } },
        reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 2 }] },
      },
    })
  } catch (e) {
    console.error("Evento del richiamo non allineato su Google", e)
  }
}

/** Uscendo da «Da richiamare» il richiamo futuro non serve più: via dal calendario. */
export async function removeCallbackEvents(groupIds: string[], userIds: (string | null | undefined)[]) {
  try {
    const rows = await db
      .select({ assignedTo: autoscuole.assignedTo })
      .from(autoscuole)
      .where(and(inArray(autoscuole.id, groupIds)))
    await removeOldFollowUps(groupIds)
    await removeFuture(await calendarsOf([...rows.map((r) => r.assignedTo), ...userIds]), groupIds)
  } catch (e) {
    console.error("Evento del richiamo non tolto da Google", e)
  }
}

