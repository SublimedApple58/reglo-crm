import assert from "node:assert/strict"
import { test } from "node:test"
import { isWriteSql } from "./sql-write"

test("le letture passano", () => {
  assert.equal(isWriteSql(`select "id", "updated_at", "created_at" from "users" where "id" = $1`), false)
  assert.equal(isWriteSql(`SELECT id FROM autoscuole WHERE id = $1 FOR UPDATE`), false)
  assert.equal(isWriteSql(`with x as (select 1) select * from x`), false)
})

test("le scritture si riconoscono, anche dentro WITH", () => {
  assert.equal(isWriteSql(`insert into "activities" ("id") values ($1)`), true)
  assert.equal(isWriteSql(`update "autoscuole" set "stage_id" = $1`), true)
  assert.equal(isWriteSql(`UPDATE autoscuole s SET assigned_to = p.assigned_to FROM autoscuole p`), true)
  assert.equal(isWriteSql(`delete from "documents" where "id" = $1`), true)
  assert.equal(isWriteSql(`WITH a AS (SELECT 1 FOR UPDATE), b AS (\n INSERT INTO log VALUES (1) RETURNING 1) SELECT 1`), true)
})
