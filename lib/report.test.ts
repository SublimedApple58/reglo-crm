import assert from "node:assert/strict"
import { test } from "node:test"
import { type Action, callbackWall, computeWeek, crmSpans, hoursText, targetMinutes, type WeekInput } from "./report"

const call = (at: number, minutes: number, id = "a"): Action => ({ at, kind: "calls", seconds: minutes * 60, id })
const note = (at: number, id = "a"): Action => ({ at, kind: "admin", seconds: null, id })
const total = (a: Action[]) => Math.round(crmSpans(a).reduce((n, s) => n + s.end - s.start, 0))
const H = 60
const WED = 2 * 1440
const base: WeekInput = {
  userId: "u",
  week: "2027-01-11",
  now: 7 * 1440,
  actions: [],
  demos: [],
  meetings: [],
  availability: { rules: [], weeks: {} },
  changes: [],
  leave: [],
  callbacks: [],
  results: { calls: 0, appointments: 0, demos: 0, noShow: 0, contracts: 0, customers: 0 },
  calendar: true,
}

test("gli esempi approvati da Gabriele", () => {
  // Chiama 4 min, pausa 2, chiama 6 min
  assert.equal(total([call(604, 4), call(612, 6)]), 12)
  // Chiama 4 min, pausa 40, chiama 6 min: la pausa vale zero, tutta
  assert.equal(total([call(604, 4), call(650, 6)]), 10)
  // Due chiamate da 1 minuto in un'ora
  assert.equal(total([call(601, 1), call(631, 1)]), 2)
})

test("pausa di 5 minuti esatti sì, di 6 no; azione isolata 3 minuti", () => {
  assert.equal(total([call(601, 1), call(607, 1)]), 7)
  assert.equal(total([call(601, 1), call(608, 1)]), 2)
  assert.equal(total([note(600)]), 3)
  assert.equal(total([note(600), note(601)]), 3)
  assert.equal(total([note(600), note(604), note(608)]), 8)
  // La nota attaccata a una chiamata breve non la allunga a 3 minuti
  assert.equal(total([call(601, 1), note(601)]), 1)
})

test("demo: conta la durata vera, zero se no show o senza esito", () => {
  const demo = (outcome: "fatta" | "no_show" | "spostata" | null, minutes: number | null) =>
    computeWeek({ ...base, demos: [{ id: "x", name: "X", at: WED + 10 * H, planned: 45, outcome, minutes }] })
  assert.equal(demo("fatta", 70).worked, 70)
  assert.equal(demo("no_show", null).worked, 0)
  assert.equal(demo("spostata", null).worked, 0)
  const open = demo(null, null)
  assert.equal(open.worked, 0)
  assert.deepEqual(open.flags.map((f) => f.kind), ["esito"])
})

test("tempi sovrapposti contano una volta; durata gonfiata segnalata", () => {
  const r = computeWeek({
    ...base,
    demos: [{ id: "x", name: "X", at: WED + 10 * H, planned: 45, outcome: "fatta", minutes: 90 }],
    meetings: [{ start: WED + 11 * H, end: WED + 12 * H }],
    actions: [call(WED + 11 * H + 10, 5, "y"), note(WED + 10 * H + 20, "x")],
  })
  assert.equal(r.worked, 120)
  assert.deepEqual(r.by, { calls: 0, admin: 0, demo: 90, meeting: 30 })
  assert.deepEqual(r.flags.map((f) => f.kind), ["durata"])
})

test("festivi e ferie riducono le 24 ore", () => {
  assert.equal(targetMinutes("2027-01-11", []), 24 * 60)
  assert.equal(targetMinutes("2027-01-04", []), Math.round((24 * 60 * 4) / 5)) // Epifania
  assert.equal(targetMinutes("2027-01-11", ["2027-01-12", "2027-01-13"]), Math.round((24 * 60 * 3) / 5))
  assert.equal(targetMinutes("2027-01-11", ["2027-01-16"]), 24 * 60) // sabato
})

test("buchi: solo fasce passate, non in ferie, senza nessuna traccia", () => {
  const availability = { rules: [], weeks: { "2027-01-11": [2, 3, 4, 5, 50, 51, 52, 53] } } // lun e mer 9:00-11:00
  const all = computeWeek({ ...base, availability })
  assert.deepEqual(all.flags.map((f) => [f.kind, f.day]), [["vuoto", 0], ["vuoto", 2]])
  assert.equal(all.declared, 240)
  assert.equal(computeWeek({ ...base, availability, now: 1440 }).flags.length, 1)
  assert.equal(computeWeek({ ...base, availability, leave: ["2027-01-11"] }).flags.length, 1)
  const worked = computeWeek({ ...base, availability, actions: [note(WED + 10 * H), note(WED + 20 * H)] })
  assert.deepEqual(worked.flags.map((f) => f.day), [0])
  assert.equal(worked.worked, 6)
  assert.equal(worked.outside, 3)
})

test("orario aggiunto a giornata iniziata", () => {
  const r = computeWeek({ ...base, changes: [{ at: 14 * H + 33, before: [], after: [2, 3, 20, 21] }] })
  assert.deepEqual(r.flags.map((f) => f.text), ["Ha aggiunto dalle 9:00 alle 10:00 a orario già iniziato, alle 14:33 dello stesso giorno"])
})

test("richiami: saltati solo quelli di giorni finiti e non fatti", () => {
  const due = (at: number, done: boolean) => ({ id: "x", name: "X", at, done })
  const r = computeWeek({ ...base, now: WED + 12 * H, callbacks: [due(9 * H, false), due(10 * H, true), due(WED + 9 * H, false)] })
  assert.deepEqual(r.flags.map((f) => [f.kind, f.day]), [["richiamo", 0]])
})

test("data del richiamo dal testo dello storico", () => {
  assert.equal(callbackWall("Richiamo programmato: Oggi · 15:00 · Titolare", "2026-12-14T10:02"), "2026-12-14T15:00")
  assert.equal(callbackWall("Da chiamare → Da richiamare\nRichiamo programmato: Lun 28 dic · 09:00 · Titolare", "2026-12-14T10:02"), "2026-12-28T09:00")
  assert.equal(callbackWall("Richiamo programmato: Gio 7 gen 2027 · 09:00 · Receptionist", "2026-12-14T10:02"), "2027-01-07T09:00")
  assert.equal(callbackWall("Richiamo tolto", "2026-12-14T10:02"), null)
})

test("testi delle ore", () => {
  assert.equal(hoursText(45), "45 min")
  assert.equal(hoursText(390), "6 h 30")
  assert.equal(hoursText(1440), "24 h")
})
