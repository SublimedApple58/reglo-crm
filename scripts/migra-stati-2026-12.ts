// Migrazione degli stati vecchi (specifiche CRM Sales, sezione 2, decisioni di Gabriele del 9/12/2026).
// SCRIVE IN PRODUZIONE. Senza --esegui fa solo la prova: backup + numeri, nessuna modifica.
//
//   node --env-file=.env.local --import tsx scripts/migra-stati-2026-12.ts            (prova)
//   node --env-file=.env.local --import tsx scripts/migra-stati-2026-12.ts --esegui   (applica)
//
// Regole (nessun contatto viene cancellato, cambia solo stage_id, e ogni spostamento va nello storico):
//   In attesa   → Post demo
//   Email       → Da richiamare (tutti, anche quelli di Aurora: decisione di Gabriele)
//   Abbandonato → Ex cliente
//   Follow up   → Post demo se ha una demo nel CRM; altrimenti Da richiamare se ha una data di
//                 richiamo (follow_up_at, che resta); altrimenti Da chiamare.
// Prima di tutto salva una copia completa di autoscuole e pipeline_stages in ../backup-crm/.

import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { neon } from "@neondatabase/serverless"
import { stageChangeText } from "../lib/constants"

const run = process.argv.includes("--esegui")
const sql = neon(process.env.DATABASE_URL!)

const OLD = ["in_attesa", "email", "abbandonato", "follow_up"]
const NOTE = "Riorganizzazione degli stati (dicembre 2026)"

async function counts() {
  const rows = (await sql`SELECT stage_id, count(*)::int AS n FROM autoscuole GROUP BY 1 ORDER BY 2 DESC`) as {
    stage_id: string
    n: number
  }[]
  return Object.fromEntries(rows.map((r) => [r.stage_id, r.n]))
}

async function main() {
  // 1. Backup completo
  const dir = join(process.cwd(), "..", "backup-crm")
  mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const file = join(dir, `autoscuole-prima-della-migrazione-stati-${stamp}.json`)
  const [all, stages] = await Promise.all([sql`SELECT * FROM autoscuole`, sql`SELECT * FROM pipeline_stages`])
  writeFileSync(file, JSON.stringify({ savedAt: new Date().toISOString(), autoscuole: all, pipelineStages: stages }, null, 1))
  console.log(`Backup: ${file} (${all.length} autoscuole)`)

  const missing = (await sql`SELECT id FROM pipeline_stages WHERE id IN ('post_demo', 'ex_cliente')`).length < 2
  if (missing && run) throw new Error("Mancano gli stati nuovi: applica prima drizzle/0019_stati_nuovi.sql")
  if (missing) console.log("Nota: drizzle/0019_stati_nuovi.sql non è ancora applicato (serve prima di --esegui).")

  // 2. Piano
  const plan = (await sql`
    SELECT a.id, a.stage_id AS old,
      CASE
        WHEN a.stage_id = 'in_attesa' THEN 'post_demo'
        WHEN a.stage_id = 'email' THEN 'da_richiamare'
        WHEN a.stage_id = 'abbandonato' THEN 'ex_cliente'
        WHEN EXISTS (SELECT 1 FROM activities x WHERE x.autoscuola_id = a.id AND x.type = 'meeting' AND x.title ILIKE 'demo%') THEN 'post_demo'
        WHEN a.follow_up_at IS NOT NULL THEN 'da_richiamare'
        ELSE 'da_chiamare'
      END AS new,
      a.assigned_to AS actor
    FROM autoscuole a
    WHERE a.stage_id = ANY(${OLD})
  `) as { id: string; old: string; new: string; actor: string | null }[]

  const summary = new Map<string, number>()
  for (const p of plan) summary.set(stageChangeText(p.old, p.new), (summary.get(stageChangeText(p.old, p.new)) ?? 0) + 1)
  console.log("\nSpostamenti previsti:")
  for (const [k, n] of summary) console.log(`  ${k}: ${n}`)
  console.log(`  Totale: ${plan.length}`)

  const before = await counts()
  console.log("\nPrima:", before)
  if (!run) {
    console.log("\nProva: nessuna modifica. Per applicare aggiungi --esegui.")
    return
  }

  const [admin] = (await sql`SELECT id FROM users WHERE role IN ('admin', 'both') ORDER BY created_at LIMIT 1`) as { id: string }[]

  // 3. Tutto in una transazione: o passa tutto o niente
  const groups = new Map<string, string[]>()
  for (const p of plan) groups.set(`${p.old}|${p.new}`, [...(groups.get(`${p.old}|${p.new}`) ?? []), p.id])
  const queries = [...groups].map(([key, ids]) => {
    const [from, to] = key.split("|")
    return sql`UPDATE autoscuole SET stage_id = ${to} WHERE stage_id = ${from} AND id = ANY(${ids})`
  })
  const actors = plan.map((p) => p.actor ?? admin.id)
  const bodies = plan.map((p) => `${stageChangeText(p.old, p.new)}\n${NOTE}`)
  queries.push(sql`
    INSERT INTO activities (autoscuola_id, user_id, type, title, body)
    SELECT id, actor, 'stage_change', 'Stato cambiato', body
    FROM unnest(${plan.map((p) => p.id)}::text[], ${actors}::text[], ${bodies}::text[]) AS t(id, actor, body)
  `)
  await sql.transaction(queries)

  const after = await counts()
  console.log("\nDopo:", after)
  const total = (c: Record<string, number>) => Object.values(c).reduce((a, b) => a + b, 0)
  console.log(`\nTotale autoscuole prima ${total(before)}, dopo ${total(after)} (devono essere uguali).`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
