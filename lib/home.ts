// Home (specifiche CRM Sales, sezione 9; Home.dc.html). Regole pure, testate in lib/home.test.ts.
// Orari sempre in ora italiana «di parete» ("YYYY-MM-DDTHH:mm").

/** Giorni prima della fine della prova in cui compare in «Prove in scadenza» (proposta del 9/12/2026). */
export const TRIAL_SOON_DAYS = 7

const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"]
const MESI = [
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
]

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const minutesOf = (wall: string) => Number(wall.slice(11, 13)) * 60 + Number(wall.slice(14, 16))
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

/** «Buongiorno, Gabriele» fino alle 13, poi «Buon pomeriggio» fino alle 18, poi «Buonasera». */
export function greeting(nowWall: string, name: string) {
  const h = Number(nowWall.slice(11, 13))
  const first = name.trim().split(" ")[0]
  return `${h < 13 ? "Buongiorno" : h < 18 ? "Buon pomeriggio" : "Buonasera"}${first ? `, ${first}` : ""}`
}

/** «Mercoledì 9 dicembre · 2 demo in calendario e 5 cose da fare». */
export function homeSubtitle(nowWall: string, demos: number, todo: number) {
  const day = nowWall.slice(0, 10)
  const name = GIORNI[weekday(day)]
  const date = `${name[0].toUpperCase()}${name.slice(1)} ${Number(day.slice(8, 10))} ${MESI[Number(day.slice(5, 7)) - 1]}`
  return `${date} · ${demos} demo in calendario e ${plural(todo, "cosa da fare", "cose da fare")}`
}

export type QueueCounts = { richiami: number; noShow: number; daRichiamare: number; nonRisponde: number; daChiamare: number }

/** Testo della card «Prendi appuntamenti», nell'ordine della coda di Focus (specifiche, sezione 10). */
export function queueText(c: QueueCounts) {
  const total = c.richiami + c.noShow + c.daRichiamare + c.nonRisponde + c.daChiamare
  if (!total) return "In Focus non c’è nessuna autoscuola da chiamare. Ti avvisa 15 minuti prima di ogni call."
  const parts = [
    c.richiami + c.daRichiamare ? plural(c.richiami + c.daRichiamare, "da richiamare", "da richiamare") : "",
    c.noShow ? plural(c.noShow, "no show", "no show") : "",
    c.nonRisponde ? plural(c.nonRisponde, "che non risponde", "che non rispondono") : "",
    c.daChiamare ? plural(c.daChiamare, "nuovo contatto", "nuovi contatti") : "",
  ].filter(Boolean)
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}` : parts[0]
  return `In Focus ${total === 1 ? "c’è 1 autoscuola" : `ci sono ${total.toLocaleString("it-IT")} autoscuole`} da chiamare: ${list}. Ti avvisa 15 minuti prima di ogni call.`
}

export type AgendaKind = "demo" | "call" | "other"
export const AGENDA_COLORS: Record<AgendaKind, string> = { demo: "#1f9d55", call: "#3B82F6", other: "#8a8a8a" }

export type AgendaEvent = { id: string; title: string; start: string; end: string; kind: AgendaKind; meet: boolean }
export type AgendaRow =
  | { type: "now"; time: string }
  | { type: "event"; event: AgendaEvent; sub: string; state: "past" | "live" | "next"; tag: string }

/** Agenda di oggi con la linea dell'ora attuale prima del primo evento che deve ancora iniziare. */
export function agendaRows(events: AgendaEvent[], nowWall: string): AgendaRow[] {
  const now = minutesOf(nowWall)
  const rows: AgendaRow[] = []
  let placed = false
  for (const event of [...events].sort((a, b) => a.start.localeCompare(b.start))) {
    const start = minutesOf(event.start)
    const end = event.end.slice(0, 10) > event.start.slice(0, 10) ? 24 * 60 : minutesOf(event.end)
    if (!placed && now < start) {
      rows.push({ type: "now", time: nowWall.slice(11, 16) })
      placed = true
    }
    const state = now >= end ? "past" : now >= start ? "live" : "next"
    const length = end - start
    const sub = `${length} minuti${event.meet ? ", Google Meet" : ""}`
    const tag = state === "live" ? "In corso" : start - now <= 60 && state === "next" ? `Tra ${start - now} min` : ""
    rows.push({ type: "event", event, sub, state, tag })
  }
  if (!placed) rows.push({ type: "now", time: nowWall.slice(11, 16) })
  return rows
}

/** Fine della prova come giorno: «Entro venerdì», «Entro il 18 dic», «Scaduta». */
export function trialDeadline(left: number, todayWall: string) {
  if (left <= 0) return "Scaduta"
  if (left === 1) return "Domani"
  const end = new Date(Date.parse(`${todayWall.slice(0, 10)}T00:00:00Z`) + left * 86400000)
  if (left < 7) return `Entro ${GIORNI[end.getUTCDay()]}`
  return `Entro il ${end.getUTCDate()} ${MESI[end.getUTCMonth()].slice(0, 3)}`
}

export function trialWhy(left: number) {
  if (left <= 0) return "Prova scaduta: Contratto inviato o Non chiuso"
  return `La prova finisce tra ${plural(left, "giorno", "giorni")}: proponi il contratto`
}

/** «Da 3 giorni» dall'ingresso in Post demo. */
export function sinceText(fromWall: string | null, nowWall: string) {
  if (!fromWall) return ""
  const days = Math.round((Date.parse(`${nowWall.slice(0, 10)}T00:00:00Z`) - Date.parse(`${fromWall.slice(0, 10)}T00:00:00Z`)) / 86400000)
  return days <= 0 ? "Da oggi" : days === 1 ? "Da ieri" : `Da ${days} giorni`
}
