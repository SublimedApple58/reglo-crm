import { storedFromWall, wallFromInstant } from "@/lib/rome-time"

// Regole delle disponibilità, condivise da Disponibilità, Disponibilità team e server.
// Le settimane sono il loro lunedì ("YYYY-MM-DD", ora italiana); una fascia è giorno * SLOTS + posizione.

export const DAYS = 5
/** Fasce da 30 minuti dalle 8:00 alle 20:00. */
export const SLOTS = 24
export const FIRST_HOUR = 8
export const DAY_NAMES = ["LUN", "MAR", "MER", "GIO", "VEN"]
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]

/**
 * Colori delle disponibilità (Gabriele, 10/12/2026): i tre sales hanno i colori dei tre Timly. Valgono solo nelle
 * pagine Disponibilità e Disponibilità team; altrove (mappa, calendario, territori) resta `users.color`.
 * Chi non è in elenco tiene il suo colore.
 */
export const TIMLY_COLORS = { verde: "#8fae22", blu: "#2473e7", rosso: "#e8262f" } as const
const AVAILABILITY_COLORS: Record<string, string> = {
  u_1787826710331: TIMLY_COLORS.verde, // Daniel Di Marcantonio
  u_1776688223653: TIMLY_COLORS.blu, // Gabriele Torta
  u_1783437523388: TIMLY_COLORS.rosso, // Aurora Montefiore
}
export function availabilityColor(userId: string, own: string | null | undefined): string {
  return AVAILABILITY_COLORS[userId] ?? own ?? "#111111"
}

export type Rule = { from: string; slots: number[] }

export type Availability = {
  /** Ripetizioni in ordine di inizio: vale l'ultima già cominciata. */
  rules: Rule[]
  /** Eccezioni per singola settimana. */
  weeks: Record<string, number[]>
}

export type Scope = "week" | "every"

/** Le due disponibilità (Gabriele, 30/12/2026): quando si lavora e quando i clienti possono prenotare. */
export type Kind = "work" | "booking"
export const KINDS: Kind[] = ["work", "booking"]

const normalize = (slots: Iterable<number>) => [...new Set(slots)].sort((a, b) => a - b)
const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i])
const has = (a: Availability, week: string) => Object.hasOwn(a.weeks, week)

// ── Date ─────────────────────────────────────────────────────────────
export function addDays(day: string, days: number): string {
  return new Date(storedFromWall(`${day}T00:00`).getTime() + days * 86_400_000).toISOString().slice(0, 10)
}

export function mondayOf(day: string): string {
  return addDays(day, -((storedFromWall(`${day}T00:00`).getUTCDay() + 6) % 7))
}

/** Lunedì di questa settimana in Italia. */
export function currentWeek(now = new Date()): string {
  return mondayOf(wallFromInstant(now).slice(0, 10))
}

export function dayLabel(day: string): string {
  return `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`
}

export function weekLabel(week: string): string {
  return `Settimana dal ${dayLabel(week)} al ${dayLabel(addDays(week, DAYS - 1))}`
}

