import { test } from "node:test"
import assert from "node:assert/strict"
import { demoText, followUpBadge, noShowBadge } from "./pipeline-badges"

test("testo della demo", () => {
  assert.equal(demoText("2026-12-14T15:00", "2026-12-09T10:00"), "Demo Lun 14 dic · 15:00")
  assert.equal(demoText("2026-12-09T15:00", "2026-12-09T10:00"), "Demo oggi · 15:00")
  assert.equal(demoText("2026-12-10T09:30", "2026-12-09T10:00"), "Demo domani · 09:30")
})

test("follow up 24 ore prima della demo", () => {
  // fissata con anticipo: follow up il giorno prima
  assert.deepEqual(followUpBadge("2026-12-14T15:00", "2026-12-09T09:00", "2026-12-09T10:00"), {
    text: "Follow up dom 13 dic alle 15:00",
    late: false,
  })
  assert.deepEqual(followUpBadge("2026-12-10T15:00", "2026-12-08T09:00", "2026-12-09T16:00"), {
    text: "Follow up: conferma in ritardo",
    late: true,
  })
  // fissata meno di 24 ore prima: niente follow up
  assert.equal(followUpBadge("2026-12-10T09:00", "2026-12-09T10:00", "2026-12-09T11:00"), null)
  // demo già iniziata
  assert.equal(followUpBadge("2026-12-09T09:00", "2026-12-01T10:00", "2026-12-09T11:00"), null)
})

test("No show entro 24 ore", () => {
  assert.deepEqual(noShowBadge("2026-12-09T10:00", "2026-12-09T12:00"), { text: "Entro 24 ore: domani alle 10:00", late: false })
  assert.deepEqual(noShowBadge("2026-12-07T10:00", "2026-12-09T12:00"), { text: "In ritardo di 26 h", late: true })
})
