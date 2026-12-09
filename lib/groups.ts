import { sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { autoscuole } from "@/lib/db/schema"

// Sedi unite («Unisci sedi», Gabriele 9/12/2026): il gruppo è un cliente solo.
// - Stato, venditore, richiamo, prova, mese «da risentire» e motivo sono uguali per tutte le sedi:
//   chi li cambia su una sede li cambia per tutto il gruppo (groupIdsOf).
// - In Pipeline, mappa, Focus, Home e conteggi si vede solo la sede principale (visibleSede).
// - Lo storico della scheda mostra le attività di tutte le sedi.

/** Condizione SQL: sede senza gruppo o principale del suo gruppo. */
export const visibleSede = sql`(${autoscuole.groupId} IS NULL OR ${autoscuole.isGroupPrimary})`

/** Id di tutte le sedi del gruppo di `id` (solo `id` se non è in un gruppo). */
export async function groupIdsOf(id: string): Promise<string[]> {
  const rows = await db
    .select({ id: autoscuole.id })
    .from(autoscuole)
    .where(
      sql`${autoscuole.id} = ${id} OR ${autoscuole.groupId} = (SELECT g.group_id FROM autoscuole g WHERE g.id = ${id})`
    )
  return rows.length ? rows.map((r) => r.id) : [id]
}
