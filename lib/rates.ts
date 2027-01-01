import { cache } from "react"
import { sql } from "drizzle-orm"
import { type RateCounts, realParams } from "@/lib/calcolatore"
import { db } from "@/lib/db"
import { ALL_ACTIVITIES } from "@/lib/report-data"
import { instantFromWall } from "@/lib/rome-time"

// Percentuali vere dei passaggi, per il Calcolatore e per Metriche e KPI (Gabriele, 1/1/2027).
// Si ricalcolano dai dati: niente da salvare né da lanciare ogni mese.

/** «YYYY-MM» spostato di n mesi. */
export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number)
  const index = y * 12 + m - 1 + n
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`
}

export const monthStart = (month: string) => instantFromWall(`${month}-01T00:00`).toISOString()

/** Demo con esito valido: quello segnato per l'orario attuale (lib/demo-outcome.ts). */
export const DEMO_DONE = sql`a.type = 'meeting' AND a.status = 'scheduled' AND a.title ILIKE 'demo%' AND a.outcome_for = a.scheduled_at`

/** Conteggi da `from` (compreso) a `to` (escluso), mesi «YYYY-MM». Con `userId` solo i suoi. */
export async function rateCounts(from: string, to: string, userId?: string): Promise<RateCounts> {
  const start = monthStart(from)
  const end = monthStart(to)
  const [calls, demos] = await Promise.all([
    // Chi risponde si sa solo dalle chiamate fatte in Focus
    db.execute<{ calls: number; answers: number; appts: number }>(sql`
      SELECT count(*)::int calls, count(*) FILTER (WHERE outcome <> 'non_risponde')::int answers,
        count(*) FILTER (WHERE outcome = 'appuntamento')::int appts
      FROM focus_outcomes WHERE created_at >= ${start}::timestamp AND created_at < ${end}::timestamp
        ${userId ? sql`AND user_id = ${userId}` : sql``}`),
    db.execute<{ done: number; no_show: number; schools: number; signed: number }>(sql`
      WITH d AS (
        SELECT a.autoscuola_id, a.outcome FROM ${ALL_ACTIVITIES} a
        WHERE ${DEMO_DONE} AND a.scheduled_at >= ${start}::timestamp AND a.scheduled_at < ${end}::timestamp
          ${userId ? sql`AND (a.user_id = ${userId} OR a.follower = ${userId} OR a.closer = ${userId})` : sql``}
      ), signed AS (
        SELECT DISTINCT a.autoscuola_id FROM ${ALL_ACTIVITIES} a
        WHERE a.type = 'stage_change' AND a.created_at >= ${start}::timestamp AND a.created_at < ${end}::timestamp
          AND split_part(a.body, E'\n', 1) ~ '→ (Contratto firmato|Cliente)$'
      )
      SELECT count(*) FILTER (WHERE outcome = 'fatta')::int done, count(*) FILTER (WHERE outcome = 'no_show')::int no_show,
        count(DISTINCT autoscuola_id) FILTER (WHERE outcome = 'fatta')::int schools,
        count(DISTINCT autoscuola_id) FILTER (WHERE outcome = 'fatta' AND autoscuola_id IN (SELECT autoscuola_id FROM signed))::int signed
      FROM d`),
  ])
  const c = calls.rows[0]
  const d = demos.rows[0]
  return {
    answer: { done: c.answers, of: c.calls },
    set: { done: c.appts, of: c.answers },
    show: { done: d.done, of: d.done + d.no_show },
    close: { done: d.signed, of: d.schools },
  }
}

/** Percentuali valide in un mese: quelle dei tre mesi prima, di tutto il team. Un mese passato non cambia più. */
export const ratesFor = cache(async (month: string) => realParams(await rateCounts(shiftMonth(month, -3), month)))
