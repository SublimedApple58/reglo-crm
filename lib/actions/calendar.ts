"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { oauthTokens, activities, autoscuole, users } from "@/lib/db/schema"
import { eq, and, inArray } from "drizzle-orm"
import { getGoogleCalendarClient, getGoogleTasksClient } from "@/lib/google/client"
import { revalidatePath } from "next/cache"
import { updateAutoscuolaStage } from "@/lib/actions/autoscuole"
import { instantFromWall, storedFromWall } from "@/lib/rome-time"
import { FOLLOW_UP_DESCRIPTION, followUpSlot, followUpTitle, needsFollowUp } from "@/lib/follow-up"
import type { EventPresetId } from "@/lib/constants"
import type { calendar_v3 } from "googleapis"

type Calendar = calendar_v3.Calendar

/** Istante di un orario mandato dal browser: ISO con fuso, oppure ora italiana senza fuso. */
function instantOf(value: string) {
  return /(Z|[+-]\d{2}:?\d{2})$/.test(value) ? new Date(value) : instantFromWall(value.slice(0, 16))
}

/**
 * Crea il follow up 24 ore prima di una Demo o Post demo, sullo stesso calendario, e lo lega
 * all'appuntamento (extendedProperties): così si sposta e si cancella insieme a lui.
 */
