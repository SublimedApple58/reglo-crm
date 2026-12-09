"use server"

import { revalidatePath } from "next/cache"
import { and, eq } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { activities, autoscuole, scriptNotes } from "@/lib/db/schema"
import { cleanScriptState, EMPTY_SCRIPT, SCRIPT_ACTIVITY_TITLE, type ScriptState, scriptHistoryLines } from "@/lib/script"

/** Script di un'autoscuola (vuoto se non è mai stato usato). Lo vedono tutti quelli che vedono la scheda. */
export async function getScript(autoscuolaId: string): Promise<ScriptState> {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")
  const [row] = await db.select({ state: scriptNotes.state }).from(scriptNotes).where(eq(scriptNotes.autoscuolaId, autoscuolaId))
  return row ? cleanScriptState(row.state) : EMPTY_SCRIPT
}

/**
 * Salva lo script e tiene aggiornata la sua voce di storico: «Chiamata con lo script», una sola,
 * con le note scritte (si crea alla prima nota, sparisce se le note tornano vuote).
 * Restituisce true se la voce di storico è cambiata.
 */
export async function saveScript(autoscuolaId: string, input: ScriptState): Promise<boolean> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const userId = session.user.id
  const state = cleanScriptState(input)

  const [school] = await db.select({ id: autoscuole.id }).from(autoscuole).where(eq(autoscuole.id, autoscuolaId))
  if (!school) throw new Error("Autoscuola non trovata")

  const [row] = await db.select().from(scriptNotes).where(eq(scriptNotes.autoscuolaId, autoscuolaId))
  const body = scriptHistoryLines(state).join("\n")
  const previousBody = row ? scriptHistoryLines(cleanScriptState(row.state)).join("\n") : ""

  let activityId = row?.activityId ?? null
  if (activityId) {
    // La voce potrebbe essere stata tolta (es. cancellazione dell'autoscuola a metà)
    const [existing] = await db
      .select({ id: activities.id })
      .from(activities)
      .where(and(eq(activities.id, activityId), eq(activities.autoscuolaId, autoscuolaId)))
    if (!existing) activityId = null
  }

  if (body && activityId) {
    if (body !== previousBody) await db.update(activities).set({ body, userId }).where(eq(activities.id, activityId))
  } else if (body) {
    const [created] = await db
      .insert(activities)
      .values({ autoscuolaId, userId, type: "call", title: SCRIPT_ACTIVITY_TITLE, body, status: "completed" })
      .returning({ id: activities.id })
    activityId = created.id
  } else if (activityId) {
    await db.delete(activities).where(eq(activities.id, activityId))
    activityId = null
  }

  await db
    .insert(scriptNotes)
    .values({ autoscuolaId, state, activityId, updatedBy: userId, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: scriptNotes.autoscuolaId,
      set: { state, activityId, updatedBy: userId, updatedAt: new Date() },
    })

  const changed = body !== previousBody || activityId !== (row?.activityId ?? null)
  if (changed) revalidatePath(`/autoscuola/${autoscuolaId}`)
  return changed
}
