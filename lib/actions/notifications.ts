"use server"

import { and, desc, eq, inArray, isNull } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { confirmationEmail, scheduleDemo } from "@/lib/booking-server"
import { db } from "@/lib/db"
import { activities, autoscuole, notifications, users } from "@/lib/db/schema"
import { getGoogleCalendarClient } from "@/lib/google/client"
import { isRequestData, requestWhen, type RequestData } from "@/lib/notifications"

// Campanella (Gabriele, 10/12/2026): richieste di demo fuori orario dalla pagina /prenota.
// Ognuno vede le sue; gli admin anche quelle dei colleghi (per confermarle se il sales non c'è).

export type BellItem = {
  id: number
  kind: string
  autoscuolaId: string | null
  autoscuolaName: string
  salesId: string
  salesName: string
  status: string
  read: boolean
  createdAt: string
  /** Vuoto per gli avvisi del report settimanale (kind «report»). */
  request: RequestData | null
  week?: string
}

async function viewer() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const role = (session.user as Record<string, unknown>).role as string
  return { id: session.user.id, isAdmin: role === "admin" || role === "both" }
}

export async function getBell(): Promise<BellItem[]> {
  const me = await viewer()
  const rows = await db
    .select({ n: notifications, autoscuolaName: autoscuole.name, salesName: users.name })
    .from(notifications)
    .leftJoin(autoscuole, eq(notifications.autoscuolaId, autoscuole.id))
    .leftJoin(users, eq(notifications.userId, users.id))
    .where(me.isAdmin ? undefined : eq(notifications.userId, me.id))
    .orderBy(desc(notifications.createdAt))
    .limit(50)
  return rows
    // L'avviso del report arriva a ogni admin: ognuno vede solo il suo
    .filter((r) => isRequestData(r.n.data) || (r.n.kind === "report" && r.n.userId === me.id))
    .map((r) => ({
      id: r.n.id,
      kind: r.n.kind,
      autoscuolaId: r.n.autoscuolaId,
      autoscuolaName: r.autoscuolaName ?? (r.n.data as Partial<RequestData>).autoscuola ?? "",
      salesId: r.n.userId,
      salesName: r.salesName ?? "",
      status: r.n.status,
      // Per un admin le richieste dei colleghi non accendono il pallino
      read: !!r.n.readAt || r.n.userId !== me.id,
      createdAt: r.n.createdAt.toISOString(),
      request: isRequestData(r.n.data) ? r.n.data : null,
      week: r.n.kind === "report" ? String((r.n.data as { week?: string }).week ?? "") : undefined,
    }))
}

/** Aprendo la campanella le proprie notifiche diventano lette (il pallino si spegne). */
export async function markBellRead() {
  const me = await viewer()
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, me.id), isNull(notifications.readAt)))
}

async function openRequest(id: number) {
  const me = await viewer()
  const [row] = await db.select().from(notifications).where(eq(notifications.id, id))
  if (!row || !isRequestData(row.data)) throw new Error("Richiesta non trovata")
  if (row.userId !== me.id && !me.isAdmin) throw new Error("Non autorizzato")
  if (row.status !== "aperta") throw new Error("Questa richiesta è già stata gestita")
  return { me, row, request: row.data as RequestData }
}

/** Toglie dal calendario del venditore l'evento «Richiesta demo … (da confermare)». */
async function removeRequestEvent(salesId: string, eventId: string | null) {
  if (!eventId) return
  try {
    const calendar = await getGoogleCalendarClient(salesId)
    await calendar?.events.delete({ calendarId: "primary", eventId, sendUpdates: "none" })
  } catch (e) {
    console.error("Evento della richiesta non tolto", e)
  }
}

/** «Conferma orario»: la demo all'ora chiesta, con Meet e invito al prospect, sul calendario del venditore. */
export async function confirmRequest(id: number) {
  const { me, row, request } = await openRequest(id)
  if (!row.autoscuolaId) throw new Error("Autoscuola non trovata")
  const calendar = await getGoogleCalendarClient(row.userId)
  if (!calendar) throw new Error("Google non è collegato: ricollega l'account e riprova")
  const [school] = await db.select({ assignedTo: autoscuole.assignedTo }).from(autoscuole).where(eq(autoscuole.id, row.autoscuolaId))
  const [sales] = await db.select({ name: users.name }).from(users).where(eq(users.id, row.userId))

  // Prima si segna gestita: due clic veloci non creano due demo
  const taken = await db
    .update(notifications)
    .set({ status: "confermata", handledAt: new Date(), handledBy: me.id, readAt: row.readAt ?? new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.status, "aperta")))
    .returning({ id: notifications.id })
  if (taken.length === 0) throw new Error("Questa richiesta è già stata gestita")

  try {
    const { meetLink, activityId } = await scheduleDemo(calendar, row.userId, row.autoscuolaId, school?.assignedTo ?? null, request)
    await removeRequestEvent(row.userId, request.eventId)
    await confirmationEmail(row.userId, sales?.name ?? "", request, meetLink, activityId)
  } catch (e) {
    await db.update(notifications).set({ status: "aperta", handledAt: null, handledBy: null }).where(eq(notifications.id, id))
    console.error("Demo della richiesta non creata", e)
    throw new Error("La demo non è stata creata. Riprova.")
  }

  await db.insert(activities).values({
    autoscuolaId: row.autoscuolaId,
    userId: me.id,
    type: "note",
    title: "Richiesta confermata",
    body: `Demo confermata per ${requestWhen(request.start)}: invito mandato a ${request.email}.`,
    source: "prenotazione",
  })
  revalidatePath("/pipeline")
  revalidatePath(`/autoscuola/${row.autoscuolaId}`)
}

/**
 * «Proponi un altro orario»: la demo l'ha appena creata «Fissa l'appuntamento» (con l'invito al prospect);
 * qui la richiesta si chiude e l'evento «da confermare» sparisce dal calendario.
 */
export async function closeRequestMoved(id: number) {
  const { me, row, request } = await openRequest(id)
  await db
    .update(notifications)
    .set({ status: "spostata", handledAt: new Date(), handledBy: me.id, readAt: row.readAt ?? new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.status, "aperta")))
  await removeRequestEvent(row.userId, request.eventId)
  if (row.autoscuolaId) {
    await db.insert(activities).values({
      autoscuolaId: row.autoscuolaId,
      userId: me.id,
      type: "note",
      title: "Richiesta spostata",
      body: `Il prospect aveva chiesto ${requestWhen(request.start)}: demo fissata a un altro orario.`,
      source: "prenotazione",
    })
    revalidatePath(`/autoscuola/${row.autoscuolaId}`)
  }
  revalidatePath("/pipeline")
}

/** Richieste ancora aperte per autoscuola (riquadro giallo in Pipeline e nella scheda). */
export async function openRequestsOf(autoscuolaIds?: string[]) {
  await viewer()
  const rows = await db
    .select({ id: notifications.id, autoscuolaId: notifications.autoscuolaId, data: notifications.data })
    .from(notifications)
    .where(
      and(
        eq(notifications.kind, "richiesta"),
        eq(notifications.status, "aperta"),
        autoscuolaIds ? inArray(notifications.autoscuolaId, autoscuolaIds) : undefined
      )
    )
  const out: Record<string, { id: number; start: string; minutes: number }> = {}
  for (const r of rows) if (r.autoscuolaId && isRequestData(r.data)) out[r.autoscuolaId] = { id: r.id, start: r.data.start, minutes: r.data.minutes }
  return out
}
