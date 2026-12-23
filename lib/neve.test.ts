import { test } from "node:test"
import assert from "node:assert/strict"
import { isSnowSeason } from "./neve"

test("la neve cade dal 1° dicembre al 6 gennaio, ora italiana", () => {
  assert.equal(isSnowSeason(new Date("2026-11-30T22:59:00Z")), false)
  assert.equal(isSnowSeason(new Date("2026-11-30T23:00:00Z")), true)
  assert.equal(isSnowSeason(new Date("2026-12-23T12:00:00Z")), true)
  assert.equal(isSnowSeason(new Date("2027-01-06T22:59:00Z")), true)
  assert.equal(isSnowSeason(new Date("2027-01-06T23:00:00Z")), false)
})
