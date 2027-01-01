// Modalità Focus e Classifica (specifiche CRM Sales, sezione 10; Focus.dc.html, Classifica.dc.html).
// Regole pure, testate in lib/focus.test.ts. Orari in ora italiana «di parete» ("YYYY-MM-DDTHH:mm").

import { countWorkdays, PARAMS, type Params, reverseFunnel, WORKDAYS, type Workday } from "@/lib/calcolatore"
import { callbackLateMinutes, lateText } from "@/lib/callback"

// ── Esiti e punti ──────────────────────────────────────────────────────────

export type OutcomeId = "appuntamento" | "da_richiamare" | "non_risponde" | "non_interessato"

export const OUTCOMES: Record<OutcomeId, { label: string; points: number; color: string }> = {
  appuntamento: { label: "Appuntamento fissato", points: 50, color: "#1f9d55" },
  da_richiamare: { label: "Da richiamare", points: 10, color: "#5b7a99" },
  non_risponde: { label: "Non risponde", points: 0, color: "#8a8a8a" },
  non_interessato: { label: "Non interessato", points: -5, color: "#c13515" },
}

export function isOutcome(value: unknown): value is OutcomeId {
  return typeof value === "string" && value in OUTCOMES
}

/** Oltre le 2 ore il cronometro è rimasto acceso da solo: la durata non si salva. */
const MAX_CALL_SECONDS = 2 * 3600

/** Durata della chiamata mandata dal browser, oppure null se manca o non ha senso. */
export function callSeconds(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_CALL_SECONDS ? Math.round(value) : null
}

/** «35 sec», «4 min». */
export function durationText(seconds: number) {
  return seconds < 60 ? `${seconds} sec` : `${Math.round(seconds / 60)} min`
}

// ── Coda ───────────────────────────────────────────────────────────────────

/** Perché è in coda. Ordine delle specifiche: richiami a orario, No show, Da richiamare, Non risponde, Da chiamare. */
export type QueueKind = "no_show" | "da_richiamare" | "non_risponde" | "da_chiamare"

export type FocusItem = {
  id: string
  name: string
  place: string
  phone: string | null
  email: string | null
  owner: string | null
  kind: QueueKind
  /** Richiamo a orario (solo Da richiamare). */
  callbackWall: string | null
  contact: "titolare" | "receptionist"
  /** «Dove eravate»: l'ultima nota scritta. */
  note: string | null
}

export function heatOf(item: Pick<FocusItem, "kind" | "contact">): { label: string; color: string; ink: string } {
  if (item.kind === "da_richiamare")
    return item.contact === "receptionist"
      ? { label: "Richiamare la receptionist", color: "#94A3B8", ink: "#ffffff" }
      : { label: "Richiamare il titolare", color: "#64748B", ink: "#ffffff" }
  if (item.kind === "no_show") return { label: "No show", color: "#F08C3A", ink: "#ffffff" }
  if (item.kind === "non_risponde") return { label: "Non risponde", color: "#CBD5E1", ink: "#334155" }
  return { label: "Da chiamare", color: "#9CA3AF", ink: "#ffffff" }
}

const minutes = (a: string, b: string) => (Date.parse(`${a.slice(0, 16)}Z`) - Date.parse(`${b.slice(0, 16)}Z`)) / 60000

/** In coda adesso? I richiami a orario entrano 2 minuti prima; quelli di giorni futuri non entrano. */
export function isAvailable(item: Pick<FocusItem, "callbackWall">, nowWall: string) {
  if (!item.callbackWall) return true
  return minutes(item.callbackWall, nowWall) <= 2
}

/** Richiamo a orario passato da più di 5 minuti. */
export function isLate(item: Pick<FocusItem, "callbackWall">, nowWall: string) {
  return !!item.callbackWall && minutes(nowWall, item.callbackWall) > 5
}

function rankOf(item: FocusItem, nowWall: string) {
  if (item.callbackWall) {
    const t = Date.parse(`${item.callbackWall.slice(0, 16)}Z`) / 1e13
    return (isLate(item, nowWall) ? -1 : 0) + t
  }
  if (item.kind === "no_show") return 1
  if (item.kind === "da_richiamare") return item.contact === "receptionist" ? 2.1 : 2
  if (item.kind === "non_risponde") return 3
  return 4
}

/** Coda di adesso: disponibili, in ordine; quelli saltati in fondo; quello scelto a mano in cima. */
export function focusQueue(items: FocusItem[], nowWall: string, skips: string[] = [], pin = ""): FocusItem[] {
  const index = new Map(items.map((c, i) => [c.id, i]))
  let queue = items
    .filter((c) => isAvailable(c, nowWall))
    .sort((a, b) => rankOf(a, nowWall) - rankOf(b, nowWall) || index.get(a.id)! - index.get(b.id)!)
  queue = queue.filter((c) => !skips.includes(c.id)).concat(queue.filter((c) => skips.includes(c.id)))
  const pinned = queue.find((c) => c.id === pin)
  return pinned ? [pinned, ...queue.filter((c) => c !== pinned)] : queue
}

/** «Alle 15:00», «Alle 15:00, in ritardo di 20 min», «Dal 7 dic, in ritardo di 2 giorni». */
export function whenLabel(item: Pick<FocusItem, "callbackWall">, nowWall: string) {
  if (!item.callbackWall) return ""
  const at =
    item.callbackWall.slice(0, 10) === nowWall.slice(0, 10)
      ? `Alle ${item.callbackWall.slice(11, 16)}`
      : `Dal ${Number(item.callbackWall.slice(8, 10))} ${MESI_BREVI[Number(item.callbackWall.slice(5, 7)) - 1]}`
  return isLate(item, nowWall) ? `${at}, in ritardo di ${lateText(callbackLateMinutes(item.callbackWall, nowWall))}` : at
}

