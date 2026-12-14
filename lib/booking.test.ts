import assert from "node:assert/strict"
import { test } from "node:test"
import { SLOTS } from "./availability"
import { cleanEmails } from "./email-address"
import { anySlots, bookingLabel, bookingSlug, freeSlots, isFree, isHoliday, mergeSlots, parseBooking, phoneDigits, slotClock } from "./booking"

// Si lancia con: pnpm test

const people = [
  { id: "1", name: "Aurora Montefiore" },
  { id: "2", name: "Gabriele Torta" },
  { id: "3", name: "Gabriele Ruzzu" },
]

test("link: nome, oppure nome e cognome se c'è un omonimo", () => {
  assert.equal(bookingSlug(people[0], people), "aurora")
  assert.equal(bookingSlug(people[1], people), "gabriele-torta")
  assert.equal(bookingSlug({ id: "4", name: "Niccolò D'Amico" }, [{ id: "4", name: "Niccolò D'Amico" }]), "niccolo")
})

test("orari: fasce consecutive per 45 minuti, niente impegni, preavviso di 24 ore", () => {
  // Mercoledì 9 dicembre 2026, ore 9:00 in Italia (8:00 UTC)
  const now = new Date("2026-12-09T08:00:00.000Z")
  // Mercoledì (giorno 2): 9:00–10:30 (fasce 2, 3, 4) e 15:00–15:30 (fascia 14, da sola)
  // Giovedì (giorno 3): 10:00–11:30 (fasce 4, 5, 6)
  const availability = { rules: [{ from: "2026-12-07", slots: [2 * SLOTS + 2, 2 * SLOTS + 3, 2 * SLOTS + 4, 2 * SLOTS + 14, 3 * SLOTS + 4, 3 * SLOTS + 5, 3 * SLOTS + 6] }], weeks: {} }
  // Giovedì 10:30–11:00 occupato su Google
  const busy = [{ start: Date.parse("2026-12-10T09:30:00.000Z"), end: Date.parse("2026-12-10T10:00:00.000Z") }]
  const slots = freeSlots(availability, busy, now)
  // Oggi le 9:00 e le 9:30 sono entro le 24 ore; le 15:00 non bastano per 45 minuti
  assert.equal(slots.some((d) => d.day === "2026-12-09"), false)
  // Giovedì: le 10:00 (fino alle 10:45) e le 10:30 toccano entrambe l'impegno delle 10:30
  assert.deepEqual(slots.find((d) => d.day === "2026-12-10"), undefined)
  // La settimana dopo vale la stessa ripetizione, senza impegni
  assert.deepEqual(slots.find((d) => d.day === "2026-12-17")?.times, ["10:00", "10:30"])
  assert.ok(isFree(slots, "2026-12-16T09:00"))
  assert.ok(!isFree(slots, "2026-12-16T10:00"))
})

test("testi e numeri", () => {
  assert.equal(slotClock(0), "08:00")
  assert.equal(slotClock(15), "15:30")
  assert.equal(bookingLabel("2026-12-17T15:30"), "giovedì 17 dicembre alle 15:30")
  assert.equal(phoneDigits("+39 347 775 6855"), "3477756855")
  assert.equal(phoneDigits("06 1234567"), "061234567")
})

test("modulo: campi obbligatori puliti", () => {
  const ok = parseBooking(
    {
      slug: "aurora",
      start: "2026-12-17T10:00",
      name: "  Mario   Rossi ",
      autoscuola: "Autoscuola Rossi",
      province: "rm",
      town: "Roma",
      phone: "347 1234567",
      email: "Mario@Rossi.it",
    },
    { RM: "Roma" }
  )
  assert.equal(typeof ok, "object")
  if (typeof ok === "object") {
    assert.equal(ok.name, "Mario Rossi")
    assert.equal(ok.province, "RM")
    assert.equal(ok.email, "mario@rossi.it")
  }
  assert.equal(parseBooking({ slug: "a", start: "2026-12-17T10:00", name: "Mario", autoscuola: "AR", province: "XX", town: "Roma", phone: "3471234567", email: "a@b.it" }, { RM: "Roma" }), "Scegliete la provincia.")
  // Provincia facoltativa, città non più chiesta
  const bare = parseBooking({ slug: "a", start: "2026-12-17T10:00", name: "Mario", autoscuola: "AR", phone: "+41 79 123 45 67", email: "a@b.it" }, { RM: "Roma" })
  assert.equal(typeof bare, "object")
  if (typeof bare === "object") assert.equal(bare.province, "")
})

