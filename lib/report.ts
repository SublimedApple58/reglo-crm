import { addDays, type Availability, dayLabel, rangesOf, SLOTS, slotsFor, slotTime, FIRST_HOUR } from "@/lib/availability"
import { isHoliday } from "@/lib/booking"

// Report settimanale (Gabriele, 1/1/2027): quanto si è lavorato rispetto alle 24 ore. Regole pure, testate in
// lib/report.test.ts; i dati li legge lib/report-data.ts.
//
// - Chiamata in Focus: la sua durata vera.
// - Tra un'azione e l'altra il tempo conta solo se la pausa è al massimo di 5 minuti; più lunga vale zero, tutta.
// - Un'azione isolata senza durata (nota, cambio di stato) vale 3 minuti.
// - Demo e incontri: solo se fatti, con la durata vera. Riunioni: solo con Gabriele o Tiziano.
// - Tempi che si sovrappongono contano una volta sola.
// - Festivi e ferie riducono le 24 ore in proporzione.

export const TARGET_HOURS = 24
export const MAX_PAUSE = 5
export const LONE_ACTION = 3
/** Chiamate più lunghe di così contano, ma si segnalano. */
export const LONG_CALL = 30
/** Prima settimana intera con durate, esiti e cambi di orario registrati. */
export const FIRST_FULL_WEEK = "2027-01-04"
export const FIRST_WEEK = "2026-11-30"

const DAY = 1440
export const WEEK_DAYS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"]

export type Kind = "calls" | "admin" | "demo" | "meeting"
/** Minuti dalla mezzanotte di lunedì, ora italiana. */
export type Span = { start: number; end: number; kind: Kind }

export type Action = { at: number; kind: "calls" | "admin"; seconds: number | null; name?: string; id?: string }
export type Demo = {
  id: string
  name: string
  at: number
  planned: number
  outcome: "fatta" | "no_show" | "spostata" | null
  minutes: number | null
}
/** Richiamo fissato in questa settimana; `done` = qualcuno ha lavorato l'autoscuola in giornata. */
export type CallbackDue = { id: string; name: string; at: number; done: boolean }
export type WorkChange = { at: number; before: number[]; after: number[] }

export type WeekInput = {
  userId: string
  week: string
  /** Minuto attuale della settimana: quello che deve ancora succedere non è un buco. */
  now: number
  actions: Action[]
  demos: Demo[]
  meetings: { start: number; end: number }[]
  availability: Availability
  changes: WorkChange[]
  leave: string[]
  callbacks: CallbackDue[]
  results: Results
  calendar: boolean
}

export type Results = { calls: number; appointments: number; demos: number; noShow: number; contracts: number; customers: number }

export type FlagKind = "vuoto" | "esito" | "richiamo" | "orario" | "lunga" | "durata" | "calendario"
export type Flag = { kind: FlagKind; day: number | null; text: string; autoscuolaId?: string }

export type PersonWeek = {
  userId: string
  week: string
  target: number
  worked: number
  by: Record<Kind, number>
  /** Minuti lavorati fuori dagli orari dichiarati. */
  outside: number
  declared: number
  days: { day: string; holiday: boolean; leave: boolean; declared: [number, number][]; spans: Span[]; worked: number }[]
  results: Results
  flags: Flag[]
}

// ── Intervalli ───────────────────────────────────────────────────────
type Range = { start: number; end: number }

export function union(ranges: Range[]): Range[] {
  const out: Range[] = []
  for (const r of [...ranges].filter((r) => r.end > r.start).sort((a, b) => a.start - b.start)) {
    const last = out.at(-1)
    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end)
    else out.push({ start: r.start, end: r.end })
  }
  return out
}

/** Le parti di `span` fuori da `taken` (già unito). */
function minus<T extends Range>(span: T, taken: Range[]): T[] {
  let parts: T[] = [span]
  for (const t of taken) {
    parts = parts.flatMap((p) =>
      t.end <= p.start || t.start >= p.end
        ? [p]
        : [
            ...(t.start > p.start ? [{ ...p, end: t.start }] : []),
            ...(t.end < p.end ? [{ ...p, start: t.end }] : []),
          ]
    )
  }
  return parts
}

const length = (ranges: Range[]) => ranges.reduce((n, r) => n + r.end - r.start, 0)
const overlap = (a: Range[], b: Range[]) => length(a) - length(a.flatMap((x) => minus(x, union(b))))

