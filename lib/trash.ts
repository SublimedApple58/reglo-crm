import { type SQL, sql } from "drizzle-orm"

// Cestino delle autoscuole (Gabriele, 31/12/2026; tabella autoscuole_cestino, drizzle/0026). «Elimina» salva una
// copia completa e poi toglie le righe, «Ripristina» le rimette con gli stessi id. Così nessun'altra query del
// CRM deve sapere che il cestino esiste. Le istruzioni vanno eseguite tutte insieme in db.batch (una transazione).
//
// Una nuova tabella con autoscuola_id legata ad autoscuole va aggiunta qui, altrimenti «Elimina» fallisce.
// focus_outcomes e notifications non hanno il vincolo e restano dove sono: i punti di Focus non si perdono.

/** Tabelle legate all'autoscuola, nell'ordine in cui si tolgono. */
export const TRASH_TABLES = ["commission_lines", "documents", "script_notes", "activities", "contract_requests"] as const

export function trashStatements(id: string, deletedBy: string): SQL[] {
  const copies = sql.join(
    TRASH_TABLES.map(
      (t) =>
        sql`${sql.raw(`'${t}'`)}, (SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) FROM ${sql.raw(t)} t WHERE t.autoscuola_id = a.id)`
    ),
    sql`, `
  )
  return [
    // Blocca la riga: finché non finisce, nessuno può aggiungerle attività che resterebbero fuori dalla copia
    sql`SELECT id FROM autoscuole WHERE id = ${id} FOR UPDATE`,
    sql`INSERT INTO autoscuole_cestino (id, name, town, province, assigned_to, deleted_by, data)
      SELECT a.id, a.name, a.town, a.province, a.assigned_to, ${deletedBy}, jsonb_build_object(
        'autoscuole', to_jsonb(a),
        'sedi', (SELECT coalesce(jsonb_agg(s.id), '[]'::jsonb) FROM autoscuole s WHERE s.group_id = a.group_id AND s.id <> a.id),
        ${copies})
      FROM autoscuole a WHERE a.id = ${id}`,
    ...TRASH_TABLES.map((t) => sql`DELETE FROM ${sql.raw(t)} WHERE autoscuola_id = ${id}`),
    sql`DELETE FROM autoscuole WHERE id = ${id}`,
  ]
}

/** Torna senza gruppo: le sedi si riuniscono dopo, se è ancora possibile (restoreAutoscuola). */
export function restoreStatements(id: string): SQL[] {
  return [
    sql`SELECT id FROM autoscuole_cestino WHERE id = ${id} FOR UPDATE`,
    sql`INSERT INTO autoscuole SELECT r.* FROM autoscuole_cestino c,
      jsonb_populate_record(NULL::autoscuole, (c.data->'autoscuole') || '{"group_id": null, "is_group_primary": false}'::jsonb) r
      WHERE c.id = ${id}`,
    ...[...TRASH_TABLES].reverse().map(
      (t) => sql`INSERT INTO ${sql.raw(t)} SELECT r.* FROM autoscuole_cestino c,
      jsonb_populate_recordset(NULL::${sql.raw(t)}, c.data->${sql.raw(`'${t}'`)}) r WHERE c.id = ${id}`
    ),
    sql`DELETE FROM autoscuole_cestino WHERE id = ${id}`,
  ]
}
