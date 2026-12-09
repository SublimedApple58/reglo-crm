// Applica UN file di drizzle/ in una sola transazione (al posto di psql, che su questo Mac non c'è).
// SCRIVE IN PRODUZIONE: solo file additivi e dopo l'ok. Le istruzioni si separano con «;» a fine riga.
//
//   node --env-file=.env.local --import tsx scripts/applica-sql.ts drizzle/0019_stati_nuovi.sql

import { readFileSync } from "node:fs"
import { neon } from "@neondatabase/serverless"

const file = process.argv[2]
if (!file?.startsWith("drizzle/")) throw new Error("Indica un file di drizzle/")

const statements = readFileSync(file, "utf8")
  .split(/;\s*$/m)
  .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
  .filter(Boolean)

const sql = neon(process.env.DATABASE_URL!)
sql
  .transaction(statements.map((s) => sql.query(s)))
  .then(() => console.log(`${file}: ${statements.length} istruzioni applicate.`))
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
