import { asc, inArray } from "drizzle-orm"
import type { Availability, Kind } from "@/lib/availability"
import { db } from "@/lib/db"
import { availabilityRecurring, availabilityWeeks, workRecurring, workWeeks } from "@/lib/db/schema"

// Lettura delle disponibilità salvate: Disponibilità, Disponibilità team e prenotazioni online.

/** Le prenotazioni online leggono solo `booking`. */
export const TABLES = {
  booking: { recurring: availabilityRecurring, weeks: availabilityWeeks },
  work: { recurring: workRecurring, weeks: workWeeks },
} as const

export async function loadAvailability(userIds: string[], kind: Kind): Promise<Record<string, Availability>> {
  const out: Record<string, Availability> = Object.fromEntries(userIds.map((id) => [id, { rules: [], weeks: {} }]))
  if (userIds.length === 0) return out
  const { recurring, weeks: exceptions } = TABLES[kind]
  const [rules, weeks] = await Promise.all([
    db
      .select()
      .from(recurring)
      .where(inArray(recurring.userId, userIds))
      .orderBy(asc(recurring.fromWeek)),
    db.select().from(exceptions).where(inArray(exceptions.userId, userIds)),
  ])
  for (const r of rules) out[r.userId].rules.push({ from: r.fromWeek, slots: r.slots })
  for (const w of weeks) out[w.userId].weeks[w.week] = w.slots
  return out
}
