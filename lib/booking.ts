import { addDays, type Availability, currentWeek, DAYS, FIRST_HOUR, SLOTS, slotsFor } from "@/lib/availability"
import { instantFromWall } from "@/lib/rome-time"

// Prenotazione online (Gabriele, 9/12/2026): ogni venditore ha il suo link (/prenota/<nome>) e c'è la
// pagina del team (/prenota) dove il prospect sceglie con chi parlare. Gli orari prenotabili sono le
// Disponibilità del venditore meno gli impegni del suo Google Calendar. Una prenotazione è una Demo:
// evento su Google con Meet e invito al prospect, autoscuola in Appuntamento, follow up 24 ore prima.
// Regole pure, usate dal server e dai test (lib/booking.test.ts).

/** Durata predefinita della demo prenotata online (come il tipo Demo di EVENT_PRESETS). */
export const BOOKING_MINUTES = 45
/** Durate che il prospect può scegliere. */
export const DURATIONS = [30, 45, 60] as const
export type Duration = (typeof DURATIONS)[number]
export const isDuration = (v: unknown): v is Duration => DURATIONS.includes(v as Duration)
/** Chi riceve le demo dalla pagina del team (/prenota): orari uniti, decide il server chi va. */
export const TEAM_SLUGS = ["aurora", "gabriele-torta"]
/** Slug della pagina del team. */
export const TEAM = "team"
/**
 * Chi ha come link personale la pagina del team (Gabriele, 10/12/2026): il suo link fa prenotare solo
 * su Aurora e Gabriele Torta (TEAM_SLUGS). È quello che va sul sito.
 */
export const TEAM_LINK_OWNERS = ["u_gabriele", "u_tiziano"]
/**
 * Ospite fisso delle demo di un venditore (Gabriele, 10/12/2026): Daniel fa il setter, alle sue demo
 * è sempre invitato Gabriele Torta. Venditore → chi invitare (id utente).
 */
export const FIXED_GUESTS: Record<string, string> = { u_1787826710331: "u_1776688223653" }
/** Preavviso minimo: niente demo che iniziano tra meno di 24 ore (Gabriele, 12/12/2026; prima 3 ore). */
export const MIN_NOTICE_MINUTES = 24 * 60
/** Stacco libero prima e dopo ogni impegno in calendario (Gabriele, 12/12/2026). */
export const BUFFER_MINUTES = 15
/**
 * Fin quando si può prenotare (Gabriele, 10/12/2026: tutto il 2027). Gli orari seguono sempre la
 * Disponibilità e Google Calendar di oggi: quello che i sales cambiano nel CRM vale subito anche qui.
 */
export const BOOKING_UNTIL = "2027-12-31"
/** Inizio del testo dell'attività creata da una prenotazione: lo usa il promemoria del giorno prima. */
export const BOOKING_MARK = "Prenotata online"

const SLOT_MINUTES = 30

export type Busy = { start: number; end: number }
export type DaySlots = { day: string; times: string[] }

// ── Link ─────────────────────────────────────────────────────────────
function slugPart(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

/** «aurora», oppure «gabriele-torta» se un altro utente ha lo stesso nome. */
export function bookingSlug(person: { id: string; name: string }, all: { id: string; name: string }[]) {
  const first = slugPart(person.name.split(" ")[0] ?? "")
  const twin = all.some((p) => p.id !== person.id && slugPart(p.name.split(" ")[0] ?? "") === first)
  return (twin ? slugPart(person.name) : first) || person.id
}

// ── Orari ────────────────────────────────────────────────────────────
/** Ora italiana della fascia, «09:30». */
export function slotClock(position: number) {
  const minutes = FIRST_HOUR * 60 + position * SLOT_MINUTES
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
}

/** Settimane prenotabili: quella in corso e le successive. */
export function bookingWeeks(now = new Date()) {
  const out: string[] = []
  for (let week = currentWeek(now); week <= BOOKING_UNTIL; week = addDays(week, 7)) out.push(week)
  return out
}

// ── Feste ────────────────────────────────────────────────────────────
/** Feste nazionali a data fissa (MM-DD). */
const FIXED_HOLIDAYS = ["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-24", "12-25", "12-26", "12-31"]

/** Domenica di Pasqua (calendario gregoriano, algoritmo di Meeus), «YYYY-MM-DD». */
function easter(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

/**
 * Festa italiana: niente prenotazioni, nemmeno con «Qualsiasi orario» (Gabriele, 11/12/2026). Nazionali
 * più Pasqua, Pasquetta, Vigilia e 31 dicembre; le feste dei patroni no (cambiano da città a città).
 */
export function isHoliday(day: string) {
  if (FIXED_HOLIDAYS.includes(day.slice(5))) return true
  const e = easter(Number(day.slice(0, 4)))
  return day === e || day === addDays(e, 1)
}

/**
 * Giorni con orari liberi: servono fasce di disponibilità consecutive per tutta la demo, nessun
 * impegno sul calendario in quella mezz'ora né nei 15 minuti prima e dopo (BUFFER_MINUTES) e almeno
 * il preavviso minimo.
 */
export function freeSlots(availability: Availability, busy: Busy[], now = new Date(), minutes: number = BOOKING_MINUTES): DaySlots[] {
  const NEEDED = Math.ceil(minutes / SLOT_MINUTES)
  const earliest = now.getTime() + MIN_NOTICE_MINUTES * 60_000
  const out: DaySlots[] = []
  for (const week of bookingWeeks(now)) {
    const set = new Set(slotsFor(availability, week))
    for (let day = 0; day < DAYS; day++) {
      const date = addDays(week, day)
      if (isHoliday(date)) continue
      const times: string[] = []
      for (let p = 0; p + NEEDED <= SLOTS; p++) {
        let ok = true
        for (let k = 0; k < NEEDED; k++) if (!set.has(day * SLOTS + p + k)) ok = false
        if (!ok) continue
        const start = instantFromWall(`${date}T${slotClock(p)}`).getTime()
        const end = start + minutes * 60_000
        if (start < earliest) continue
        const gap = BUFFER_MINUTES * 60_000
        if (busy.some((b) => b.start < end + gap && b.end > start - gap)) continue
        times.push(slotClock(p))
      }
      if (times.length > 0) out.push({ day: date, times })
    }
  }
  return out
}

/**
 * «Qualsiasi orario»: tutte le mezz'ore da lunedì a venerdì, 8:00–20:00, con il preavviso minimo.
 * Fuori dagli orari liberi la prenotazione arriva come richiesta da confermare.
 */
export function anySlots(now = new Date(), minutes: number = BOOKING_MINUTES): DaySlots[] {
  const earliest = now.getTime() + MIN_NOTICE_MINUTES * 60_000
  const last = SLOTS - Math.ceil(minutes / SLOT_MINUTES)
  const out: DaySlots[] = []
  for (const week of bookingWeeks(now)) {
    for (let day = 0; day < DAYS; day++) {
      const date = addDays(week, day)
      if (isHoliday(date)) continue
      const times: string[] = []
      for (let p = 0; p <= last; p++) {
        if (instantFromWall(`${date}T${slotClock(p)}`).getTime() >= earliest) times.push(slotClock(p))
      }
      if (times.length > 0) out.push({ day: date, times })
    }
  }
  return out
}

/** Orari di più persone insieme: un orario è libero se lo è per almeno una. */
export function mergeSlots(lists: DaySlots[][]): DaySlots[] {
  const byDay = new Map<string, Set<string>>()
  for (const list of lists) for (const d of list) {
    const set = byDay.get(d.day) ?? new Set<string>()
    d.times.forEach((t) => set.add(t))
    byDay.set(d.day, set)
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, set]) => ({ day, times: [...set].sort() }))
}

