// Prossimo richiamo (specifiche CRM Sales, sezione 5): stesse regole in scheda, Focus e Pipeline.
// L'orario è l'ora italiana «di parete» ("YYYY-MM-DDTHH:mm"), salvata in autoscuole.follow_up_at
// come se fosse UTC (vedi lib/rome-time.ts).

export const CALLBACK_CONTACTS = [
  { id: "titolare", label: "Titolare" },
  { id: "receptionist", label: "Receptionist" },
] as const

export type CallbackContact = (typeof CALLBACK_CONTACTS)[number]["id"]

export function isCallbackContact(value: unknown): value is CallbackContact {
  return CALLBACK_CONTACTS.some((c) => c.id === value)
}

/** Orario proposto: oggi e l'ora successiva, tra le 9 e le 19. */
export function defaultCallback(nowWall: string) {
  const hour = Math.min(19, Math.max(9, Number(nowWall.slice(11, 13)) + 1))
  return { day: nowWall.slice(0, 10), h: String(hour).padStart(2, "0"), m: "00" }
}

/** Ore e minuti scritti a mano: solo numeri, ore al massimo 23, minuti al massimo 59. */
export function clampTimePart(value: string, max: number) {
  const digits = value.replace(/\D/g, "").slice(0, 2)
  return digits === "" ? "" : String(Math.min(Number(digits), max))
}

export function callbackWall(day: string, h: string, m: string) {
  return `${day}T${String(Number(h) || 0).padStart(2, "0")}:${String(Number(m) || 0).padStart(2, "0")}`
}

const DAYS = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"]
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]

function dayDiff(a: string, b: string) {
  return Math.round((Date.parse(`${a}T00:00Z`) - Date.parse(`${b}T00:00Z`)) / 86400000)
}

/** «oggi alle 15:00», «domani alle 9:30», «lun 15 dic alle 10:00». */
export function callbackWhen(wall: string, nowWall: string) {
  const day = wall.slice(0, 10)
  const diff = dayDiff(day, nowWall.slice(0, 10))
  const d = new Date(`${day}T00:00Z`)
  const label =
    diff === 0 ? "oggi" : diff === 1 ? "domani" : diff === -1 ? "ieri" : `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
  return `${label} alle ${wall.slice(11, 16)}`
}

/** Minuti di ritardo (0 se il richiamo non è ancora scaduto). */
export function callbackLateMinutes(wall: string, nowWall: string) {
  const diff = (Date.parse(`${nowWall.slice(0, 16)}Z`) - Date.parse(`${wall.slice(0, 16)}Z`)) / 60000
  return diff > 0 ? Math.max(1, Math.round(diff)) : 0
}

/** «45 min», «2 h», «2 h 15 min», «3 giorni». */
export function lateText(minutes: number) {
  if (minutes >= 48 * 60) return `${Math.floor(minutes / 1440)} giorni`
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} h${rest >= 10 ? ` ${rest} min` : ""}`
}

/** Testo sulle card di Da richiamare: «Richiamare oggi alle 15:00» o «In ritardo di 2 h». */
export function callbackDueText(wall: string, nowWall: string) {
  const late = callbackLateMinutes(wall, nowWall)
  return late ? `In ritardo di ${lateText(late)}` : `Richiamare ${callbackWhen(wall, nowWall)}`
}

/** Ordine nella colonna: prima i richiami in ritardo, poi i titolari, poi le receptionist. */
export function callbackRank(item: { followUpWall: string | null; callbackContact: string | null }, nowWall: string) {
  const late = item.followUpWall && callbackLateMinutes(item.followUpWall, nowWall) > 0 ? 0 : 2
  return late + (item.callbackContact === "receptionist" ? 1 : 0)
}
