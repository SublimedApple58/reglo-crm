// Rimette su Google Calendar i richiami futuri già fissati (Gabriele, 9/12/2026).
// Dalle 5:46 del 9/12 «Prossimo richiamo» non creava più l'evento: questo script lo crea
// (10 minuti, sul calendario di chi segue l'autoscuola) per ogni autoscuola in «Da richiamare»
// con un richiamo da oggi in poi. Si può rilanciare: prima toglie gli eventi di richiamo futuri
// della stessa autoscuola, quindi non crea doppioni. Non tocca il database, solo Google Calendar.
//
//   node --env-file=.env.local --import tsx scripts/richiami-in-calendario.ts            (prova: solo elenco)
//   node --env-file=.env.local --import tsx scripts/richiami-in-calendario.ts --esegui   (crea gli eventi)

import { and, eq, gte } from "drizzle-orm"
import { db } from "@/lib/db"
import { autoscuole, users } from "@/lib/db/schema"
import { groupIdsOf, visibleSede } from "@/lib/groups"
import { syncCallbackEvent } from "@/lib/google/callback-events"
import { storedFromWall, wallFromInstant, wallFromStored } from "@/lib/rome-time"
import type { CallbackContact } from "@/lib/callback"

const run = process.argv.includes("--esegui")

async function main() {
  const now = wallFromInstant(new Date())
  const rows = await db
    .select({
      id: autoscuole.id,
      name: autoscuole.name,
      followUpAt: autoscuole.followUpAt,
      contact: autoscuole.callbackContact,
      assignedTo: autoscuole.assignedTo,
      sales: users.name,
    })
    .from(autoscuole)
    .leftJoin(users, eq(users.id, autoscuole.assignedTo))
    .where(and(eq(autoscuole.stageId, "da_richiamare"), gte(autoscuole.followUpAt, storedFromWall(now)), visibleSede))

  console.log(`${rows.length} richiami futuri${run ? "" : " (prova: nessun evento creato)"}`)
  for (const r of rows) {
    const wall = wallFromStored(r.followUpAt!)
    console.log(`- ${wall.replace("T", " ")}  ${r.name}  → ${r.sales ?? "nessun sales"}`)
    if (!run || !r.assignedTo) continue
    await syncCallbackEvent(r.id, await groupIdsOf(r.id), wall, (r.contact || null) as CallbackContact | null, r.assignedTo)
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  }
)