async function createFollowUp(calendar: Calendar, demo: { id: string; title: string; start: Date; autoscuolaId?: string }) {
  const slot = followUpSlot(demo.start)
  if (!slot) return null
  const link = demo.autoscuolaId ? `\nLink CRM: ${process.env.NEXTAUTH_URL ?? ""}/autoscuola/${demo.autoscuolaId}` : ""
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

/** Tiene il follow up allineato all'appuntamento: lo sposta, lo rinomina o lo toglie se è ormai passato. */
async function syncFollowUp(calendar: Calendar, eventId: string, change: { title?: string; start?: Date; remove?: boolean }) {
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

export async function hasGoogleConnected() {
  const session = await auth()
  if (!session?.user) return false

  const [token] = await db
    .select({ id: oauthTokens.id })
    .from(oauthTokens)
    .where(
      and(
        eq(oauthTokens.userId, session.user.id),
        eq(oauthTokens.provider, "google")
      )
    )
    .limit(1)

  return !!token
}

export async function getCalendarEvents(timeMin: string, timeMax: string) {
  const session = await auth()
  if (!session?.user) return []

  const calendar = await getGoogleCalendarClient(session.user.id)
  if (!calendar) return []

  try {
    const res = await calendar.events.list({
      calendarId: "primary",
      timeMin,
      timeMax,
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 250,
    })

    const items = res.data.items ?? []

    // Bulk lookup: which events are linked to autoscuole via activities?
    const eventIds = items.map((e) => e.id!).filter(Boolean)
    const autoscuolaMap: Record<string, { id: string; name: string; phone: string | null }> = {}
    if (eventIds.length > 0) {
      const linked = await db
        .select({
          calendarEventId: activities.calendarEventId,
          autoscuolaId: autoscuole.id,
          autoscuolaName: autoscuole.name,
          autoscuolaPhone: autoscuole.phone,
        })
        .from(activities)
        .innerJoin(autoscuole, eq(activities.autoscuolaId, autoscuole.id))
        .where(inArray(activities.calendarEventId, eventIds))
      for (const row of linked) {
        if (row.calendarEventId) {
          autoscuolaMap[row.calendarEventId] = { id: row.autoscuolaId, name: row.autoscuolaName, phone: row.autoscuolaPhone }
        }
      }
    }

    return items.map((event) => ({
      id: event.id!,
      title: event.summary ?? "(Senza titolo)",
      start: event.start?.dateTime ?? event.start?.date ?? "",
      end: event.end?.dateTime ?? event.end?.date ?? "",
      allDay: !event.start?.dateTime,
      meetLink:
        event.conferenceData?.entryPoints?.find(
          (e) => e.entryPointType === "video"
        )?.uri ?? null,
      htmlLink: event.htmlLink ?? null,
      attendees:
        event.attendees?.map((a) => ({
          email: a.email!,
          name: a.displayName ?? null,
          status: a.responseStatus ?? null,
          self: a.self ?? false,
        })) ?? [],
      description: event.description ?? null,
      autoscuola: autoscuolaMap[event.id!] ?? null,
      /** Follow up creato in automatico 24 ore prima di una Demo o Post demo. */
      autoFollowUp: !!event.extendedProperties?.private?.crmFollowUpOf,
      /** Tipo scelto alla creazione (EVENT_PRESETS), se creato dal CRM. */
      kind: (event.extendedProperties?.private?.crmKind as EventPresetId | undefined) ?? null,
      /** Autoscuola del follow up automatico. */
      followUpAutoscuolaId: event.extendedProperties?.private?.crmAutoscuola ?? null,
    }))
  } catch {
    return []
  }
}

export async function createCalendarEvent(data: {
  title: string
  description?: string
  startDateTime: string
  endDateTime: string
  guests: string[]
  addMeetLink: boolean
  autoscuolaId?: string
  forUserId?: string
  /** Tipo di evento (EVENT_PRESETS): Demo e Post demo hanno il follow up automatico. */
  kind?: EventPresetId
}) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  // If creating for another user, use their calendar and add current user as guest
  const targetUserId = data.forUserId ?? session.user.id
  const calendar = await getGoogleCalendarClient(targetUserId)
  if (!calendar) throw new Error("Google non connesso")

  // If creating for someone else, add current user's email as guest
  const allGuests = [...data.guests]
  if (data.forUserId && data.forUserId !== session.user.id && session.user.email) {
    if (!allGuests.includes(session.user.email)) {
      allGuests.push(session.user.email)
    }
  }

  // Invita automaticamente il sales assegnato alla lead, così il meeting compare
  // sul suo calendario anche se a crearlo è stato un collega/admin.
  if (data.autoscuolaId) {
    const [row] = await db
      .select({ salesEmail: users.email })
      .from(autoscuole)
      .innerJoin(users, eq(autoscuole.assignedTo, users.id))
      .where(eq(autoscuole.id, data.autoscuolaId))
      .limit(1)
    const salesEmail = row?.salesEmail
    if (salesEmail && !allGuests.some((g) => g.trim().toLowerCase() === salesEmail.toLowerCase())) {
      allGuests.push(salesEmail)
    }
  }

  const event = await calendar.events.insert({
    calendarId: "primary",
    conferenceDataVersion: data.addMeetLink ? 1 : 0,
    requestBody: {
      summary: data.title,
      description: data.description || undefined,
      start: { dateTime: data.startDateTime, timeZone: "Europe/Rome" },
      end: { dateTime: data.endDateTime, timeZone: "Europe/Rome" },
      attendees: allGuests
        .filter((g) => g.trim())
        .map((email) => ({ email: email.trim() })),
      conferenceData: data.addMeetLink
        ? {
            createRequest: {
              requestId: `reglo-${Date.now()}`,
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          }
        : undefined,
      extendedProperties: data.kind ? { private: { crmKind: data.kind } } : undefined,
    },
  })

  // Follow up automatico: se fallisce, l'appuntamento resta comunque creato
  if (event.data.id && needsFollowUp(data.kind)) {
    try {
      await createFollowUp(calendar, {
        id: event.data.id,
        title: data.title,
        start: instantOf(data.startDateTime),
        autoscuolaId: data.autoscuolaId,
      })
    } catch (e) {
      console.error("Follow up automatico non creato", e)
    }
  }

  const meetLink =
    event.data.conferenceData?.entryPoints?.find(
      (e) => e.entryPointType === "video"
    )?.uri ?? null

  // If associated with an autoscuola, create a CRM activity
  if (data.autoscuolaId) {
    await db.insert(activities).values({
      autoscuolaId: data.autoscuolaId,
      userId: session.user.id,
      type: "meeting",
      title: data.title,
      body: data.description || null,
      meetLink,
      calendarEventId: event.data.id ?? null,
      // Senza fuso (follow-up) resta l'ora italiana scritta come UTC: vedi lib/rome-time.ts
      scheduledAt: /(Z|[+-]\d{2}:?\d{2})$/.test(data.startDateTime)
        ? new Date(data.startDateTime)
        : storedFromWall(data.startDateTime),
    })
    revalidatePath(`/autoscuola/${data.autoscuolaId}`)

    // Una Demo sposta l'autoscuola in Appuntamento (specifiche sezione 7; Post demo e Personalizzato no,
    // decisione di Gabriele del 9/12/2026). Se lo stato non cambia, l'evento resta comunque creato.
    if (data.kind === "demo") {
      try {
        await updateAutoscuolaStage(data.autoscuolaId, "appuntamento")
      } catch (e) {
        console.error("Stato Appuntamento non salvato", e)
      }
    }
  }

  return {
    eventId: event.data.id!,
    meetLink,
    htmlLink: event.data.htmlLink!,
  }
}

export async function updateCalendarEvent(eventId: string, data: {
  title?: string
  description?: string
  startDateTime?: string
  endDateTime?: string
  guests?: string[]
}) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  const calendar = await getGoogleCalendarClient(session.user.id)
  if (!calendar) throw new Error("Google non connesso")

  const requestBody: Record<string, unknown> = {}
  if (data.title !== undefined) requestBody.summary = data.title
  if (data.description !== undefined) requestBody.description = data.description
  if (data.startDateTime) requestBody.start = { dateTime: data.startDateTime, timeZone: "Europe/Rome" }
  if (data.endDateTime) requestBody.end = { dateTime: data.endDateTime, timeZone: "Europe/Rome" }
  if (data.guests) requestBody.attendees = data.guests.filter((g) => g.trim()).map((email) => ({ email: email.trim() }))

  await calendar.events.patch({
    calendarId: "primary",
    eventId,
    requestBody,
  })

  // La data dell'appuntamento resta giusta anche sulle card della Pipeline
  if (data.startDateTime) {
    await db
      .update(activities)
      .set({ scheduledAt: new Date(data.startDateTime) })
      .where(and(eq(activities.calendarEventId, eventId), eq(activities.type, "meeting")))
  }

  if (data.startDateTime || data.title) {
    await syncFollowUp(calendar, eventId, {
      title: data.title,
      start: data.startDateTime ? instantOf(data.startDateTime) : undefined,
    })
  }
}

export async function deleteCalendarEvent(eventId: string) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  const calendar = await getGoogleCalendarClient(session.user.id)
  if (!calendar) throw new Error("Google non connesso")

  // Mark associated activities as cancelled before deleting
  const [activity] = await db
    .select({ id: activities.id, autoscuolaId: activities.autoscuolaId })
    .from(activities)
    .where(eq(activities.calendarEventId, eventId))
    .limit(1)

  if (activity) {
    await db
      .update(activities)
      .set({ status: "cancelled" })
      .where(eq(activities.calendarEventId, eventId))
    revalidatePath(`/autoscuola/${activity.autoscuolaId}`)
  }

  await syncFollowUp(calendar, eventId, { remove: true })
  await calendar.events.delete({
    calendarId: "primary",
    eventId,
  })
}

