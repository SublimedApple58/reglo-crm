import assert from "node:assert/strict"
import { test } from "node:test"
import { scopeOf, shortWeek, slotsFor, splitOvertime, SUGGESTED_SLOTS, withScope, withSlots, type Availability } from "./availability"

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

const hours = (n: number) => Array.from({ length: n * 2 }, (_, i) => i)

test("straordinario: le ore dopo le prime 24 della settimana", () => {
  assert.deepEqual(splitOvertime(hours(24)).extra, [])
  assert.deepEqual(splitOvertime([...hours(24), 100, 99]).extra, [99, 100])
})

test("gli orari consigliati fanno 24 ore giuste, senza doppioni", () => {
  assert.equal(new Set(SUGGESTED_SLOTS).size, 48)
  assert.deepEqual(splitOvertime(SUGGESTED_SLOTS).extra, [])
})

test("minimo di 24 ore: blocca solo le settimane cambiate e corte", () => {
  const now = "2026-12-28"
  const next = "2027-01-04"
  const empty: Availability = { rules: [], weeks: {} }
  assert.equal(shortWeek(base, base, now), null)
  assert.deepEqual(shortWeek(withSlots(empty, now, hours(23.5)), empty, now), { week: now, missing: 1 })
  assert.equal(shortWeek(withSlots(empty, now, hours(24)), empty, now), null)
  assert.equal(shortWeek(withSlots(base, now, []), base, now)?.missing, 48)
  // Una vecchia settimana corta non impedisce di sistemarne un'altra
  assert.equal(shortWeek(withSlots(withSlots(base, now, [1]), next, hours(30)), withSlots(base, now, [1]), now), null)
  // La ripetizione corta conta anche se la sua prima settimana ha un'eccezione lunga
  assert.equal(shortWeek({ rules: [{ from: next, slots: [1] }], weeks: { [next]: hours(24) } }, empty, now)?.week, next)
})
