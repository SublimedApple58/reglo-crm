import { addDays, type Availability, currentWeek, DAYS, FIRST_HOUR, SLOTS, slotsFor } from "@/lib/availability"
import { instantFromWall } from "@/lib/rome-time"

// Prenotazione online (Gabriele, 9/12/2026): ogni venditore ha il suo link (/prenota/<nome>) e c'è la
// pagina del team (/prenota) dove il prospect sceglie con chi parlare. Gli orari prenotabili sono le
// Disponibilità del venditore meno gli impegni del suo Google Calendar. Una prenotazione è una Demo:
// evento su Google con Meet e invito al prospect, autoscuola in Appuntamento, follow up 24 ore prima.
// Regole pure, usate dal server e dai test (lib/booking.test.ts).

/** Durata della demo prenotata online (come il tipo Demo di EVENT_PRESETS). */
export const BOOKING_MINUTES = 45
/** Preavviso minimo: niente demo che iniziano tra meno di 3 ore. */
export const MIN_NOTICE_MINUTES = 180
/** Quante settimane si possono prenotare, compresa quella in corso. */
export const BOOKING_WEEKS = 3
/** Inizio del testo dell'attività creata da una prenotazione: lo usa il promemoria del giorno prima. */
export const BOOKING_MARK = "Prenotata online"

const SLOT_MINUTES = 30
const NEEDED = Math.ceil(BOOKING_MINUTES / SLOT_MINUTES)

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
  const first = currentWeek(now)
  return Array.from({ length: BOOKING_WEEKS }, (_, i) => addDays(first, i * 7))
}

/**
 * Giorni con orari liberi: servono fasce di disponibilità consecutive per tutta la demo, nessun
 * impegno sul calendario in quella mezz'ora e almeno il preavviso minimo.
 */
export function freeSlots(availability: Availability, busy: Busy[], now = new Date()): DaySlots[] {
  const earliest = now.getTime() + MIN_NOTICE_MINUTES * 60_000
  const out: DaySlots[] = []
  for (const week of bookingWeeks(now)) {
    const set = new Set(slotsFor(availability, week))
    for (let day = 0; day < DAYS; day++) {
      const date = addDays(week, day)
      const times: string[] = []
      for (let p = 0; p + NEEDED <= SLOTS; p++) {
        let ok = true
        for (let k = 0; k < NEEDED; k++) if (!set.has(day * SLOTS + p + k)) ok = false
        if (!ok) continue
        const start = instantFromWall(`${date}T${slotClock(p)}`).getTime()
        const end = start + BOOKING_MINUTES * 60_000
        if (start < earliest) continue
        if (busy.some((b) => b.start < end && b.end > start)) continue
        times.push(slotClock(p))
      }
      if (times.length > 0) out.push({ day: date, times })
    }
  }
  return out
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
  name: string
  autoscuola: string
  province: string
  town: string
  phone: string
  email: string
  notes?: string
  /** Campo trappola per i bot: deve restare vuoto. */
  website?: string
}

export type BookingData = Omit<BookingInput, "website" | "notes"> & { notes: string }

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
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(data.start)) return "Scegliete giorno e ora."
  if (data.name.length < 2) return "Scrivete nome e cognome."
  if (data.autoscuola.length < 2) return "Scrivete il nome dell’autoscuola."
  if (!provinces[data.province]) return "Scegliete la provincia."
  if (data.town.length < 2) return "Scrivete la città."
  const digits = phoneDigits(data.phone)
  if (digits.length < 6 || digits.length > 13) return "Controllate il numero di telefono."
  if (!EMAIL_RE.test(data.email)) return "Controllate l’email."
  return data
}
