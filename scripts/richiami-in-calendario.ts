// Rimette su Google Calendar i richiami futuri già fissati (Gabriele, 9/12/2026): vedi
// backfillCallbackEvents in lib/google/callback-events.ts. Stessa cosa, dal browser, per un admin:
// /api/admin/richiami-in-calendario (prova) e ?esegui=1 (crea gli eventi).
//
//   node --env-file=.env.local --import tsx scripts/richiami-in-calendario.ts            (prova: solo elenco)
//   node --env-file=.env.local --import tsx scripts/richiami-in-calendario.ts --esegui   (crea gli eventi)

import { backfillCallbackEvents } from "@/lib/google/callback-events"

const run = process.argv.includes("--esegui")

backfillCallbackEvents(run).then(
  (rows) => {
    console.log(`${rows.length} richiami futuri${run ? "" : " (prova: nessun evento creato)"}`)
    for (const r of rows) console.log(`- ${r.quando}  ${r.autoscuola}  → ${r.sales}${r.google ? "" : " (Google non collegato)"}`)
    process.exit(0)
  },
  (e) => {
    console.error(e)
    process.exit(1)
  }
)