export async function rsvpCalendarEvent(
  eventId: string,
  responseStatus: "accepted" | "declined" | "tentative"
) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  const calendar = await getGoogleCalendarClient(session.user.id)
  if (!calendar) throw new Error("Google non connesso")

  const event = await calendar.events.get({
    calendarId: "primary",
    eventId,
  })

  const attendees = event.data.attendees ?? []
  const userEmail = session.user.email
  const updated = attendees.map((a) =>
    a.email === userEmail || a.self ? { ...a, responseStatus } : a
  )

  await calendar.events.patch({
    calendarId: "primary",
    eventId,
    requestBody: { attendees: updated },
  })
}

export async function getCalendarEventsForUser(userId: string, timeMin: string, timeMax: string) {
  const session = await auth()
  if (!session?.user) return []
  // Overlay calendari colleghi visibile a TUTTI i sales (in precedenza solo admin/both).

  const calendar = await getGoogleCalendarClient(userId)
  if (!calendar) return []

  try {
    const res = await calendar.events.list({
      calendarId: "primary",
      timeMin,
      timeMax,
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 250,
    })

    return (res.data.items ?? []).map((event) => ({
      id: `${userId}__${event.id!}`,
      title: event.summary ?? "(Senza titolo)",
      start: event.start?.dateTime ?? event.start?.date ?? "",
      end: event.end?.dateTime ?? event.end?.date ?? "",
      allDay: !event.start?.dateTime,
    }))
  } catch {
    return []
  }
}

