"use server"

import type { BatchItem } from "drizzle-orm/batch"
import { and, asc, eq, gte, inArray, ne } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { type Availability, availabilityColor, currentWeek, isSame, type Kind, KINDS, parseAvailability, shortWeek } from "@/lib/availability"
import { db } from "@/lib/db"
import { loadAvailability, TABLES } from "@/lib/availability-data"
import { oauthTokens, users, workChanges } from "@/lib/db/schema"
import { bookingSlug, TEAM_LINK_OWNERS } from "@/lib/booking"

export async function getMyAvailability() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const id = session.user.id
  const [[user], work, booking, everyone, [token]] = await Promise.all([
    db.select({ color: users.color, name: users.name }).from(users).where(eq(users.id, id)),
    loadAvailability([id], "work"),
    loadAvailability([id], "booking"),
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
  return { color: availabilityColor(id, user?.color), availability: { work: work[id], booking: booking[id] }, bookingPath }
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
  const ids = people.map((p) => p.id)
  const [work, booking] = await Promise.all([loadAvailability(ids, "work"), loadAvailability(ids, "booking")])
  return people.map((person) => ({
    person: { ...person, color: availabilityColor(person.id, person.color) },
    availability: { work: work[person.id], booking: booking[person.id] },
  }))
}

/**
 * Salva le proprie disponibilità da questa settimana in poi (sostituisce quelle salvate). Arrivano solo
 * quelle cambiate: lavoro, clienti o entrambe. Le settimane passate non si toccano mai, nemmeno con dati
 * scritti a mano.
 */
export async function saveMyAvailability(
  input: Partial<Record<Kind, Availability>>,
  clientWeek: string
): Promise<"ok" | "new-week" | "short" | "invalid"> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const userId = session.user.id

  // Pagina rimasta aperta dalla settimana scorsa: ciò che ha modificato ora è passato
  const current = currentWeek()
  if (clientWeek !== current) return "new-week"

  const queries: BatchItem<"pg">[] = []
  for (const kind of KINDS) {
    if (!input?.[kind]) continue
    const data = parseAvailability(input[kind], current)
    if (!data) return "invalid"
    if (kind === "work") {
      // Minimo settimanale, anche con dati scritti a mano: le ripetizioni passate restano quelle salvate
      const saved = (await loadAvailability([userId], kind))[userId]
      const next = { ...data, rules: [...saved.rules.filter((r) => r.from < current), ...data.rules] }
      if (shortWeek(next, saved, current)) return "short"
      // Com'era, com'è e quando: il report segnala gli orari cambiati a giornata iniziata
      if (!isSame(next, saved, current)) queries.push(db.insert(workChanges).values({ userId, before: saved, after: next }))
    }
    const { recurring, weeks: exceptions } = TABLES[kind]
    const rules = data.rules.map((r) => ({ userId, fromWeek: r.from, slots: r.slots }))
    const weeks = Object.entries(data.weeks).map(([week, slots]) => ({ userId, week, slots }))
    queries.push(
      db.delete(recurring).where(and(eq(recurring.userId, userId), gte(recurring.fromWeek, current))),
      db.delete(exceptions).where(and(eq(exceptions.userId, userId), gte(exceptions.week, current))),
      ...(rules.length > 0 ? [db.insert(recurring).values(rules)] : []),
      ...(weeks.length > 0 ? [db.insert(exceptions).values(weeks)] : [])
    )
  }
  const [first, ...rest] = queries
  if (!first) return "invalid"

  // db.batch è una transazione: o si salva tutto o niente
  await db.batch([first, ...rest])

  revalidatePath("/disponibilita")
  revalidatePath("/admin/disponibilita-team")
  return "ok"
}