export function isFree(slots: DaySlots[], wall: string) {
  return slots.some((d) => d.day === wall.slice(0, 10) && d.times.includes(wall.slice(11, 16)))
}

const WEEKDAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"]
const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]

/** «giovedì 17 dicembre alle 15:30». */
export function bookingLabel(wall: string) {
  const date = new Date(`${wall.slice(0, 10)}T00:00:00.000Z`)
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} alle ${wall.slice(11, 16)}`
}

// ── Modulo ───────────────────────────────────────────────────────────
export type BookingInput = {
  slug: string
  start: string
  /** Durata scelta: 30, 45 o 60 minuti. */
  minutes?: number
  /** Orario fuori disponibilità: arriva come richiesta. */
  request?: boolean
  name: string
  autoscuola: string
  /** Facoltativa (Gabriele, 10/12/2026): se c'è deve essere una sigla valida. */
  province?: string
  /** Non più chiesta dal modulo: resta vuota. */
  town?: string
  /** Numero come scritto; fuori dall'Italia con il prefisso davanti («+41 79 …»). */
  phone: string
  email: string
  notes?: string
  /** Email di altri ospiti da invitare, separate da virgole o spazi (al massimo 5). */
  guests?: string
  /** Campo trappola per i bot: deve restare vuoto. */
  website?: string
}

export type BookingData = Omit<BookingInput, "website" | "notes" | "minutes" | "request" | "guests" | "province" | "town"> & {
  province: string
  town: string
  notes: string
  minutes: Duration
  request: boolean
  guests: string[]
}

export const MAX_GUESTS = 5

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Solo le cifre, senza prefisso italiano: per confrontare i numeri. */
export function phoneDigits(value: string) {
  const digits = value.replace(/\D/g, "")
  return digits.startsWith("39") && digits.length > 10 ? digits.slice(2) : digits
}

/** Dati puliti, oppure il messaggio da mostrare. */
export function parseBooking(input: BookingInput, provinces: Record<string, string>): BookingData | string {
  const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "")
  const data: BookingData = {
    slug: clean(input.slug, 80),
    start: clean(input.start, 16),
    name: clean(input.name, 80),
    autoscuola: clean(input.autoscuola, 120),
    province: clean(input.province, 2).toUpperCase(),
    town: clean(input.town, 80),
    phone: clean(input.phone, 30),
    email: clean(input.email, 120).toLowerCase(),
    notes: typeof input.notes === "string" ? input.notes.trim().slice(0, 600) : "",
    minutes: isDuration(input.minutes) ? input.minutes : BOOKING_MINUTES,
    request: input.request === true,
    guests: [],
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(data.start)) return "Scegliete giorno e ora."
  if (data.name.length < 2) return "Scrivete nome e cognome."
  if (data.autoscuola.length < 2) return "Scrivete il nome dell’autoscuola."
  if (data.province && !provinces[data.province]) return "Scegliete la provincia."
  const digits = phoneDigits(data.phone)
  if (digits.length < 6 || digits.length > 13) return "Controllate il numero di telefono."
  if (!EMAIL_RE.test(data.email)) return "Controllate l’email."
  const guests = (typeof input.guests === "string" ? input.guests : "").split(/[\s,;]+/).map((g) => g.trim().toLowerCase()).filter(Boolean)
  if (guests.some((g) => !EMAIL_RE.test(g) || g.length > 120)) return "Controllate le email degli ospiti."
  data.guests = [...new Set(guests)].filter((g) => g !== data.email)
  if (data.guests.length > MAX_GUESTS) return `Al massimo ${MAX_GUESTS} ospiti.`
  return data
}
