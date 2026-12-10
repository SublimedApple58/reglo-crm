import { test } from "node:test"
import assert from "node:assert/strict"
import { kindOf, sourceOf, splitBody } from "./history"
import { isRequestData, requestWhen } from "./notifications"

test("fonte: quella salvata, altrimenti ricavata dal testo", () => {
  assert.equal(sourceOf({ source: "focus", title: "Stato cambiato", body: "" }), "focus")
  assert.equal(sourceOf({ source: null, title: "Passaggio automatico a Da richiamare", body: "" }), "automatico")
  assert.equal(sourceOf({ source: null, title: "Stato cambiato", body: "Da chiamare → Appuntamento\nDemo prenotata online." }), "prenotazione")
  assert.equal(sourceOf({ source: null, title: "Stato cambiato", body: "Da chiamare → Email" }), null)
  assert.equal(sourceOf({ source: "inventata", title: "Stato cambiato", body: "" }), null)
})

test("tipo e testo delle righe", () => {
  assert.equal(kindOf("Assegnazione cambiata"), "assegnazione")
  assert.equal(kindOf("Richiamo programmato: lun 14 dic · 15:00 · Titolare"), "richiamo")
  assert.equal(kindOf("Stato cambiato"), "stato")
  assert.deepEqual(splitBody("Da chiamare → Appuntamento\n\nMotivo: Prezzo"), { head: "Da chiamare → Appuntamento", rest: ["Motivo: Prezzo"] })
})

test("richiesta: data in parole e controllo dei dati", () => {
  assert.equal(requestWhen("2026-12-17T19:00"), "gio 17 dic · 19:00")
  assert.equal(isRequestData({ start: "2026-12-17T19:00", minutes: 45, email: "a@b.it" }), true)
  assert.equal(isRequestData({ start: "domani", minutes: 45, email: "a@b.it" }), false)
})
