import assert from "node:assert/strict"
import { test } from "node:test"
import { dayStreak, focusQueue, focusTargets, mondayOf, type FocusItem, trendOf, weekBoard, whenLabel } from "./focus"

// Si lancia con: pnpm test

const item = (id: string, kind: FocusItem["kind"], extra: Partial<FocusItem> = {}): FocusItem => ({
  id,
  name: id,
  place: "",
  phone: null,
  email: null,
  owner: null,
  kind,
  callbackWall: null,
  contact: "titolare",
  note: "",
  ...extra,
})

test("coda: richiami a orario (in ritardo prima), No show, Da richiamare, Non risponde, Da chiamare", () => {
  const items = [
    item("nuovo", "da_chiamare"),
    item("muto", "non_risponde"),
    item("recep", "da_richiamare", { contact: "receptionist" }),
    item("tit", "da_richiamare"),
    item("ns", "no_show"),
    item("alle11", "da_richiamare", { callbackWall: "2026-12-09T11:00" }),
    item("alle10", "da_richiamare", { callbackWall: "2026-12-09T10:00" }),
    item("dopo", "da_richiamare", { callbackWall: "2026-12-09T16:00" }),
    item("domani", "da_richiamare", { callbackWall: "2026-12-10T09:00" }),
  ]
  const now = "2026-12-09T10:58"
  // Il richiamo delle 11:00 entra 2 minuti prima, non prima
  assert.ok(!focusQueue(items, "2026-12-09T10:57").some((c) => c.id === "alle11"))
  assert.deepEqual(
    focusQueue(items, now).map((c) => c.id),
    ["alle10", "alle11", "ns", "tit", "recep", "muto", "nuovo"]
  )
  // Saltato in fondo, scelto a mano in cima
  assert.deepEqual(focusQueue(items, now, ["alle10"], "muto").map((c) => c.id).slice(0, 2), ["muto", "alle11"])
  assert.equal(whenLabel(items[6], now), "Alle 10:00, in ritardo di 58 min")
  assert.equal(whenLabel(items[5], now), "Alle 11:00")
})

test("obiettivi dal Calcolatore: 580 € netti a dicembre 2026", () => {
  const t = focusTargets(null, null, "2026-12-09T10:00")
  assert.equal(t.goal, 580)
  assert.equal(t.custom, false)
  assert.ok(t.dayAppts >= 1 && t.dayCalls > t.dayAppts)
  assert.equal(mondayOf("2026-12-09"), "2026-12-07")
  assert.equal(mondayOf("2026-12-13"), "2026-12-07")
})

test("classifica per punti, giorni completati e serie", () => {
  const rows = [
    { userId: "a", outcome: "appuntamento", points: 50, wall: "2026-12-07T10:00" },
    { userId: "a", outcome: "appuntamento", points: 50, wall: "2026-12-07T11:00" },
    { userId: "a", outcome: "appuntamento", points: 50, wall: "2026-12-08T11:00" },
    { userId: "a", outcome: "appuntamento", points: 50, wall: "2026-12-08T12:00" },
    { userId: "b", outcome: "non_interessato", points: -5, wall: "2026-12-08T12:00" },
    { userId: "b", outcome: "appuntamento", points: 50, wall: "2026-12-04T12:00" },
    { userId: "b", outcome: "appuntamento", points: 50, wall: "2026-12-04T13:00" },
    { userId: "b", outcome: "appuntamento", points: 50, wall: "2026-12-04T14:00" },
  ]
  const board = weekBoard(rows, ["b", "a", "c"], "2026-12-07", () => 2)
  assert.deepEqual(
    board.map((r) => [r.userId, r.points, r.appts, r.days.join(",")]),
    [
      ["a", 200, 4, "true,true,false,false,false"],
      ["c", 0, 0, "false,false,false,false,false"],
      ["b", -5, 0, "false,false,false,false,false"],
    ]
  )
  const before = weekBoard(rows, ["b", "a", "c"], "2026-11-30", () => 2)
  assert.equal(trendOf("a", board, before), 1)
  assert.equal(trendOf("b", board, before), -2)
  assert.equal(trendOf("a", board, weekBoard([], ["a"], "2026-11-30", () => 2)), null)
  // Mercoledì non ancora fatto: contano lunedì e martedì
  assert.equal(dayStreak(rows, "a", "2026-12-09T10:00", 2), 2)
  // Venerdì 4 fatto, lunedì 7 e martedì 8 no: serie interrotta
  assert.equal(dayStreak(rows, "b", "2026-12-09T10:00", 2), 0)
})
