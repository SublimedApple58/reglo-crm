"use server"

import { and, asc, eq } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { users } from "@/lib/db/schema"
import { VIEW_AS_USERS } from "@/lib/view-as"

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
