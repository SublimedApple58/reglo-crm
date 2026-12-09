import assert from "node:assert/strict"
import { test } from "node:test"
import { callbackDueText, callbackRank, callbackWall, clampTimePart, defaultCallback } from "./callback"

// Si lancia con: pnpm test

test("orario proposto: oggi e l'ora successiva, tra le 9 e le 19", () => {
  assert.deepEqual(defaultCallback("2026-12-09T14:20"), { day: "2026-12-09", h: "15", m: "00" })
  assert.equal(defaultCallback("2026-12-09T06:10").h, "09")
  assert.equal(defaultCallback("2026-12-09T21:00").h, "19")
})

test("ore e minuti: solo numeri, ore fino a 23, minuti fino a 59", () => {
  assert.equal(clampTimePart("7a", 23), "7")
  assert.equal(clampTimePart("99", 23), "23")
  assert.equal(clampTimePart("75", 59), "59")
  assert.equal(clampTimePart("", 59), "")
  assert.equal(callbackWall("2026-12-09", "9", ""), "2026-12-09T09:00")
})

test("testo sulle card e ordine nella colonna", () => {
  const now = "2026-12-09T14:00"
  assert.equal(callbackDueText("2026-12-09T15:00", now), "Richiamare oggi alle 15:00")
  assert.equal(callbackDueText("2026-12-10T09:30", now), "Richiamare domani alle 09:30")
  assert.equal(callbackDueText("2026-12-09T11:45", now), "In ritardo di 2 h 15 min")
  assert.equal(callbackDueText("2026-12-09T13:20", now), "In ritardo di 40 min")
  const late = callbackRank({ followUpWall: "2026-12-09T11:00", callbackContact: "receptionist" }, now)
  const owner = callbackRank({ followUpWall: "2026-12-09T16:00", callbackContact: "titolare" }, now)
  const reception = callbackRank({ followUpWall: "2026-12-09T16:00", callbackContact: "receptionist" }, now)
  assert.ok(late < owner && owner < reception)
})