/** Le azioni nel CRM come tempo: pause fino a MAX_PAUSE comprese, le altre no. */
export function crmSpans(actions: Action[]): Span[] {
  const items = actions
    .map((a) => ({ start: a.at - (a.seconds ?? 0) / 60, end: a.at, kind: a.kind, timed: a.seconds !== null }))
    .sort((a, b) => a.start - b.start || a.end - b.end)
  const out: Span[] = []
  let cluster: { spans: Span[]; end: number; timed: boolean } | null = null
  const close = () => {
    if (!cluster) return
    const start = cluster.spans[0].start
    // Poche azioni senza durata: almeno LONE_ACTION minuti
    if (!cluster.timed && cluster.end - start < LONE_ACTION) cluster.spans[0].start = cluster.end - LONE_ACTION
    out.push(...cluster.spans.filter((s) => s.end > s.start))
  }
  for (const i of items) {
    if (cluster && i.start - cluster.end <= MAX_PAUSE) {
      // La pausa prima di un'azione è servita a prepararla: prende il suo tipo
      if (i.end > cluster.end) cluster.spans.push({ start: cluster.end, end: i.end, kind: i.kind })
      cluster.end = Math.max(cluster.end, i.end)
      cluster.timed ||= i.timed
    } else {
      close()
      cluster = { spans: [{ start: i.start, end: i.end, kind: i.kind }], end: i.end, timed: i.timed }
    }
  }
  close()
  return out
}

// ── Testi ────────────────────────────────────────────────────────────
export function clock(minute: number) {
  const m = Math.floor(((minute % DAY) + DAY) % DAY)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`
}

/** «6 h 30», «45 min», «24 h». */
export function hoursText(minutes: number) {
  const m = Math.round(minutes)
  if (m < 60) return `${m} min`
  return m % 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m / 60} h`
}

export function weekTitle(week: string) {
  const end = addDays(week, 6)
  const year = end.slice(0, 4)
  return `Dal ${dayLabel(week)} al ${dayLabel(end)} ${year}`
}

/** Minuti della settimana di una fascia di Disponibilità. */
const slotStart = (slot: number) => Math.floor(slot / SLOTS) * DAY + FIRST_HOUR * 60 + (slot % SLOTS) * 30

// ── Calcolo ──────────────────────────────────────────────────────────
export function targetMinutes(week: string, leave: string[]) {
  const off = [0, 1, 2, 3, 4].filter((d) => isHoliday(addDays(week, d)) || leave.includes(addDays(week, d))).length
  return Math.round((TARGET_HOURS * 60 * (5 - off)) / 5)
}

