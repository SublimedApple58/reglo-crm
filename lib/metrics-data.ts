import { sql } from "drizzle-orm"
import type { RateId } from "@/lib/calcolatore"
import { NON_CHIUSO_REASONS } from "@/lib/constants"
import { db } from "@/lib/db"
import { DEMO_DONE, monthStart, rateCounts, ratesFor, shiftMonth } from "@/lib/rates"
import { ALL_ACTIVITIES } from "@/lib/report-data"
import { wallFromInstant } from "@/lib/rome-time"
import { SCRIPT_ACTIVITY_TITLE } from "@/lib/script"

// Metriche e KPI (Gabriele, 1/1/2027): gli admin vedono il team, ogni sales solo i suoi numeri.
// Incassato e commissioni arriveranno con Contratti e fatture.

export type MeasureId = "calls" | "appointments" | "demos" | "customers"
/** Primo mese in cui il numero esiste davvero nel CRM: prima è null, mai zero. */
const SINCE: Record<MeasureId, string> = { calls: "2026-09", appointments: "2026-09", demos: "2027-01", customers: "2026-12" }
const FIRST_MONTH = "2026-09"
const SHOWN = 6

const OTHER = "Altro"
const REASONS: readonly string[] = NON_CHIUSO_REASONS
const monthOf = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Rome', 'YYYY-MM')`)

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

  const [counted, rates, usual, reasons] = await Promise.all([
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
      WHERE ${DEMO_DONE} AND a.outcome = 'fatta' AND ${between("a.scheduled_at")} ${followed} GROUP BY 2
      UNION ALL
      SELECT 'customers', ${monthOf("a.created_at")}, count(DISTINCT a.autoscuola_id)::int FROM ${ALL_ACTIVITIES} a
      WHERE a.type = 'stage_change' AND split_part(a.body, E'\n', 1) LIKE '%→ Cliente' AND ${between("a.created_at")} ${followed} GROUP BY 2`),
    rateCounts(month, shiftMonth(month, 1), me),
    ratesFor(month),
    db.execute<{ id: string; name: string; reason: string | null }>(sql`
      SELECT id, name, lost_reason AS reason FROM autoscuole WHERE stage_id = 'non_chiuso' ${me ? sql`AND assigned_to = ${me}` : sql``} ORDER BY name`),
  ])

  const series = (id: MeasureId) =>
    months.map((m) => ({ month: m, n: m < SINCE[id] ? null : (counted.rows.find((r) => r.measure === id && r.month === m)?.n ?? 0) }))
  const byReason = new Map<string, number>()
  /** «Altro» e i motivi scritti a mano prima dell'elenco fisso: si leggono uno per uno. */
  const written: { id: string; name: string; text: string }[] = []
  for (const { id, name, reason } of reasons.rows) {
    const label = !reason ? "Motivo non scritto" : (REASONS.find((r) => reason === r || reason.startsWith(`${r}, `)) ?? OTHER)
    const text = reason?.replace(/^Altro(, )?/, "").trim()
    if (label === OTHER && text) written.push({ id, name, text })
    byReason.set(label, (byReason.get(label) ?? 0) + 1)
  }

  return {
    month,
    current,
    first: FIRST_MONTH,
    team: !me,
    series: { calls: series("calls"), appointments: series("appointments"), demos: series("demos"), customers: series("customers") },
    rates,
    usual: { params: Object.fromEntries((["answer", "set", "show", "close"] as RateId[]).map((id) => [id, usual.params[id]])) as Record<RateId, number>, real: usual.real },
    reasons: [...byReason].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n),
    written,
  }
}
