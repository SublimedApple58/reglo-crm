import assert from "node:assert/strict"
import { test } from "node:test"
import { agendaRows, greeting, homeSubtitle, queueText, sinceText, trialDeadline } from "./home"

// Si lancia con: pnpm test

test("saluto e sottotitolo", () => {
  assert.equal(greeting("2026-12-09T10:00", "Gabriele Ruzzu"), "Buongiorno, Gabriele")
  assert.equal(greeting("2026-12-09T15:00", "Aurora"), "Buon pomeriggio, Aurora")
  assert.equal(greeting("2026-12-09T19:00", ""), "Buonasera")
  assert.equal(homeSubtitle("2026-12-09T10:00", 2, 1), "Mercoledì 9 dicembre · 2 demo in calendario e 1 cosa da fare")
})

test("coda di Focus", () => {
  assert.equal(
    queueText({ richiami: 2, noShow: 1, daRichiamare: 1, nonRisponde: 1, daChiamare: 20 }),
    "In Focus ci sono 25 autoscuole da chiamare: 3 da richiamare, 1 no show, 1 che non risponde e 20 nuovi contatti. Ti avvisa 15 minuti prima di ogni call."
  )
  assert.match(queueText({ richiami: 0, noShow: 0, daRichiamare: 0, nonRisponde: 0, daChiamare: 0 }), /nessuna/)
})

test("agenda: linea dell'ora attuale, in corso e tra poco", () => {
  const ev = (id: string, start: string, end: string) => ({
    id,
    title: id,
    start: `2026-12-09T${start}`,
    end: `2026-12-09T${end}`,
    kind: "demo" as const,
    meet: true,
  })
  const rows = agendaRows([ev("b", "11:00", "11:45"), ev("a", "09:30", "10:00"), ev("c", "10:15", "11:00")], "2026-12-09T10:30")
  assert.deepEqual(
    rows.map((r) => (r.type === "now" ? "ORA" : `${r.event.id}:${r.state}:${r.tag}`)),
    ["a:past:", "c:live:In corso", "ORA", "b:next:Tra 30 min"]
  )
  assert.equal(rows[0].type === "event" && rows[0].sub, "30 minuti, Google Meet")
  assert.deepEqual(agendaRows([], "2026-12-09T10:30"), [{ type: "now", time: "10:30" }])
})

test("scadenze e da quanto", () => {
  assert.equal(trialDeadline(0, "2026-12-09T10:00"), "Scaduta")
  assert.equal(trialDeadline(2, "2026-12-09T10:00"), "Entro venerdì")
  assert.equal(trialDeadline(9, "2026-12-09T10:00"), "Entro il 18 dic")
  assert.equal(sinceText("2026-12-06T09:00", "2026-12-09T10:00"), "Da 3 giorni")
})
