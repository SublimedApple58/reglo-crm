// Campanella (Gabriele, 10/12/2026): regole pure, senza database. Tabella `notifications` (drizzle/0024).
// Oggi un solo tipo: la richiesta di demo fuori dagli orari liberi, fatta dalla pagina /prenota.

/** Quello che il prospect ha scritto nella richiesta: serve per fissare la demo senza richiederlo. */
export type RequestData = {
  /** Ora italiana "YYYY-MM-DDTHH:mm". */
  start: string
  minutes: number
  name: string
  email: string
  phone: string
  autoscuola: string
  town: string
  province: string
  guests: string[]
  notes: string
  /** Evento «Richiesta demo … (da confermare)» sul calendario del sales: si toglie quando la richiesta è gestita. */
  eventId: string | null
}

export type NotificationStatus = "aperta" | "confermata" | "spostata"

export function isRequestData(value: unknown): value is RequestData {
  const v = value as Partial<RequestData> | null
  return !!v && typeof v.start === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v.start) && typeof v.minutes === "number" && typeof v.email === "string"
}

const DAYS = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"]
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]

/** «gio 17 dic · 19:00» da un'ora italiana "YYYY-MM-DDTHH:mm". */
export function requestWhen(wall: string) {
  const [y, m, d] = wall.slice(0, 10).split("-").map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return `${DAYS[day]} ${d} ${MONTHS[m - 1]} · ${wall.slice(11, 16)}`
}

/** Stato in parole, per la riga della campanella. */
export function statusText(status: string) {
  if (status === "confermata") return "Confermata"
  if (status === "spostata") return "Fissata a un altro orario"
  return "Da confermare"
}
