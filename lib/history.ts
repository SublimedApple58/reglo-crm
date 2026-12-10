// Storico della Pipeline (Gabriele, 10/12/2026): regole pure, senza database.
// Le righe vengono dallo storico delle schede (activities) e dai cambi di regione (region_assignment_log).

/** Da dove è stato fatto uno spostamento: activities.source (drizzle/0024). */
export const SOURCES = {
  pipeline: "dalla Pipeline",
  scheda: "dalla scheda",
  focus: "da Focus",
  prenotazione: "da prenotazione online",
  appuntamento: "fissando l'appuntamento",
  automatico: "in automatico",
  territorio: "da Assegnazioni",
} as const
export type Source = keyof typeof SOURCES

export function isSource(value: unknown): value is Source {
  return typeof value === "string" && value in SOURCES
}

/** Le righe di prima non hanno la fonte: si ricava dal testo quando il CRM l'ha scritto lui. */
export function sourceOf(row: { source: string | null; title: string; body: string | null }): Source | null {
  if (isSource(row.source)) return row.source
  const body = row.body ?? ""
  if (row.title.startsWith("Passaggio automatico")) return "automatico"
  if (/prenotata online|Richiesta online/.test(body)) return "prenotazione"
  return null
}

/** Righe dello storico che sono spostamenti (stato, assegnazione, richiamo), non note scritte a mano. */
export const MOVE_TITLES = ["Stato cambiato", "Passaggio automatico a Da richiamare", "Assegnazione cambiata", "Richiamo programmato", "Richiamo tolto"]

export type HistoryKind = "stato" | "assegnazione" | "richiamo" | "regione"

export function kindOf(title: string): HistoryKind {
  if (title === "Assegnazione cambiata") return "assegnazione"
  if (title.startsWith("Richiamo")) return "richiamo"
  return "stato"
}

/** Prima riga del testo («Da chiamare → Appuntamento»), il resto è il dettaglio. */
export function splitBody(body: string | null) {
  const lines = (body ?? "").split("\n").map((l) => l.trim()).filter(Boolean)
  return { head: lines[0] ?? "", rest: lines.slice(1) }
}
