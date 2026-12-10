import type { calendar_v3 } from "googleapis"
import { FOLLOW_UP_DESCRIPTION, followUpSlot, followUpTitle } from "@/lib/follow-up"
import { SITE_URL } from "@/lib/site-url"

// Usato da createCalendarEvent (lib/actions/calendar.ts) e dalle prenotazioni online (lib/booking-server.ts).

type Calendar = calendar_v3.Calendar

/**
 * Crea il follow up 24 ore prima di una Demo o Post demo, sullo stesso calendario, e lo lega
 * all'appuntamento (extendedProperties): così si sposta e si cancella insieme a lui.
 */
export async function createFollowUp(calendar: Calendar, demo: { id: string; title: string; start: Date; autoscuolaId?: string }) {
  const slot = followUpSlot(demo.start)
  if (!slot) return null
  const link = demo.autoscuolaId ? `\nLink CRM: ${SITE_URL}/autoscuola/${demo.autoscuolaId}` : ""
  const fu = await calendar.events.insert({
    calendarId: "primary",
    requestBody: {
      summary: followUpTitle(demo.title),
      description: FOLLOW_UP_DESCRIPTION + link,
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

