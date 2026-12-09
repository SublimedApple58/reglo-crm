import assert from "node:assert/strict"
import { test } from "node:test"
import { cleanScriptState, fillScript, scriptHistoryLines, toSecondPlural } from "./script"

// Si lancia con: pnpm test

test("frase della segretaria: dalla prima alla seconda persona plurale", () => {
  assert.equal(
    toSecondPlural("Perdiamo un sacco di tempo al telefono con i nostri allievi."),
    "perdete un sacco di tempo al telefono con i vostri allievi"
  )
  assert.equal(toSecondPlural("“Ci chiamano tutto il giorno!”"), "vi chiamano tutto il giorno")
  assert.equal(toSecondPlural("Io passo le mattine a spostare guide"), "voi passate le mattine a spostare guide")
  assert.equal(toSecondPlural("Organizziamo le guide a mano"), "organizzate le guide a mano")
  // Le altre forme in prima persona singolare restano come sono
  assert.equal(toSecondPlural("Rispondo sempre io"), "rispondo sempre voi")
  assert.equal(toSecondPlural("  "), "")
})

test("parti tra graffe: dato in grassetto o segnaposto in viola", () => {
  assert.deepEqual(fillScript("Buongiorno, {autoscuola}? Sono {venditore}", { autoscuola: "Autoscuola Lago" }), [
    { text: "Buongiorno, ", kind: "plain" },
    { text: "Autoscuola Lago", kind: "filled" },
    { text: "? Sono ", kind: "plain" },
    { text: "[nome del venditore]", kind: "missing" },
  ])
  assert.equal(fillScript("a {città}", { città: "Lecco" })[1].text, "Lecco")
})

test("voce di storico: note in ordine, problema dopo l'uncino", () => {
  assert.deepEqual(
    scriptHistoryLines({
      done: {},
      notes: { uncino: "telefono tutto il giorno", autorevolezza: "il titolare", benvenuto: "ignorata" },
      prob: "tel",
    }),
    ["Uncino: telefono tutto il giorno", "Problema: Telefonate e segreteria", "Autorevolezza: il titolare"]
  )
  assert.deepEqual(scriptHistoryLines({ done: {}, notes: {}, prob: "altro" }), [])
  assert.deepEqual(scriptHistoryLines({ done: {}, notes: { qualifica: "3 istruttori" }, prob: "" }), [
    "Qualifica: 3 istruttori",
  ])
})

test("lo stato dal browser si ripulisce", () => {
  assert.deepEqual(cleanScriptState({ done: { uncino: true, x: true }, notes: { uncino: " ", delta: "ok" }, prob: "boh" }), {
    done: { uncino: true },
    notes: { delta: "ok" },
    prob: "",
  })
})
