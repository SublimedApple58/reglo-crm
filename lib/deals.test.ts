import assert from "node:assert/strict"
import { test } from "node:test"
import { type Deal, dealMetrics } from "./deals"

const day = (n: number) => n * 86_400_000
const deal = (d: Partial<Deal>): Deal => ({ stage: "da_richiamare", firstCall: null, demo: null, won: null, lost: null, ...d })

test("conversione, chiusura, vinte e perse, ciclo", () => {
  const m = dealMetrics(
    [
      deal({ stage: "cliente", firstCall: day(1), demo: day(5), won: day(11) }),
      deal({ stage: "cliente", firstCall: day(2), demo: day(6), won: day(32) }),
      deal({ stage: "cliente", won: day(3) }), // mai chiamata: vinta, ma fuori da conversione e ciclo
      deal({ stage: "non_chiuso", firstCall: day(1), demo: day(7), lost: day(9) }),
      deal({ stage: "non_interessato", firstCall: day(1), demo: day(8), lost: day(9) }),
      deal({ stage: "non_interessato", firstCall: day(1), lost: day(1) }), // no al telefono: non è una trattativa persa
      deal({ stage: "no_show", firstCall: day(1), demo: day(8) }), // demo saltata
      deal({ stage: "non_chiuso", firstCall: day(1), demo: day(4), won: day(6), lost: day(8) }), // era cliente, poi no
    ],
    0,
    day(40)
  )
  assert.deepEqual(m.conversion, { done: 2, of: 7 })
  assert.deepEqual(m.closing, { done: 2, of: 5 })
  assert.equal(m.won, 3)
  assert.equal(m.lost, 3)
  assert.deepEqual(m.cycle, { days: 20, of: 2 })
})

test("conta solo il periodo, e senza dati non inventa un ciclo", () => {
  const m = dealMetrics([deal({ stage: "cliente", firstCall: day(1), won: day(11) })], day(5), day(10))
  assert.deepEqual(m, { conversion: { done: 0, of: 0 }, closing: { done: 0, of: 0 }, won: 0, lost: 0, cycle: { days: null, of: 0 } })
})
