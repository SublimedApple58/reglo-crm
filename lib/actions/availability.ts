"use server"

import { and, asc, eq, gte, inArray, ne } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { type Availability, availabilityColor, currentWeek, parseAvailability } from "@/lib/availability"
import { db } from "@/lib/db"
import { loadAvailability } from "@/lib/availability-data"
import { availabilityRecurring, availabilityWeeks, oauthTokens, users } from "@/lib/db/schema"
import { bookingSlug, TEAM_LINK_OWNERS } from "@/lib/booking"

export async function getMyAvailability() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const id = session.user.id
  const [[user], data, everyone, [token]] = await Promise.all([
    db.select({ color: users.color, name: users.name }).from(users).where(eq(users.id, id)),
    loadAvailability([id]),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)),
    db
      .select({ id: oauthTokens.id })
      .from(oauthTokens)
      .where(and(eq(oauthTokens.userId, id), eq(oauthTokens.provider, "google")))
      .limit(1),
  ])
  // Link di prenotazione (lib/booking.ts): funziona solo con Google collegato
  // Chi ha il link del team (TEAM_LINK_OWNERS) dà /prenota: i clienti prenotano su Aurora e Gabriele Torta
  const bookingPath = TEAM_LINK_OWNERS.includes(id) ? "/prenota" : user && token ? `/prenota/${bookingSlug({ id, name: user.name }, everyone)}` : null
  return { color: availabilityColor(id, user?.color), availability: data[id], bookingPath }
}

/** Disponibilità dei sales attivi, senza chi le guarda. Solo per gli admin. */
export async function getTeamAvailability() {
  const session = await auth()
  const role = (session?.user as Record<string, unknown> | undefined)?.role
  if (!session?.user?.id || (role !== "admin" && role !== "both")) throw new Error("Operazione riservata agli admin")

  const people = await db
    .select({ id: users.id, name: users.name, color: users.color, avatar: users.avatar })
    .from(users)
    .where(and(eq(users.active, true), inArray(users.role, ["sales", "both"]), ne(users.id, session.user.id)))
    .orderBy(asc(users.createdAt))
  const data = await loadAvailability(people.map((p) => p.id))
  return people.map((person) => ({
    person: { ...person, color: availabilityColor(person.id, person.color) },
    availability: data[person.id],
  }))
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
