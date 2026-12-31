import assert from "node:assert/strict"
import { test } from "node:test"
import { contractSlots, extraSlots, scopeOf, slotsFor, withScope, withSlots, type Availability } from "./availability"

const base: Availability = { rules: [{ from: "2026-12-07", slots: [1, 2, 3] }], weeks: {} }

test("disegnare cambia solo la settimana guardata", () => {
  const edited = withSlots(base, "2026-12-14", [1, 2])
  assert.deepEqual(slotsFor(edited, "2026-12-14"), [1, 2])
  assert.deepEqual(slotsFor(edited, "2026-12-21"), [1, 2, 3])
  assert.equal(scopeOf(edited, "2026-12-14"), "week")
})

test("«Ogni settimana» porta gli orari nelle settimane dopo", () => {
  const every = withScope(withSlots(base, "2026-12-14", [1, 2]), "2026-12-14", "every")
  assert.deepEqual(slotsFor(every, "2026-12-21"), [1, 2])
  assert.deepEqual(slotsFor(every, "2026-12-07"), [1, 2, 3])
})

test("contratto: ore fisse dalla settimana di inizio, il resto è straordinario", () => {
  const contract = { from: "2026-12-07", slots: [2, 3, 4, 5] }
  const fixed = contractSlots(contract, "2026-12-14")
  assert.deepEqual(fixed, [2, 3, 4, 5])
  assert.deepEqual(extraSlots([2, 3, 14, 15], fixed), [14, 15])
  assert.deepEqual(contractSlots(contract, "2026-11-30"), [])
  assert.deepEqual(contractSlots(null, "2026-12-14"), [])
})
