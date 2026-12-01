"use server"

import { and, eq, inArray } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { users } from "@/lib/db/schema"
import { NOVITA_ID } from "@/lib/novita"

/** Vero finché il sales (anche con ruolo «both») non ha chiuso il popup, su qualsiasi dispositivo. */
export async function shouldShowNovita(): Promise<boolean> {
  const session = await auth()
  if (!session?.user?.id) return false
  try {
    const [user] = await db
      .select({ seen: users.novitaSeen })
      .from(users)
      .where(and(eq(users.id, session.user.id), eq(users.active, true), inArray(users.role, ["sales", "both"])))
    return Boolean(user) && user.seen !== NOVITA_ID
  } catch (err) {
    // Il popup non deve mai bloccare la Pipeline
    console.error("Novità:", err)
    return false
  }
}

export async function markNovitaSeen() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  await db.update(users).set({ novitaSeen: NOVITA_ID }).where(eq(users.id, session.user.id))
}
