"use server"

import { cookies } from "next/headers"
import { and, asc, eq } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { users } from "@/lib/db/schema"
import { VIEW_AS_USERS, VIEW_COOKIE, VIEW_MAX_AGE } from "@/lib/view-as"

/** Chi è davvero collegato, anche mentre guarda come un altro. */
async function canViewAs() {
  const session = await auth()
  const realId = session?.user?.viewerId ?? session?.user?.id
  return !!realId && VIEW_AS_USERS.includes(realId)
}

/** I sales tra cui scegliere; vuoto per chi non può usare «Vedi come…». */
export async function getViewAsPeople() {
  if (!(await canViewAs())) return []
  return db
    .select({ id: users.id, name: users.name, color: users.color, avatar: users.avatar })
    .from(users)
    .where(and(eq(users.active, true), eq(users.role, "sales")))
    .orderBy(asc(users.name))
}

/** Con null si torna a sé stessi. */
export async function setViewAs(userId: string | null) {
  const jar = await cookies()
  if (!userId) {
    jar.delete(VIEW_COOKIE)
    return
  }
  const people = await getViewAsPeople()
  if (!people.some((p) => p.id === userId)) throw new Error("Non autorizzato")
  jar.set(VIEW_COOKIE, userId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: VIEW_MAX_AGE,
  })
}
