"use server"

import { auth } from "@/lib/auth"
import { buildMetrics } from "@/lib/metrics-data"

/** Gli admin vedono il team, ogni sales solo i suoi numeri: lo decide il server. */
export async function getMetrics(month?: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const role = (session.user as Record<string, unknown>).role
  return buildMetrics(month, role === "admin" || role === "both" ? undefined : session.user.id)
}
