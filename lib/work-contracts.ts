import { DAYS, FIRST_HOUR, SLOTS } from "@/lib/availability"

// Orari da contratto (Gabriele, 31/12/2026). In «Quando lavoro» queste ore ci sono
// sempre e non si possono togliere; tutto quello che si segna in più è straordinario.
// Solo server: alle pagine arriva il contratto di chi serve, mai tutto l'elenco.

export type Contract = {
  /** Primo lunedì in cui vale. */
  from: string
  slots: number[]
}

/** Fasce da mezz'ora di un giorno (0 = lunedì) da orari come [9, 13]. */
function hours(day: number, ...ranges: [number, number][]): number[] {
  return ranges.flatMap(([a, b]) => Array.from({ length: (b - a) * 2 }, (_, i) => day * SLOTS + (a - FIRST_HOUR) * 2 + i))
}

/** Per id utente. Chi non c'è non ha ore fisse: la pagina funziona come prima. */
const CONTRACTS: Record<string, Contract> = {
  u_1776688223653: {
    from: "2026-11-02",
    slots: Array.from({ length: DAYS }, (_, day) => (day < 4 ? hours(day, [9, 13], [14, 15]) : hours(day, [9, 13]))).flat(),
  },
}

export const contractOf = (userId: string): Contract | null => CONTRACTS[userId] ?? null
