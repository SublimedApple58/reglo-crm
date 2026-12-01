"use server"

import { and, asc, eq, gte, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { type Availability, currentWeek, parseAvailability } from "@/lib/availability"
import { db } from "@/lib/db"
import { availabilityRecurring, availabilityWeeks, users } from "@/lib/db/schema"

async function loadAvailability(userIds: string[]): Promise<Record<string, Availability>> {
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

export async function getMyAvailability() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const id = session.user.id
  const [[user], data] = await Promise.all([
    db.select({ color: users.color }).from(users).where(eq(users.id, id)),
    loadAvailability([id]),
  ])
  return { color: user?.color ?? "#111111", availability: data[id] }
}

/**
 * Salva le proprie disponibilità da questa settimana in poi (sostituisce quelle salvate).
 * Le settimane passate non si toccano mai, nemmeno con dati scritti a mano.
 */
export async function saveMyAvailability(
  input: Availability,
  clientWeek: string
): Promise<"ok" | "new-week" | "invalid"> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const userId = session.user.id

  // Pagina rimasta aperta dalla settimana scorsa: ciò che ha modificato ora è passato
  const current = currentWeek()
  if (clientWeek !== current) return "new-week"
  const data = parseAvailability(input, current)
  if (!data) return "invalid"

  const rules = data.rules.map((r) => ({ userId, fromWeek: r.from, slots: r.slots }))
  const weeks = Object.entries(data.weeks).map(([week, slots]) => ({ userId, week, slots }))

  // db.batch è una transazione: o si salva tutto o niente
  await db.batch([
    db
      .delete(availabilityRecurring)
      .where(and(eq(availabilityRecurring.userId, userId), gte(availabilityRecurring.fromWeek, current))),
    db
      .delete(availabilityWeeks)
      .where(and(eq(availabilityWeeks.userId, userId), gte(availabilityWeeks.week, current))),
    ...(rules.length > 0 ? [db.insert(availabilityRecurring).values(rules)] : []),
    ...(weeks.length > 0 ? [db.insert(availabilityWeeks).values(weeks)] : []),
  ])

  revalidatePath("/disponibilita")
  revalidatePath("/admin/disponibilita-team")
  return "ok"
}
