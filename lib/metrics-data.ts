import { sql } from "drizzle-orm"
import type { RateId } from "@/lib/calcolatore"
import { db } from "@/lib/db"
import { type Deal, dealMetrics, isWon } from "@/lib/deals"
import { DEMO_DONE, monthStart, rateCounts, ratesFor, shiftMonth } from "@/lib/rates"
import { ALL_ACTIVITIES } from "@/lib/report-data"
import { wallFromInstant } from "@/lib/rome-time"
import { SCRIPT_ACTIVITY_TITLE } from "@/lib/script"

// Metriche e KPI (Gabriele, 1/1/2027): gli admin vedono il team, ogni sales solo i suoi numeri.
// Incassato e commissioni arriveranno con Contratti e fatture.

export type MeasureId = "calls" | "appointments" | "demos" | "customers"
/** Primo mese in cui il numero esiste davvero nel CRM: prima è null, mai zero. */
const SINCE: Record<MeasureId, string> = { calls: "2026-09", appointments: "2026-09", demos: "2027-01", customers: "2026-05" }
const FIRST_MONTH = "2026-09"
const SHOWN = 6

const monthOf = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Rome', 'YYYY-MM')`)

/**
 * Una riga per autoscuola (o gruppo di sedi) con almeno una chiamata, una demo o un esito.
 * Fino a novembre 2026 i cambi di stato erano scritti «Stage cambiato a "cliente"», poi «… → Cliente».
 */
async function loadDeals(me: string | undefined): Promise<Deal[]> {
  const ms = (filter: string, pick: "min" | "max", column = "a.created_at") =>
    sql.raw(`(extract(epoch FROM ${pick}(${column}) FILTER (WHERE ${filter})) * 1000)::float8`)
  const into = (label: string, id: string) => `a.type = 'stage_change' AND a.line ~ '(→ ${label}|"${id}".*)$'`
  const { rows } = await db.execute<Deal>(sql`
    WITH a AS (
      SELECT coalesce(s.group_id, s.id) AS deal, x.type, x.title, x.status, x.created_at, x.scheduled_at, x.calendar_event_id,
        split_part(x.body, E'\n', 1) AS line,
        x.outcome_for = x.scheduled_at AND x.outcome IN ('no_show', 'spostata') AS missed
      FROM activities x JOIN autoscuole s ON s.id = x.autoscuola_id
    ), d AS (
      SELECT a.deal,
        ${ms("a.type = 'call'", "min")} AS "firstCall",
        ${ms("a.type = 'meeting' AND a.title ILIKE 'demo%' AND a.status <> 'cancelled' AND a.missed IS NOT TRUE AND a.scheduled_at < now() AT TIME ZONE 'UTC'", "max", "a.scheduled_at")} AS demo,
        ${ms(into("Cliente", "cliente"), "min")} AS won,
        ${ms(into("(Non chiuso|Non interessato)", '(non_chiuso|non_interessato)'), "max")} AS lost
      FROM a GROUP BY a.deal
    )
    SELECT s.stage_id AS stage, d."firstCall", d.demo, d.won, d.lost
    FROM d JOIN LATERAL (
      SELECT stage_id, assigned_to, closer FROM autoscuole
      WHERE coalesce(group_id, id) = d.deal ORDER BY is_group_primary DESC LIMIT 1
    ) s ON true
    WHERE (d."firstCall" IS NOT NULL OR d.demo IS NOT NULL OR d.won IS NOT NULL OR d.lost IS NOT NULL)
      ${me ? sql`AND (s.assigned_to = ${me} OR s.closer = ${me})` : sql``}`)
  return rows
}

/** Numeri del team, oppure di un solo venditore (`me`). */
export async function buildMetrics(asked: string | undefined, me: string | undefined) {
  const current = wallFromInstant(new Date()).slice(0, 7)
  const month =
    asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? (asked > current ? current : asked < FIRST_MONTH ? FIRST_MONTH : asked) : current
  const months = Array.from({ length: SHOWN }, (_, i) => shiftMonth(month, i - SHOWN + 1))
  const start = monthStart(months[0])
  const end = monthStart(shiftMonth(month, 1))
  const between = (column: string) => sql`${sql.raw(column)} >= ${start}::timestamp AND ${sql.raw(column)} < ${end}::timestamp`
  const mine = me ? sql`AND a.user_id = ${me}` : sql``
  const followed = me ? sql`AND (a.user_id = ${me} OR a.follower = ${me} OR a.closer = ${me})` : sql``

  const [counted, rates, usual, deals] = await Promise.all([
    db.execute<{ measure: MeasureId; month: string; n: number }>(sql`
      SELECT 'calls' AS measure, month, sum(n)::int AS n FROM (
        SELECT ${monthOf("created_at")} AS month, count(*) AS n FROM focus_outcomes
        WHERE ${between("created_at")} ${me ? sql`AND user_id = ${me}` : sql``} GROUP BY 1
        UNION ALL
        SELECT ${monthOf("a.created_at")}, count(*) FROM ${ALL_ACTIVITIES} a
        WHERE a.type = 'call' AND a.title <> ${SCRIPT_ACTIVITY_TITLE} AND a.title NOT LIKE 'Chiamata in Focus%' AND ${between("a.created_at")} ${mine}
        GROUP BY 1
      ) c GROUP BY month
      UNION ALL
      SELECT 'appointments', ${monthOf("a.created_at")}, count(*)::int FROM ${ALL_ACTIVITIES} a
      WHERE a.type = 'meeting' AND a.status <> 'cancelled' AND a.title ILIKE 'demo%' AND ${between("a.created_at")} ${mine} GROUP BY 2
      UNION ALL
      SELECT 'demos', ${monthOf("a.scheduled_at")}, count(*)::int FROM ${ALL_ACTIVITIES} a
      WHERE ${DEMO_DONE} AND a.outcome = 'fatta' AND ${between("a.scheduled_at")} ${followed} GROUP BY 2`),
    rateCounts(month, shiftMonth(month, 1), me),
    ratesFor(month),
    loadDeals(me),
  ])

  const series = (id: MeasureId) =>
    months.map((m) => ({ month: m, n: m < SINCE[id] ? null : (counted.rows.find((r) => r.measure === id && r.month === m)?.n ?? 0) }))
  const customers = new Map<string, number>()
  for (const d of deals) {
    if (!isWon(d)) continue
    const m = wallFromInstant(new Date(d.won!)).slice(0, 7)
    customers.set(m, (customers.get(m) ?? 0) + 1)
  }

  return {
    month,
    current,
    first: FIRST_MONTH,
    team: !me,
    series: { calls: series("calls"), appointments: series("appointments"), demos: series("demos"), customers: months.map((m) => ({ month: m, n: m < SINCE.customers ? null : (customers.get(m) ?? 0) })) },
    rates,
    usual: { params: Object.fromEntries((["answer", "set", "show", "close"] as RateId[]).map((id) => [id, usual.params[id]])) as Record<RateId, number>, real: usual.real },
    /** Ultimi sei mesi, fino a quello scelto. */
    deals: { from: months[0], ...dealMetrics(deals, Date.parse(start), Date.parse(end)) },
  }
}
