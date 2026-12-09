// Follow up automatico (specifiche CRM Sales, sezione 3): per ogni Demo o Post demo il CRM mette in
// calendario, 24 ore prima, una chiamata di 15 minuti (decisione di Gabriele, 9/12/2026) per confermare l'appuntamento.
// Se l'appuntamento nasce a meno di 24 ore dall'inizio, il follow up non si crea.

export const FOLLOW_UP_KINDS = ["demo", "post_demo"] as const;
export const FOLLOW_UP_MINUTES = 15;
const DAY = 24 * 60 * 60 * 1000;

export function needsFollowUp(kind: string | undefined | null) {
  return (FOLLOW_UP_KINDS as readonly string[]).includes(kind ?? "");
}

/** Inizio e fine del follow up, oppure null se a quell'ora siamo già passati. */
export function followUpSlot(start: Date, now = Date.now()) {
  const at = start.getTime() - DAY;
  if (at < now) return null;
  return {
    start: new Date(at),
    end: new Date(at + FOLLOW_UP_MINUTES * 60 * 1000),
  };
}

/** «Demo con Autoscuola Rossi» → «Follow up: conferma demo con Autoscuola Rossi». */
export function followUpTitle(eventTitle: string) {
  const t = eventTitle.trim();
  return `Follow up: conferma ${t.charAt(0).toLowerCase()}${t.slice(1)}`;
}

export const FOLLOW_UP_DESCRIPTION =
  "Creato in automatico 24 ore prima dell’appuntamento: chiama per confermarlo.";
