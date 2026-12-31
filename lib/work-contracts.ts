// Orari da contratto (Gabriele, 31/12/2026). In «Quando lavoro» queste ore ci sono
// sempre e non si possono togliere; tutto quello che si segna in più è straordinario.
// Solo server: alle pagine arriva il contratto di chi serve, mai tutto l'elenco.

export type Contract = {
  /** Primo lunedì in cui vale. */
  from: string
  slots: number[]
}

/** Per id utente. Vuoto: finché non c'è nessun orario la pagina funziona come prima. */
const CONTRACTS: Record<string, Contract> = {}

export const contractOf = (userId: string): Contract | null => CONTRACTS[userId] ?? null