export function computeWeek(input: WeekInput): PersonWeek {
  const { week, now } = input
  const inWeek = <T extends Range>(r: T): T => ({ ...r, start: Math.max(0, r.start), end: Math.min(7 * DAY, now, r.end) })
  const done = input.demos.filter((d) => d.outcome === "fatta")

  // Prima le demo, poi le riunioni, poi il CRM: lo stesso minuto non conta due volte
  const layers: Span[][] = [
    done.map((d) => ({ start: d.at, end: d.at + (d.minutes ?? d.planned), kind: "demo" as const })),
    input.meetings.map((m) => ({ ...m, kind: "meeting" as const })),
    crmSpans(input.actions),
  ]
  let taken: Range[] = []
  const spans: Span[] = []
  for (const layer of layers) {
    for (const s of layer.map(inWeek)) {
      const parts = minus(s, taken).filter((p) => p.end > p.start)
      spans.push(...parts)
      taken = union([...taken, ...parts])
    }
  }
  const by: Record<Kind, number> = { calls: 0, admin: 0, demo: 0, meeting: 0 }
  for (const s of spans) by[s.kind] += s.end - s.start
  const worked = length(taken)

  const slots = slotsFor(input.availability, week)
  const declaredRanges = union(slots.map((s) => ({ start: slotStart(s), end: slotStart(s) + 30 })))

  const flags: Flag[] = []
  const days = Array.from({ length: 7 }, (_, d) => {
    const day = addDays(week, d)
    const holiday = isHoliday(day)
    const leave = input.leave.includes(day)
    const range = { start: d * DAY, end: (d + 1) * DAY }
    const clip = <T extends Range>(r: T) => ({ ...r, start: Math.max(r.start, range.start) - range.start, end: Math.min(r.end, range.end) - range.start })
    const mine = spans.map(clip).filter((s) => s.end > s.start).sort((a, b) => a.start - b.start)
    const declared = d < 5 ? rangesOf(slots, d).map(([a, b]): [number, number] => [FIRST_HOUR * 60 + a * 30, FIRST_HOUR * 60 + b * 30]) : []
    if (!holiday && !leave) {
      for (const [a, b] of declared) {
        if (range.start + b > now || b - a < 60) continue
        if (!mine.some((s) => s.start < b && s.end > a)) {
          flags.push({ kind: "vuoto", day: d, text: `Aveva dichiarato ${hoursText(b - a)}, dalle ${clock(a)} alle ${clock(b)}: nessuna traccia` })
        }
      }
    }
    return { day, holiday, leave, declared, spans: mine, worked: length(mine) }
  })

  for (const d of input.demos) {
    if (d.at + d.planned > now) continue
    const day = Math.floor(d.at / DAY)
    if (d.outcome === null) {
      flags.push({ kind: "esito", day, text: `Manca l’esito dell’incontro delle ${clock(d.at)} con ${d.name}: per ora vale zero`, autoscuolaId: d.id })
    }
    if (d.outcome === "fatta" && d.minutes !== null && d.minutes > d.planned) {
      // Solo azioni vere nel tempo aggiunto: la nota scritta appena finita non conta come contraddizione
      const extra = { start: d.at + d.planned, end: d.at + d.minutes }
      const busy = input.actions.filter((a) => a.id !== d.id && a.at > extra.start && a.at < extra.end - 1).length
      if (busy > 0) {
        flags.push({
          kind: "durata",
          day,
          text: `Ha segnato ${d.minutes} minuti invece di ${d.planned} con ${d.name}, ma intanto ha ${busy === 1 ? "1 azione" : `${busy} azioni`} nel CRM su altre autoscuole`,
          autoscuolaId: d.id,
        })
      }
    }
  }
  for (const c of input.callbacks) {
    const day = Math.floor(c.at / DAY)
    const date = addDays(week, day)
    if (c.done || (day + 1) * DAY > now || isHoliday(date) || input.leave.includes(date)) continue
    flags.push({ kind: "richiamo", day, text: `Richiamo saltato: ${c.name}, alle ${clock(c.at)}`, autoscuolaId: c.id })
  }
  for (const a of input.actions) {
    if (a.seconds !== null && a.seconds > LONG_CALL * 60) {
      flags.push({ kind: "lunga", day: Math.floor(a.at / DAY), text: `Chiamata di ${hoursText(a.seconds / 60)}${a.name ? ` con ${a.name}` : ""}`, autoscuolaId: a.id })
    }
  }
  for (const c of input.changes) flags.push(...lateChanges(c))
  if (!input.calendar) flags.push({ kind: "calendario", day: null, text: "Calendario Google non letto: mancano le riunioni" })
  flags.sort((a, b) => (a.day ?? -1) - (b.day ?? -1))

  return {
    userId: input.userId,
    week,
    target: targetMinutes(week, input.leave),
    worked: Math.round(worked),
    by: { calls: Math.round(by.calls), admin: Math.round(by.admin), demo: Math.round(by.demo), meeting: Math.round(by.meeting) },
    outside: Math.round(worked - overlap(taken, declaredRanges)),
    declared: slots.length * 30,
    days,
    results: input.results,
    flags,
  }
}

/** Fasce aggiunte o tolte quando erano già cominciate. */
function lateChanges(c: WorkChange): Flag[] {
  const late = (slots: number[]) => slots.filter((s) => slotStart(s) < c.at)
  const out: Flag[] = []
  const say = (slots: number[], verb: string) => {
    for (let d = 0; d < 5; d++) {
      const ranges = rangesOf(slots, d)
      if (!ranges.length) continue
      const list = ranges.map(([a, b]) => `dalle ${slotTime(a)} alle ${slotTime(b)}`).join(" e ")
      const when = Math.floor(c.at / DAY) === d ? `alle ${clock(c.at)} dello stesso giorno` : `${WEEK_DAYS[Math.floor(c.at / DAY)].toLowerCase()} alle ${clock(c.at)}`
      out.push({ kind: "orario", day: d, text: `${verb} ${list} a orario già iniziato, ${when}` })
    }
  }
  say(late(c.after.filter((s) => !c.before.includes(s))), "Ha aggiunto")
  say(late(c.before.filter((s) => !c.after.includes(s))), "Ha tolto")
  return out
}

// ── Richiami ─────────────────────────────────────────────────────────
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]

/** Ora italiana del richiamo da «Richiamo programmato: Lun 14 dic · 15:00 · Titolare» (wallLabel), scritto il `createdWall`. */
export function callbackWall(text: string, createdWall: string): string | null {
  const m = text.match(/Richiamo programmato: (?:(Oggi)|\S+ (\d{1,2}) ([a-z]{3})(?: (\d{4}))?) · (\d{2}:\d{2})/)
  if (!m) return null
  if (m[1]) return `${createdWall.slice(0, 10)}T${m[5]}`
  const month = MONTHS.indexOf(m[3]) + 1
  if (!month) return null
  return `${m[4] ?? createdWall.slice(0, 4)}-${String(month).padStart(2, "0")}-${m[2].padStart(2, "0")}T${m[5]}`
}
