import assert from "node:assert/strict"
import { test } from "node:test"
import { clampTrialDays, isValidReason, reasonText, recontactDay, recontactLabel, trialDaysLeft, trialText } from "./stage-rules"

// Si lancia con: pnpm test

test("il mese di ricontatto va all'anno dopo se è già passato o è quello in corso", () => {
  assert.equal(recontactDay(8, "2026-12-09"), "2027-09-01")
  assert.equal(recontactDay(11, "2026-12-09"), "2027-12-01")
  assert.equal(recontactDay(11, "2026-03-15"), "2026-12-01")
  assert.equal(recontactLabel("2027-09-01T00:00:00.000Z", "2026-12-09"), "settembre")
  assert.equal(recontactLabel("2028-09-01T00:00:00.000Z", "2026-12-09"), "settembre 2028")
})

test("motivi di Non chiuso e Non valido: obbligatori e solo tra quelli previsti", () => {
  assert.equal(reasonText("Prezzo", "  troppo caro "), "Prezzo, troppo caro")
  assert.equal(reasonText("Timing"), "Timing")
  assert.ok(isValidReason("non_chiuso", "Prezzo, troppo caro"))
  assert.ok(isValidReason("non_valido", "Doppione"))
  assert.ok(!isValidReason("non_valido", "Prezzo"))
  assert.ok(!isValidReason("non_chiuso", ""))
})

test("prova: 31 giorni di default, tra 1 e 120", () => {
  assert.equal(clampTrialDays(0), 31)
  assert.equal(clampTrialDays(500), 120)
  const start = Date.UTC(2026, 11, 1)
  assert.equal(trialDaysLeft(start, null, start + 3 * 86400000), 28)
  assert.equal(trialDaysLeft(start, 10, start + 12 * 86400000), -2)
  assert.equal(trialText(1), "Prova finisce tra 1 giorno")
  assert.equal(trialText(0), "Prova scaduta: Contratto inviato o Non chiuso")
})
