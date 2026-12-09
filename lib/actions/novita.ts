"use server"

import { and, asc, eq, inArray } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { salesTerritories, users } from "@/lib/db/schema"
import { NOVITA_ID } from "@/lib/novita"

/** Vero finché l'utente non ha chiuso la card delle novità con la X, su qualsiasi dispositivo. */
export async function shouldShowNovita(): Promise<boolean> {
  const session = await auth()
  if (!session?.user?.id) return false
  try {
    const [user] = await db
      .select({ seen: users.novitaSeen })
      .from(users)
      .where(and(eq(users.id, session.user.id), eq(users.active, true)))
    return Boolean(user) && user.seen !== NOVITA_ID
  } catch (err) {
    // La card non deve mai bloccare il menu
    console.error("Novità:", err)
    return false
  }
}

export async function markNovitaSeen() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  await db.update(users).set({ novitaSeen: NOVITA_ID }).where(eq(users.id, session.user.id))
}

export type NovitaTeam = {
  /** Territori veri di Assegnazioni, per l'anteprima della Mappa. */
  territories: { region: string; name: string; color: string }[]
  /** Venditori attivi, per l'anteprima della Classifica (i numeri sono di esempio). */
  people: { id: string; name: string; avatar: string | null; color: string }[]
}

export async function getNovitaTeam(): Promise<NovitaTeam> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const [territories, people] = await Promise.all([
    db
      .select({ region: salesTerritories.region, name: users.name, color: users.color })
      .from(salesTerritories)
      .innerJoin(users, eq(salesTerritories.userId, users.id)),
    db
      .select({ id: users.id, name: users.name, avatar: users.avatar, color: users.color })
      .from(users)
      .where(and(eq(users.active, true), inArray(users.role, ["sales", "both"])))
      .orderBy(asc(users.name)),
  ])
  return { territories, people: people.slice(0, 4) }
}
