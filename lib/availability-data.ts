import { asc, inArray } from "drizzle-orm"
import type { Availability } from "@/lib/availability"
import { db } from "@/lib/db"
import { availabilityRecurring, availabilityWeeks } from "@/lib/db/schema"

// Lettura delle disponibilità salvate: Disponibilità, Disponibilità team e prenotazioni online.

export async function loadAvailability(userIds: string[]): Promise<Record<string, Availability>> {
  const out: Record<string, Availability> = Object.fromEntries(userIds.map((id) => [id, { rules: [], weeks: {} }]))
  if (userIds.length === 0) return out
  const [rules, weeks] = await Promise.all([
    db
      .select()
      .from(availabilityRecurring)
      .where(inArray(availabilityRecurring.userId, userIds))
      .orderBy(asc(availabilityRecurring.fromWeek)),
    db.select().from(availabilityWeeks).where(inArray(availabilityWeeks.userId, userIds)),
  ])
  for (const r of rules) out[r.userId].rules.push({ from: r.fromWeek, slots: r.slots })
  for (const w of weeks) out[w.userId].weeks[w.week] = w.slots
  return out
}
