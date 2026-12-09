// Regole pure dei cambi di stato (specifiche CRM Sales, dicembre 2026): usate dal browser e dal server.

import { MONTHS_IT, NON_CHIUSO_REASONS, NON_VALIDO_REASONS, TRIAL_DAYS, TRIAL_DAYS_MAX } from "./constants"

/** Cosa chiede la finestra che si apre spostando un'autoscuola in uno stato. */
export type StagePrompt =
  | { kind: "reason"; title: string; text: string; options: readonly string[]; note: boolean }
  | { kind: "trial"; title: string; text: string }
  | { kind: "month"; title: string; text: string }

export const STAGE_PROMPTS: Partial<Record<string, StagePrompt>> = {
  non_chiuso: {
    kind: "reason",
    title: "Sposta in «Non chiuso»",
    text: "perché non ha chiuso? Il motivo resta visibile nella scheda.",
    options: NON_CHIUSO_REASONS,
    note: true,
  },
  non_valido: {
    kind: "reason",
    title: "Sposta in «Non valido»",
    text: "perché il contatto non è valido?",
    options: NON_VALIDO_REASONS,
    note: false,
  },
  in_prova: { kind: "trial", title: "Sposta in «In prova»", text: "la prova dura 31 giorni, puoi cambiarla se serve." },
  da_risentire: { kind: "month", title: "Sposta in «Da risentire più avanti»", text: "scegli quando ricontattarli." },
}

/** Motivo salvato: «Prezzo» oppure «Prezzo, dettagli scritti a mano». */
export function reasonText(option: string, note = "") {
  const extra = note.trim()
  return extra ? `${option}, ${extra}` : option
}

export function isValidReason(stageId: string, reason: string | undefined) {
  const prompt = STAGE_PROMPTS[stageId]
  if (prompt?.kind !== "reason" || !reason) return false
  return prompt.options.some((o) => reason === o || reason.startsWith(`${o}, `))
}

export function clampTrialDays(days: number) {
  return Math.min(TRIAL_DAYS_MAX, Math.max(1, Math.round(days) || TRIAL_DAYS))
}

/**
 * Primo giorno del mese di ricontatto ("YYYY-MM-01"), dato oggi ("YYYY-MM-DD", ora italiana).
 * Un mese già passato, o quello in corso, vale per l'anno dopo.
 */
export function recontactDay(month: number, today: string) {
  const [year, current] = today.split("-").map(Number)
  const y = month + 1 > current ? year : year + 1
  return `${y}-${String(month + 1).padStart(2, "0")}-01`
}

/** «settembre», o «settembre 2028» quando non è entro i prossimi dodici mesi. */
export function recontactLabel(stored: Date | string, today: string) {
  const day = new Date(stored).toISOString().slice(0, 10)
  const [y, m] = day.split("-").map(Number)
  const name = MONTHS_IT[m - 1]
  return recontactDay(m - 1, today) === day ? name : `${name} ${y}`
}

/** Giorni di prova rimasti: 0 o meno = prova scaduta. */
export function trialDaysLeft(start: Date | string | number, days: number | null, now = Date.now()) {
  const elapsed = Math.floor((now - new Date(start).getTime()) / 86400000)
  return (days ?? TRIAL_DAYS) - elapsed
}

/** Testo della scadenza della prova sulle card: «Prova finisce tra 3 giorni». */
export function trialText(left: number) {
  if (left <= 0) return "Prova scaduta: Contratto inviato o Non chiuso"
  return `Prova finisce tra ${left} ${left === 1 ? "giorno" : "giorni"}`
}
