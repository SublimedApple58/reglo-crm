import type { calendar_v3 } from "googleapis"
import { FOLLOW_UP_DESCRIPTION, followUpSlot, followUpTitle } from "@/lib/follow-up"
import { CRM_URL } from "@/lib/crm-url"
import { videoPath } from "@/lib/demo-videos"

// Usato da createCalendarEvent (lib/actions/calendar.ts) e dalle prenotazioni online (lib/booking-server.ts).

type Calendar = calendar_v3.Calendar

/**
 * Crea il follow up 24 ore prima di una Demo o Post demo, sullo stesso calendario, e lo lega
 * all'appuntamento (extendedProperties): così si sposta e si cancella insieme a lui.
 */
export async function createFollowUp(calendar: Calendar, demo: { id: string; title: string; start: Date; autoscuolaId?: string }) {
  const slot = followUpSlot(demo.start)
  if (!slot) return null
  const link = demo.autoscuolaId ? `\nLink CRM: ${CRM_URL}/autoscuola/${demo.autoscuolaId}` : ""
  const fu = await calendar.events.insert({
    calendarId: "primary",
    requestBody: {
      summary: followUpTitle(demo.title),
      // Video intro e testimonianze da mandare al cliente durante la chiamata (Gabriele, 12/12/2026)
      description: `${FOLLOW_UP_DESCRIPTION}\nSe non hanno visto i video, mandali: ${CRM_URL}${videoPath()}${link}`,
      start: { dateTime: slot.start.toISOString(), timeZone: "Europe/Rome" },
      end: { dateTime: slot.end.toISOString(), timeZone: "Europe/Rome" },
      colorId: "2",
      extendedProperties: { private: { crmFollowUpOf: demo.id, ...(demo.autoscuolaId ? { crmAutoscuola: demo.autoscuolaId } : {}) } },
    },
  })
  if (!fu.data.id) return null
  await calendar.events.patch({
    calendarId: "primary",
    eventId: demo.id,
    requestBody: { extendedProperties: { private: { crmFollowUpId: fu.data.id } } },
  })
  return fu.data.id
}


/** Sposta, rinomina o toglie il follow up legato a un appuntamento (se c'è). */
export async function syncFollowUp(calendar: Calendar, eventId: string, change: { title?: string; start?: Date; remove?: boolean }) {
  try {
    const demo = await calendar.events.get({ calendarId: "primary", eventId })
    const fuId = demo.data.extendedProperties?.private?.crmFollowUpId
    if (!fuId) return
    const slot = change.start ? followUpSlot(change.start) : undefined
    if (change.remove || slot === null) {
      await calendar.events.delete({ calendarId: "primary", eventId: fuId })
      return
    }
    const requestBody: calendar_v3.Schema$Event = {}
    if (change.title) requestBody.summary = followUpTitle(change.title)
    if (slot) {
      requestBody.start = { dateTime: slot.start.toISOString(), timeZone: "Europe/Rome" }
      requestBody.end = { dateTime: slot.end.toISOString(), timeZone: "Europe/Rome" }
    }
    if (Object.keys(requestBody).length > 0) await calendar.events.patch({ calendarId: "primary", eventId: fuId, requestBody })
  } catch {
    // Follow up già tolto a mano da Google Calendar: niente da fare
  }
}
