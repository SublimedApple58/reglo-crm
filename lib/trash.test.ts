import assert from "node:assert/strict"
import { test } from "node:test"
import { getTableConfig, PgDialect, PgTable } from "drizzle-orm/pg-core"
import * as schema from "./db/schema"
import { restoreStatements, TRASH_TABLES, trashStatements } from "./trash"

const text = (list: ReturnType<typeof trashStatements>) => list.map((s) => new PgDialect().sqlToQuery(s).sql)

test("ogni tabella legata alle autoscuole passa dal cestino", () => {
  const tables: unknown[] = Object.values(schema)
  const linked = tables
    .filter((t): t is PgTable => t instanceof PgTable)
    .map((t) => getTableConfig(t))
    .filter((t) => t.foreignKeys.some((f) => getTableConfig(f.reference().foreignTable).name === "autoscuole"))
    .map((t) => t.name)
  assert.deepEqual(linked.sort(), [...TRASH_TABLES].sort())
})

test("si copia prima di togliere, e si rimette l'autoscuola prima delle sue righe", () => {
  const out = text(trashStatements("a", "u"))
  assert.ok(out.findIndex((s) => s.includes("INSERT INTO autoscuole_cestino")) < out.findIndex((s) => s.startsWith("DELETE")))
  assert.match(out.at(-1)!, /^DELETE FROM autoscuole WHERE/)
  const back = text(restoreStatements("a"))
  assert.match(back[1], /^INSERT INTO autoscuole /)
  assert.match(back.at(-1)!, /^DELETE FROM autoscuole_cestino/)
})