export function slotTime(position: number): string {
  const minutes = FIRST_HOUR * 60 + position * 30
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`
}

export function hoursLabel(count: number): string {
  return `${String(count / 2).replace(".", ",")} ${count === 2 ? "ora" : "ore"}`
}

// ── Lettura ──────────────────────────────────────────────────────────
export function activeRule(a: Availability, week: string): Rule | null {
  let found: Rule | null = null
  for (const rule of a.rules) if (rule.from <= week && (!found || rule.from > found.from)) found = rule
  return found
}

export function slotsFor(a: Availability, week: string): number[] {
  return has(a, week) ? a.weeks[week] : (activeRule(a, week)?.slots ?? [])
}

export function scopeOf(a: Availability, week: string): Scope {
  return !has(a, week) && activeRule(a, week) ? "every" : "week"
}

export function scopeHint(a: Availability, week: string): string {
  const rule = activeRule(a, week)
  if (!rule) return "Vale solo per questa settimana"
  if (has(a, week)) return "Modificata solo per questa settimana"
  return rule.from === week ? "Si ripete ogni settimana" : `Si ripete ogni settimana dal ${dayLabel(rule.from)}`
}

export function countDay(slots: number[], day: number): number {
  return slots.filter((s) => Math.floor(s / SLOTS) === day).length
}

/** Intervalli continui di un giorno, come [inizio, fine) in fasce. */
export function rangesOf(slots: number[], day: number): [number, number][] {
  const set = new Set(slots)
  const out: [number, number][] = []
  let start: number | null = null
  for (let t = 0; t <= SLOTS; t++) {
    const on = t < SLOTS && set.has(day * SLOTS + t)
    if (on && start === null) start = t
    if (!on && start !== null) {
      out.push([start, t])
      start = null
    }
  }
  return out
}

// ── Minimo settimanale e straordinario («Quando lavoro») ─────────────
/** Ore minime a settimana, uguali per tutti (Gabriele, 31/12/2026): nessuno ha orari fissi. */
export const MIN_WEEK_HOURS = 24
const MIN_WEEK_SLOTS = MIN_WEEK_HOURS * 2

/**
 * Orari consigliati per arrivare al minimo (screenshot di Gabriele, 31/12/2026): lun, mer, gio e ven,
 * 9:00–12:30 e 15:30–18:00. Sono solo un suggerimento grigio: non si salvano.
 */
export const SUGGESTED_SLOTS: number[] = [0, 2, 3, 4].flatMap((day) =>
  [2, 3, 4, 5, 6, 7, 8, 15, 16, 17, 18, 19].map((position) => day * SLOTS + position)
)

/** Le prime 24 ore della settimana, in ordine di giorno e orario, e quelle dopo: straordinario. */
export function splitOvertime(slots: number[]): { base: number[]; extra: number[] } {
  const sorted = normalize(slots)
  return { base: sorted.slice(0, MIN_WEEK_SLOTS), extra: sorted.slice(MIN_WEEK_SLOTS) }
}

/** Fasce che mancano al minimo. */
export const missingSlots = (slots: number[]) => Math.max(0, MIN_WEEK_SLOTS - slots.length)

/**
 * Prima settimana cambiata che resta sotto al minimo, con le fasce che mancano; null se si può salvare.
 * Conta anche la ripetizione coperta da un'eccezione, perché vale nelle settimane dopo. Quello che era già
 * salvato e non è cambiato non blocca.
 */
export function shortWeek(next: Availability, saved: Availability, current: string): { week: string; missing: number } | null {
  const weeks = [next, saved].flatMap((a) => [...a.rules.map((r) => r.from), ...Object.keys(a.weeks)])
  for (const week of [...new Set([current, ...weeks])].filter((w) => w >= current).sort()) {
    const pairs = [
      [slotsFor(next, week), slotsFor(saved, week)],
      [activeRule(next, week)?.slots ?? [], activeRule(saved, week)?.slots ?? []],
    ]
    for (const [now, before] of pairs) {
      const missing = missingSlots(now)
      if (missing > 0 && !same(normalize(now), normalize(before))) return { week, missing }
    }
  }
  return null
}

// ── Modifica ─────────────────────────────────────────────────────────
/** Da quella settimana in poi: le ripetizioni precedenti restano, così il passato non cambia. */
function repeatFrom(a: Availability, week: string, slots: number[]): Availability {
  const rules = a.rules.filter((r) => r.from < week)
  const before = activeRule({ rules, weeks: {} }, week)
  // Uguale a quella che già vale: non serve farne cominciare un'altra
  if (!before || !same(before.slots, slots)) rules.push({ from: week, slots })
  return { ...a, rules }
}

/**
 * Disegnare o cancellare cambia **solo la settimana che si guarda** (Gabriele, 10/12/2026: un errore non
 * deve rovinare tutte le settimane dopo). Per farla valere da lì in poi si sceglie «Ogni settimana»
 * (`withScope`), che porta questi orari nella ripetizione.
 */
export function withSlots(a: Availability, week: string, slots: Iterable<number>): Availability {
  return { ...a, weeks: { ...a.weeks, [week]: normalize(slots) } }
}

export function withScope(a: Availability, week: string, scope: Scope): Availability {
  if (scope === scopeOf(a, week)) return a
  const slots = slotsFor(a, week)
  if (scope === "week") return { ...a, weeks: { ...a.weeks, [week]: slots } }
  const weeks = { ...a.weeks }
  delete weeks[week]
  return repeatFrom({ ...a, weeks }, week, slots)
}

/**
 * Stato di partenza della pagina: se nessuna ripetizione copre ancora questa settimana se ne
 * aggiunge una vuota, così il selettore parte su «Ogni settimana». `toSave` la scarta se resta vuota.
 */
export function withStart(a: Availability, current: string): Availability {
  if (activeRule(a, current)) return a
  return { ...a, rules: [{ from: current, slots: [] }, ...a.rules] }
}

/** Solo ciò che si può salvare: da questa settimana in poi, senza la ripetizione vuota iniziale. */
export function toSave(a: Availability, current: string): Availability {
  const rules = [...a.rules].sort((x, y) => (x.from < y.from ? -1 : 1))
  while (rules[0]?.slots.length === 0) rules.shift()
  return {
    rules: rules.filter((r) => r.from >= current),
    weeks: Object.fromEntries(Object.entries(a.weeks).filter(([week]) => week >= current)),
  }
}

export function isSame(a: Availability, b: Availability, current: string): boolean {
  const key = (x: Availability) => {
    const s = toSave(x, current)
    return JSON.stringify([
      s.rules.map((r) => [r.from, normalize(r.slots)]),
      Object.keys(s.weeks)
        .sort()
        .map((w) => [w, normalize(s.weeks[w])]),
    ])
  }
  return key(a) === key(b)
}

// ── Controlli del server ─────────────────────────────────────────────
const MAX_ENTRIES = 300

function validWeek(week: unknown, current: string): week is string {
  return (
    typeof week === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(week) &&
    !Number.isNaN(Date.parse(`${week}T00:00:00Z`)) &&
    mondayOf(week) === week &&
    week >= current &&
    week <= addDays(current, 7 * 520)
  )
}

function validSlots(slots: unknown): slots is number[] {
  return (
    Array.isArray(slots) &&
    slots.length <= DAYS * SLOTS &&
    slots.every((s) => Number.isInteger(s) && s >= 0 && s < DAYS * SLOTS)
  )
}

/** Restituisce i dati puliti, o null se qualcosa non va. Mai settimane passate. */
export function parseAvailability(input: unknown, current: string): Availability | null {
  if (!input || typeof input !== "object") return null
  const { rules, weeks } = input as Partial<Availability>
  if (!Array.isArray(rules) || !weeks || typeof weeks !== "object") return null
  const entries = Object.entries(weeks)
  if (rules.length > MAX_ENTRIES || entries.length > MAX_ENTRIES) return null
  if (!rules.every((r) => r && validWeek(r.from, current) && validSlots(r.slots))) return null
  if (!entries.every(([week, slots]) => validWeek(week, current) && validSlots(slots))) return null
  if (new Set(rules.map((r) => r.from)).size !== rules.length) return null
  return {
    rules: rules.map((r) => ({ from: r.from, slots: normalize(r.slots) })),
    weeks: Object.fromEntries(entries.map(([week, slots]) => [week, normalize(slots)])),
  }
}
