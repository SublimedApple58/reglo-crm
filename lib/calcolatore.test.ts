import assert from "node:assert/strict"
import { test } from "node:test"
import { countWorkdays, hasHolidays, PARAMS, realParams, reverseFunnel, type Workday } from "./calcolatore"

// Si lancia con: pnpm test

const ALL: Record<Workday, boolean> = { 1: true, 2: true, 3: true, 4: true, 5: true }
const DECEMBER = 11
const oneDecimal = (value: number) => Math.round(value * 10) / 10

test("esempio di controllo del PDF: 580 € a dicembre 2026, da lunedì a venerdì", () => {
  const days = countWorkdays(2026, DECEMBER, ALL)
  const { deals, demos, appointments, calls } = reverseFunnel(580)
  assert.equal(days, 19)
  assert.deepEqual({ deals, demos, appointments, calls }, { deals: 5, demos: 20, appointments: 34, calls: 608 })
  assert.equal(oneDecimal(appointments / days), 1.8)
  assert.equal(oneDecimal(calls / days), 32)
})

test("provvigione lorda e incassato seguono gli scaglioni 10%, 20%, 35%", () => {
  const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 0.01, `${value} ≠ ${expected}`)
  near(reverseFunnel(580).gross, 828.57)
  near(reverseFunnel(580).income, 4510.2)
  near(reverseFunnel(70).income, 1000) // 100 € lordi, tutti al 10%
  near(reverseFunnel(105).income, 1500) // fine del primo scaglione
  near(reverseFunnel(455).income, 4000) // fine del secondo
  near(reverseFunnel(700).income, 5000) // 650 € + 350 € al 35%
})

test("senza obiettivo è tutto a zero", () => {
  for (const goal of [0, -50]) {
    assert.deepEqual(reverseFunnel(goal), {
      gross: 0,
      income: 0,
      deals: 0,
      demos: 0,
      appointments: 0,
      answers: 0,
      calls: 0,
    })
  }
})

test("festività e giorni scelti", () => {
  assert.equal(countWorkdays(2026, 3, ALL), 21) // aprile: Pasquetta il 6, il 25 è sabato
  assert.equal(countWorkdays(2027, 2, ALL), 22) // marzo 2027: Pasquetta il 29
  assert.equal(countWorkdays(2026, DECEMBER, { ...ALL, 1: false, 5: false }), 12)
  assert.equal(countWorkdays(2026, DECEMBER, { 1: false, 2: false, 3: false, 4: false, 5: false }), 0)
  assert.equal(hasHolidays(2026, 1), false)
  assert.equal(hasHolidays(2026, 2), false)
  assert.equal(hasHolidays(2027, 2), true)
})

test("percentuali vere solo dove i dati bastano (dicembre 2026)", () => {
  const { params, real } = realParams({
    answer: { done: 166, of: 293 },
    set: { done: 9, of: 166 },
    show: { done: 1, of: 3 }, // troppo pochi: resta la stima
    close: { done: 0, of: 40 }, // zero firme: dividerebbe per zero, resta la stima
  })
  assert.deepEqual(real, ["answer", "set"])
  assert.deepEqual(params, { ...PARAMS, answer: 57, set: 5.4 })
  const { appointments, calls } = reverseFunnel(580, params)
  assert.equal(appointments, 34) // dipende solo da chi si presenta e da chi firma
  assert.equal(calls, 1106)
})
