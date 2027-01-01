// Trattative in Metriche e KPI (Gabriele, 1/1/2027): conversione, chiusura, vinte e perse, durata del ciclo.
// Regole pure, testate in lib/deals.test.ts. Una trattativa = un'autoscuola, o un gruppo di sedi unite.

/** Date in millisecondi; null = mai successo. */
export type Deal = {
  stage: string
  firstCall: number | null
  /** Ultima demo già passata, senza contare annullate, saltate e spostate. */
  demo: number | null
  /** Primo passaggio a Cliente e ultimo passaggio a Non chiuso o Non interessato. */
  won: number | null
  lost: number | null
}

const DAY = 86_400_000
const WON = ["cliente", "ex_cliente"]

export const isWon = (d: Deal) => WON.includes(d.stage) && d.won !== null
/** Persa: Non chiuso, oppure Non interessato dopo una demo. Un «no» al telefono non era ancora una trattativa. */
export const isLost = (d: Deal) => d.lost !== null && (d.stage === "non_chiuso" || (d.stage === "non_interessato" && d.demo !== null))

export function dealMetrics(deals: Deal[], from: number, to: number) {
  const within = (at: number | null) => at !== null && at >= from && at < to
  const called = deals.filter((d) => within(d.firstCall))
  const shown = deals.filter((d) => within(d.demo) && d.stage !== "no_show")
  const won = deals.filter((d) => isWon(d) && within(d.won))
  const cycles = won
    .filter((d) => d.firstCall !== null && d.firstCall <= d.won!)
    .map((d) => (d.won! - d.firstCall!) / DAY)
    .sort((a, b) => a - b)
  const middle = cycles.length / 2
  return {
    /** Diventate clienti, tra quelle chiamate per la prima volta nel periodo. */
    conversion: { done: called.filter(isWon).length, of: called.length },
    /** Diventate clienti, tra quelle che hanno avuto la demo nel periodo. */
    closing: { done: shown.filter(isWon).length, of: shown.length },
    won: won.length,
    lost: deals.filter((d) => isLost(d) && within(d.lost)).length,
    /** Giorni dalla prima chiamata a Cliente: il valore di mezzo, così un caso lunghissimo non sposta tutto. */
    cycle: {
      days: cycles.length ? Math.round(cycles.length % 2 ? cycles[Math.floor(middle)] : (cycles[middle - 1] + cycles[middle]) / 2) : null,
      of: cycles.length,
    },
  }
}
