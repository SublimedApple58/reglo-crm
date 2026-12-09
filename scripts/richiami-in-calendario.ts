// Rimette su Google Calendar i richiami futuri già fissati (Gabriele, 9/12/2026).
// Dalle 5:46 del 9/12 alla correzione della sera «Prossimo richiamo» non creava l'evento.
//
// - Esclude le autoscuole che hanno ancora il vecchio evento «Follow-up con …» (richiami fissati
//   prima del 9/12, attività «scheduled» con il suo evento Google): altrimenti ne avrebbero due.
// - Per le altre guarda su Google se l'evento del richiamo c'è già (crmCallbackOf) e crea solo
//   quelli che mancano, con la stessa funzione dell'app (syncCallbackEvent). Si può rilanciare:
//   dopo l'esecuzione la prova deve dire «0 da creare».
// - Sulle autoscuole legge soltanto. Come l'app, il client Google aggiorna oauth_tokens quando
//   un token scade.
//
// La pagina /api/admin/richiami-in-calendario NON ha il filtro sui vecchi «Follow-up con …».
//
//   node --env-file=.env.local --import tsx scripts/richiami-in-calendario.ts            (prova: solo elenco)
//   node --env-file=.env.local --import tsx scripts/richiami-in-calendario.ts --esegui   (crea gli eventi che mancano)

import { and, eq, gte, sql } from "drizzle-orm"
import { db } from "@/lib/db"
import { autoscuole, users } from "@/lib/db/schema"
import { groupIdsOf, visibleSede } from "@/lib/groups"
import { getGoogleCalendarClient } from "@/lib/google/client"
import { syncCallbackEvent } from "@/lib/google/callback-events"
import { storedFromWall, wallFromInstant, wallFromStored } from "@/lib/rome-time"
import type { CallbackContact } from "@/lib/callback"

const run = process.argv.includes("--esegui")

type Calendar = NonNullable<Awaited<ReturnType<typeof getGoogleCalendarClient>>>

const clients = new Map<string, Calendar | null>()
async function calendarOf(userId: string) {
  if (!clients.has(userId)) clients.set(userId, await getGoogleCalendarClient(userId))
  return clients.get(userId)!
}

/** Eventi di richiamo ancora da venire di queste sedi, sul calendario dato. */
async function futureCallbackEvents(calendar: Calendar, autoscuolaIds: string[]) {
  let count = 0
  for (const id of autoscuolaIds) {
    const list = await calendar.events.list({
      calendarId: "primary",
      privateExtendedProperty: [`crmCallbackOf=${id}`],
      timeMin: new Date().toISOString(),
      singleEvents: true,
      maxResults: 20,
    })
    count += (list.data.items ?? []).length
  }
  return count
}

async function main() {
  const now = wallFromInstant(new Date())
  // Vecchio flusso: attività «Follow-up con …» ancora in programma, con il suo evento Google
  const oldEvent = sql<boolean>`EXISTS (
    SELECT 1 FROM activities x JOIN autoscuole g ON g.id = x.autoscuola_id
    WHERE (g.id = ${autoscuole.id} OR (${autoscuole.groupId} IS NOT NULL AND g.group_id = ${autoscuole.groupId}))
      AND x.title LIKE 'Follow-up con %' AND x.status = 'scheduled' AND x.calendar_event_id IS NOT NULL
      AND x.scheduled_at >= ${now}::timestamp
  )`
  const rows = await db
    .select({
      id: autoscuole.id,
      name: autoscuole.name,
      followUpAt: autoscuole.followUpAt,
      contact: autoscuole.callbackContact,
      assignedTo: autoscuole.assignedTo,
      sales: users.name,
      oldEvent,
    })
    .from(autoscuole)
    .leftJoin(users, eq(users.id, autoscuole.assignedTo))
    .where(and(eq(autoscuole.stageId, "da_richiamare"), gte(autoscuole.followUpAt, storedFromWall(now)), visibleSede))
    .orderBy(autoscuole.followUpAt)

  const label = (r: (typeof rows)[number]) =>
    `${wallFromStored(r.followUpAt!).replace("T", " ")}  ${r.name}  → ${r.sales ?? "nessun sales"}`
  const skipped = rows.filter((r) => r.oldEvent)
  const kept = rows.filter((r) => !r.oldEvent)

  console.log(`${rows.length} richiami futuri in «Da richiamare»${run ? "" : " (prova: nessun evento creato)"}`)
  console.log(`\n${skipped.length} esclusi, hanno già il vecchio evento «Follow-up con …»:`)
  for (const r of skipped) console.log(`- ${label(r)}`)
  console.log(`\n${kept.length} da rimettere in calendario:`)

  const count = { daCreare: 0, presenti: 0, doppioni: 0, senzaGoogle: 0, creati: 0, errori: 0 }
  for (const r of kept) {
    try {
      const calendar = r.assignedTo ? await calendarOf(r.assignedTo) : null
      if (!calendar) {
        count.senzaGoogle++
        console.log(`- ${label(r)}  [${r.assignedTo ? "Google non collegato" : "nessun sales"}]`)
        continue
      }
      const ids = await groupIdsOf(r.id)
      const before = await futureCallbackEvents(calendar, ids)
      if (before === 1) {
        count.presenti++
        console.log(`- ${label(r)}  [già in calendario]`)
      } else if (before > 1) {
        count.doppioni++
        console.log(`- ${label(r)}  [DOPPIONE: ${before} eventi]`)
      } else if (!run) {
        count.daCreare++
        console.log(`- ${label(r)}  [da creare]`)
      } else {
        const wall = wallFromStored(r.followUpAt!)
        await syncCallbackEvent(r.id, ids, wall, (r.contact || null) as CallbackContact | null, r.assignedTo!)
        // syncCallbackEvent non lancia mai: l'evento si conta solo se su Google c'è davvero
        const after = await futureCallbackEvents(calendar, ids)
        if (after === 1) {
          count.creati++
          console.log(`- ${label(r)}  [creato]`)
        } else {
          count.errori++
          console.log(`- ${label(r)}  [ERRORE: dopo la creazione gli eventi sono ${after}]`)
        }
      }
    } catch (e) {
      count.errori++
      console.log(`- ${label(r)}  [ERRORE Google: ${e instanceof Error ? e.message : String(e)}]`)
    }
  }

  console.log(
    `\n${run ? `${count.creati} creati` : `${count.daCreare} da creare`}, ${count.presenti} già in calendario, ` +
      `${count.doppioni} doppioni, ${count.senzaGoogle} senza Google, ${count.errori} errori`
  )
  return count.errori
}

main().then(
  (errors) => process.exit(errors ? 1 : 0),
  (e) => {
    console.error(e)
    process.exit(1)
  }
)