test("durata: con 30 minuti basta una fascia, con 60 ne servono due", () => {
  const now = new Date("2026-12-09T08:00:00.000Z")
  const availability = { rules: [{ from: "2026-12-07", slots: [3 * SLOTS + 4, 3 * SLOTS + 10, 3 * SLOTS + 11] }], weeks: {} }
  assert.deepEqual(freeSlots(availability, [], now, 30).find((d) => d.day === "2026-12-10")?.times, ["10:00", "13:00", "13:30"])
  assert.deepEqual(freeSlots(availability, [], now, 60).find((d) => d.day === "2026-12-10")?.times, ["13:00"])
})

test("team: orari uniti, e qualsiasi orario da lunedì a venerdì con il preavviso", () => {
  const merged = mergeSlots([
    [{ day: "2026-12-10", times: ["10:00", "11:00"] }],
    [{ day: "2026-12-10", times: ["09:00", "10:00"] }, { day: "2026-12-11", times: ["15:00"] }],
  ])
  assert.deepEqual(merged, [
    { day: "2026-12-10", times: ["09:00", "10:00", "11:00"] },
    { day: "2026-12-11", times: ["15:00"] },
  ])
  // Mercoledì 9 dicembre alle 9:00: con 24 ore di preavviso si parte giovedì alle 9:00, l'ultima demo da 60 minuti alle 19:00
  const any = anySlots(new Date("2026-12-09T08:00:00.000Z"), 60)
  assert.equal(any[0].day, "2026-12-10")
  assert.equal(any[0].times[0], "09:00")
  assert.equal(any[0].times.at(-1), "19:00")
  assert.ok(!any.some((d) => d.day === "2026-12-12"))
})

test("feste italiane bloccate", () => {
  assert.equal(isHoliday("2026-12-25"), true)
  assert.equal(isHoliday("2026-12-08"), true)
  assert.equal(isHoliday("2027-03-29"), true) // Pasquetta 2027
  assert.equal(isHoliday("2027-03-28"), true) // Pasqua 2027
  assert.equal(isHoliday("2026-12-24"), true)
  assert.equal(isHoliday("2026-12-23"), false)
  assert.ok(!anySlots(new Date("2026-12-21T06:00:00Z")).some((d) => d.day === "2026-12-25"))
})

test("email degli ospiti ripulite", () => {
  assert.deepEqual(cleanEmails(["info@autoscuolavirgiliana.it.", " Emi@Gmail.com ", "autoscuolaegi@gmail,com", "x"]), ["info@autoscuolavirgiliana.it", "emi@gmail.com"])
})

test("stacco di 15 minuti prima e dopo ogni impegno, preavviso di 24 ore", () => {
  // Mercoledì 9 dicembre 2026, ore 9:00 in Italia
  const now = new Date("2026-12-09T08:00:00.000Z")
  // Giovedì 10 libero 9:00–12:00 (fasce 2–7)
  const availability = { rules: [{ from: "2026-12-07", slots: [3 * SLOTS + 2, 3 * SLOTS + 3, 3 * SLOTS + 4, 3 * SLOTS + 5, 3 * SLOTS + 6, 3 * SLOTS + 7] }], weeks: {} }
  // Call 10:00–10:30: niente demo che finisce dopo le 9:45 né che inizia prima delle 10:45
  const busy = [{ start: Date.parse("2026-12-10T09:00:00.000Z"), end: Date.parse("2026-12-10T09:30:00.000Z") }]
  assert.deepEqual(freeSlots(availability, busy, now, 30).find((d) => d.day === "2026-12-10")?.times, ["09:00", "11:00", "11:30"])
  // Giovedì alle 8:30 sono 23 ore e mezza: troppo presto
  const early = { rules: [{ from: "2026-12-07", slots: [3 * SLOTS + 1, 3 * SLOTS + 2] }], weeks: {} }
  assert.deepEqual(freeSlots(early, [], now, 30).find((d) => d.day === "2026-12-10")?.times, ["09:00"])
  assert.equal(isFree(anySlots(now, 30), "2026-12-10T08:30"), false)
  assert.equal(isFree(anySlots(now, 30), "2026-12-10T09:00"), true)
})