const MESI_BREVI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]

// ── Obiettivi dal Calcolatore ────────────────────────────────────────────────

export const DEFAULT_GOAL = 580

export function parseDays(value: string | null | undefined): Record<Workday, boolean> {
  const set = value ?? "12345"
  return Object.fromEntries(WORKDAYS.map((d) => [d, set.includes(String(d))])) as Record<Workday, boolean>
}

/** Obiettivi del giorno dal guadagno netto del Calcolatore (default 580 €). */
export function focusTargets(goal: number | null | undefined, days: string | null | undefined, todayWall: string, params: Params = PARAMS) {
  const selected = parseDays(days)
  const year = Number(todayWall.slice(0, 4))
  const month = Number(todayWall.slice(5, 7)) - 1
  const workdays = Math.max(1, countWorkdays(year, month, selected))
  const funnel = reverseFunnel(goal ?? DEFAULT_GOAL, params)
  const apptsDay = funnel.appointments / workdays
  const callsDay = funnel.calls / workdays
  const weekDays = Math.max(1, WORKDAYS.filter((d) => selected[d]).length)
  return {
    goal: goal ?? DEFAULT_GOAL,
    custom: goal != null,
    apptsDay,
    dayAppts: Math.max(1, Math.ceil(apptsDay)),
    dayCalls: Math.max(1, Math.round(callsDay)),
    weekAppts: Math.max(1, Math.round(apptsDay * weekDays)),
  }
}

// ── Classifica ───────────────────────────────────────────────────────────────

export type OutcomeRow = { userId: string; outcome: string; points: number; wall: string }

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86400000
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

/** Lunedì della settimana del giorno, "YYYY-MM-DD". */
export function mondayOf(day: string) {
  const back = (weekdayOf(day) + 6) % 7
  return new Date((dayNumber(day) - back) * 86400000).toISOString().slice(0, 10)
}

export function addDays(day: string, n: number) {
  return new Date((dayNumber(day) + n) * 86400000).toISOString().slice(0, 10)
}

/** Appuntamenti per giorno di un venditore. */
function apptsByDay(rows: OutcomeRow[], userId: string) {
  const map = new Map<string, number>()
  for (const r of rows) if (r.userId === userId && r.outcome === "appuntamento") map.set(r.wall.slice(0, 10), (map.get(r.wall.slice(0, 10)) ?? 0) + 1)
  return map
}

export type WeekRow = {
  userId: string
  appts: number
  points: number
  /** Lunedì–venerdì: obiettivo di appuntamenti raggiunto quel giorno. */
  days: boolean[]
}

/** Totali della settimana che inizia da `monday`, ordinati per punti (Gabriele: la Classifica va per punti). */
export function weekBoard(rows: OutcomeRow[], userIds: string[], monday: string, dayTarget: (userId: string) => number): WeekRow[] {
  const end = addDays(monday, 7)
  const inWeek = rows.filter((r) => r.wall.slice(0, 10) >= monday && r.wall.slice(0, 10) < end)
  return userIds
    .map((userId) => {
      const mine = inWeek.filter((r) => r.userId === userId)
      const perDay = apptsByDay(mine, userId)
      return {
        userId,
        appts: mine.filter((r) => r.outcome === "appuntamento").length,
        points: mine.reduce((n, r) => n + r.points, 0),
        days: [0, 1, 2, 3, 4].map((i) => (perDay.get(addDays(monday, i)) ?? 0) >= dayTarget(userId)),
      }
    })
    .sort((a, b) => b.points - a.points || b.appts - a.appts)
}

/** Posti guadagnati rispetto alla settimana prima (positivo = salito). null se la settimana prima non c'era nessuno. */
export function trendOf(userId: string, now: WeekRow[], before: WeekRow[]) {
  if (!before.some((r) => r.points > 0)) return null
  return before.findIndex((r) => r.userId === userId) - now.findIndex((r) => r.userId === userId)
}

/** Giorni di fila con l'obiettivo raggiunto, contando solo i giorni lavorativi scelti; oggi conta se è già fatto. */
export function dayStreak(rows: OutcomeRow[], userId: string, todayWall: string, dayTarget: number, days?: string | null) {
  const selected = parseDays(days)
  const perDay = apptsByDay(rows, userId)
  const today = todayWall.slice(0, 10)
  let day = (perDay.get(today) ?? 0) >= dayTarget ? today : addDays(today, -1)
  let streak = 0
  for (let guard = 0; guard < 400; guard++, day = addDays(day, -1)) {
    const wd = weekdayOf(day)
    if (!WORKDAYS.includes(wd as Workday) || !selected[wd as Workday]) continue
    if ((perDay.get(day) ?? 0) >= dayTarget) streak++
    else break
  }
  return streak
}

/** Messaggio dopo un esito (Focus.dc.html). */
export function praiseText(outcome: OutcomeId, opts: { passed?: string; rank?: number; goalReached?: boolean }) {
  if (opts.passed && !opts.goalReached) return `Hai superato ${opts.passed}! Ora sei ${opts.rank}°`
  if (outcome === "appuntamento") return opts.goalReached ? "Traguardo! Obiettivo di oggi fatto" : "Appuntamento preso!"
  if (outcome === "non_risponde") return "Non risponde, avanti il prossimo"
  if (outcome === "non_interessato") return "Capita. Avanti il prossimo"
  return "Segnato, lo richiami dopo"
}

/** «1.250» */
export const formatPoints = (n: number) => (n < 0 ? `−${(-n).toLocaleString("it-IT")}` : n.toLocaleString("it-IT"))
