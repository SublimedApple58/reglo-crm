// Esito delle demo e degli incontri (Gabriele, 1/1/2027): a demo finita il venditore dice com'è andata e quanto è
// durata davvero. Serve al report settimanale: contano solo quelle fatte, con la durata vera.

export const DEMO_OUTCOMES = [
  { id: "fatta", label: "Fatta" },
  { id: "no_show", label: "Non si è presentato" },
  { id: "spostata", label: "Spostata" },
] as const
export type DemoOutcome = (typeof DEMO_OUTCOMES)[number]["id"]

export const DEFAULT_MINUTES = 45
export const MIN_MINUTES = 5
export const MAX_MINUTES = 240
/** Per quanti giorni si chiede l'esito. */
export const ASK_DAYS = 14

export function isDemoOutcome(value: unknown): value is DemoOutcome {
  return DEMO_OUTCOMES.some((o) => o.id === value)
}

export function validMinutes(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_MINUTES && value <= MAX_MINUTES
}

/** Gli incontri di cui si chiede l'esito: non i vecchi «Follow-up con …», che erano richiami. */
export const isDemo = (title: string) => /^demo\b/i.test(title)
