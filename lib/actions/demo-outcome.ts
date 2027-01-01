"use server"

import { and, asc, desc, eq, ilike, inArray, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { updateAutoscuolaStage } from "@/lib/actions/autoscuole"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { activities, autoscuole } from "@/lib/db/schema"
import { ASK_DAYS, DEFAULT_MINUTES, type DemoOutcome, isDemo, isDemoOutcome, validMinutes } from "@/lib/demo-outcome"
import { groupIdsOf } from "@/lib/groups"
import { wallFromInstant } from "@/lib/rome-time"

export type PendingDemo = { id: number; autoscuolaId: string; name: string; title: string; wall: string; planned: number }

async function viewer() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const role = (session.user as Record<string, unknown>).role
  return { id: session.user.id, isAdmin: role === "admin" || role === "both" }
}

const mine = (me: string) => sql`(${activities.userId} = ${me} OR ${autoscuole.assignedTo} = ${me} OR ${autoscuole.closer} = ${me})`
/** Manca l'esito, oppure era di un orario precedente (demo spostata dopo). */
const open = sql`(${activities.outcome} IS NULL OR ${activities.outcomeFor} IS DISTINCT FROM ${activities.scheduledAt})`

/** Demo e incontri già iniziati di cui manca l'esito, dal più vecchio. */
export async function getPendingDemos(): Promise<PendingDemo[]> {
  const me = await viewer()
  const rows = await db
    .select({
      id: activities.id,
      autoscuolaId: activities.autoscuolaId,
      name: autoscuole.name,
      title: activities.title,
      at: activities.scheduledAt,
      planned: activities.plannedMinutes,
    })
    .from(activities)
    .innerJoin(autoscuole, eq(autoscuole.id, activities.autoscuolaId))
    .where(
      and(
        eq(activities.type, "meeting"),
        eq(activities.status, "scheduled"),
        sql`${activities.calendarEventId} IS NOT NULL AND ${activities.title} NOT ILIKE 'follow-up%'`,
        sql`${activities.scheduledAt} BETWEEN (now() AT TIME ZONE 'UTC') - ${`${ASK_DAYS} days`}::interval AND (now() AT TIME ZONE 'UTC') - interval '10 minutes'`,
        open,
        mine(me.id)
      )
    )
    .orderBy(asc(activities.scheduledAt))
  return rows.map(({ at, planned, ...r }) => ({ ...r, wall: wallFromInstant(at!), planned: planned ?? DEFAULT_MINUTES }))
}

/** L'ultima demo già iniziata di questa autoscuola (o delle sedi unite) senza esito: si chiede la durata passando a Post demo. */
export async function getDemoToClose(autoscuolaId: string): Promise<PendingDemo | null> {
  const me = await viewer()
  const [row] = await db
    .select({
      id: activities.id,
      autoscuolaId: activities.autoscuolaId,
      name: autoscuole.name,
      title: activities.title,
      at: activities.scheduledAt,
      planned: activities.plannedMinutes,
    })
    .from(activities)
    .innerJoin(autoscuole, eq(autoscuole.id, activities.autoscuolaId))
    .where(
      and(
        inArray(activities.autoscuolaId, await groupIdsOf(autoscuolaId)),
        eq(activities.type, "meeting"),
        eq(activities.status, "scheduled"),
        ilike(activities.title, "demo%"),
        sql`${activities.calendarEventId} IS NOT NULL`,
        sql`${activities.scheduledAt} BETWEEN (now() AT TIME ZONE 'UTC') - ${`${ASK_DAYS} days`}::interval AND (now() AT TIME ZONE 'UTC')`,
        open,
        me.isAdmin ? undefined : mine(me.id)
      )
    )
    .orderBy(desc(activities.scheduledAt))
    .limit(1)
  if (!row) return null
  const { at, planned, ...demo } = row
  return { ...demo, wall: wallFromInstant(at!), planned: planned ?? DEFAULT_MINUTES }
}

/** Salva com'è andata. Una demo fatta passa a Post demo, una saltata a No show (solo se era in Appuntamento). */
export async function saveDemoOutcome(activityId: number, outcome: DemoOutcome, minutes: number | null) {
  const me = await viewer()
  if (!isDemoOutcome(outcome) || (outcome === "fatta" && !validMinutes(minutes))) throw new Error("Esito non valido")
  const [row] = await db
    .select({ title: activities.title, autoscuolaId: activities.autoscuolaId, stageId: autoscuole.stageId })
    .from(activities)
    .innerJoin(autoscuole, eq(autoscuole.id, activities.autoscuolaId))
    .where(
      and(
        eq(activities.id, activityId),
        eq(activities.type, "meeting"),
        eq(activities.status, "scheduled"),
        sql`${activities.scheduledAt} <= (now() AT TIME ZONE 'UTC')`,
        me.isAdmin ? undefined : mine(me.id)
      )
    )
  if (!row) throw new Error("Incontro non trovato")

  await db
    .update(activities)
    .set({
      outcome,
      outcomeMinutes: outcome === "fatta" ? minutes : null,
      outcomeFor: sql`${activities.scheduledAt}`,
      outcomeAt: new Date(),
      outcomeBy: me.id,
    })
    .where(eq(activities.id, activityId))

  if (isDemo(row.title) && row.stageId === "appuntamento" && outcome !== "spostata") {
    await updateAutoscuolaStage(row.autoscuolaId, outcome === "fatta" ? "post_demo" : "no_show", { via: "scheda" })
  }
  revalidatePath("/")
  revalidatePath(`/autoscuola/${row.autoscuolaId}`)
}