export async function getSalesWithGoogle() {
  const session = await auth()
  if (!session?.user) return []
  // Lista calendari colleghi visibile a TUTTI i sales (in precedenza solo admin/both).

  const results = await db
    .select({
      id: users.id,
      name: users.name,
      color: users.color,
    })
    .from(users)
    .innerJoin(oauthTokens, and(eq(oauthTokens.userId, users.id), eq(oauthTokens.provider, "google")))
    .where(eq(users.active, true))

  // Exclude current user
  return results.filter((u) => u.id !== session.user.id)
}

// ── Google Tasks ──────────────────────────────────────────────────────

export async function createGoogleTask(data: {
  title: string
  notes?: string
  dueDate: string // ISO datetime
}) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  const tasks = await getGoogleTasksClient(session.user.id)
  if (!tasks) return null

  const dueDate = new Date(data.dueDate)
  const timeStr = dueDate.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" })
  const titleWithTime = `${data.title} (${timeStr})`

  const result = await tasks.tasks.insert({
    tasklist: "@default",
    requestBody: {
      title: titleWithTime,
      notes: data.notes,
      due: dueDate.toISOString(),
    },
  })

  return result.data.id ?? null
}

export async function deleteGoogleTask(taskId: string) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  const tasks = await getGoogleTasksClient(session.user.id)
  if (!tasks) return

  try {
    await tasks.tasks.delete({
      tasklist: "@default",
      task: taskId,
    })
  } catch {
    // Task may already be deleted
  }
}

export type GoogleTask = {
  id: string
  title: string
  due: string | null
  status: "needsAction" | "completed"
  notes: string | null
  completed: string | null
}

export async function getGoogleTasks(includeCompleted = false): Promise<GoogleTask[]> {
  const session = await auth()
  if (!session?.user) return []

  const tasks = await getGoogleTasksClient(session.user.id)
  if (!tasks) return []

  try {
    const res = await tasks.tasks.list({
      tasklist: "@default",
      showCompleted: includeCompleted,
      showHidden: includeCompleted,
      maxResults: 100,
    })

    return (res.data.items ?? []).map((t) => ({
      id: t.id!,
      title: t.title ?? "",
      due: t.due ?? null,
      status: (t.status as "needsAction" | "completed") ?? "needsAction",
      notes: t.notes ?? null,
      completed: t.completed ?? null,
    }))
  } catch {
    return []
  }
}

export async function completeGoogleTask(taskId: string) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  const tasks = await getGoogleTasksClient(session.user.id)
  if (!tasks) throw new Error("Google non connesso")

  await tasks.tasks.patch({
    tasklist: "@default",
    task: taskId,
    requestBody: { status: "completed" },
  })

  revalidatePath("/")
  revalidatePath("/attivita")
}

export async function uncompleteGoogleTask(taskId: string) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  const tasks = await getGoogleTasksClient(session.user.id)
  if (!tasks) throw new Error("Google non connesso")

  await tasks.tasks.patch({
    tasklist: "@default",
    task: taskId,
    requestBody: { status: "needsAction", completed: null },
  })

  revalidatePath("/")
  revalidatePath("/attivita")
}
