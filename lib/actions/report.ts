"use server"

import { and, desc, eq, inArray, lt } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { addDays, currentWeek, mondayOf } from "@/lib/availability"
import { db } from "@/lib/db"
import { timeOff, weeklyReports } from "@/lib/db/schema"
import { FIRST_WEEK } from "@/lib/report"
import { buildWeek, reportPeople } from "@/lib/report-data"

// Report settimanale (Gabriele, 1/1/2027): solo admin, controllato qui.

async function requireAdmin() {
  const session = await auth()
  const role = (session?.user as Record<string, unknown> | undefined)?.role
  if (!session?.user?.id || (role !== "admin" && role !== "both")) throw new Error("Operazione riservata agli admin")
  return session.user.id
}

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

/** La settimana chiesta, oppure l'ultima finita. */
export async function getReport(asked?: string) {
  await requireAdmin()
  const current = currentWeek()
  const wanted = isDay(asked) ? mondayOf(asked) : addDays(current, -7)
  const week = wanted > current ? current : wanted < FIRST_WEEK ? FIRST_WEEK : wanted

  const people = await reportPeople()
  const ids = people.map((p) => p.id)
  const [saved, past] = await Promise.all([
    db.select().from(weeklyReports).where(eq(weeklyReports.week, week)),
    ids.length
      ? db
          .select({ week: weeklyReports.week, userId: weeklyReports.userId, data: weeklyReports.data })
          .from(weeklyReports)
          .where(and(inArray(weeklyReports.userId, ids), lt(weeklyReports.week, week)))
          .orderBy(desc(weeklyReports.week))
          .limit(5 * ids.length)
      : [],
  ])
  const live = await buildWeek(week, ids.filter((id) => !saved.some((s) => s.userId === id)))
  const weeks = [...saved.map((s) => s.data), ...live]
  return {
    week,
    current,
    closed: saved.length > 0,
    rows: people.map((person) => ({
      person,
      data: weeks.find((w) => w.userId === person.id)!,
      /** Settimane prima, dalla più vecchia. */
      trend: past.filter((p) => p.userId === person.id).slice(0, 5).reverse().map((p) => ({ week: p.week, worked: p.data.worked, target: p.data.target })),
    })),
  }
}

/** Segna o toglie un giorno di ferie. Se la settimana era già chiusa, il report di quella persona si rifà. */
export async function setTimeOff(userId: string, day: string, on: boolean) {
  const by = await requireAdmin()
  if (!isDay(day) || !(await reportPeople()).some((p) => p.id === userId)) throw new Error("Dati non validi")
  if (on) await db.insert(timeOff).values({ userId, day, createdBy: by }).onConflictDoNothing()
  else await db.delete(timeOff).where(and(eq(timeOff.userId, userId), eq(timeOff.day, day)))

  const which = and(eq(weeklyReports.week, mondayOf(day)), eq(weeklyReports.userId, userId))
  const [closed] = await db.select({ userId: weeklyReports.userId }).from(weeklyReports).where(which)
  if (closed) {
    const [data] = await buildWeek(mondayOf(day), [userId])
    await db.update(weeklyReports).set({ data }).where(which)
  }
  revalidatePath("/admin/report")
}
