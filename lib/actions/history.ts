"use server"

import { and, desc, eq, ilike, inArray, like, lt, or, type SQL } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { activities, autoscuole, regionAssignmentLog, users } from "@/lib/db/schema"
import { kindOf, sourceOf, SOURCES, splitBody, type HistoryKind } from "@/lib/history"

// Storico della Pipeline (Gabriele, 10/12/2026): tutti gli spostamenti di tutte le autoscuole, visibili
// a tutto il team. Righe dallo storico delle schede (stato, assegnazione, richiamo) e dai cambi di regione.

export type HistoryRow = {
  key: string
  at: string
  userId: string | null
  kind: HistoryKind
  autoscuola: { id: string; name: string } | null
  /** «Da chiamare → Appuntamento», «Aurora → Gabriele», «Richiamo programmato: …», «Lazio: … → …». */
  head: string
  rest: string[]
  source: string | null
}

const PAGE = 60

export async function getHistory(opts: { before?: string; userId?: string; search?: string } = {}): Promise<HistoryRow[]> {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  const before = opts.before ? new Date(opts.before) : null
  const search = opts.search?.trim()
  const moves = or(
    eq(activities.type, "stage_change"),
    eq(activities.title, "Assegnazione cambiata"),
    like(activities.title, "Richiamo programmato%"),
    like(activities.title, "Richiamo tolto%")
  )
  const where: (SQL | undefined)[] = [
    moves,
    before ? lt(activities.createdAt, before) : undefined,
    opts.userId ? eq(activities.userId, opts.userId) : undefined,
    search ? ilike(autoscuole.name, `%${search.replace(/[%_]/g, "")}%`) : undefined,
  ]
  const rows = await db
    .select({
      id: activities.id,
      at: activities.createdAt,
      userId: activities.userId,
      title: activities.title,
      body: activities.body,
      source: activities.source,
      autoscuolaId: activities.autoscuolaId,
      autoscuolaName: autoscuole.name,
    })
    .from(activities)
    .innerJoin(autoscuole, eq(activities.autoscuolaId, autoscuole.id))
    .where(and(...where))
    .orderBy(desc(activities.createdAt))
    .limit(PAGE)

  const out: HistoryRow[] = rows.map((r) => {
    const kind = kindOf(r.title)
    // I richiami che non cambiano stato hanno tutto nel titolo
    const { head, rest } = r.title.startsWith("Richiamo") ? { head: r.title, rest: [] } : splitBody(r.body)
    const source = sourceOf(r)
    return {
      key: `a${r.id}`,
      at: r.at.toISOString(),
      userId: r.userId,
      kind,
      autoscuola: { id: r.autoscuolaId, name: r.autoscuolaName },
      head: head || r.title,
      rest,
      source: source ? SOURCES[source] : null,
    }
  })

  // Cambi di regione (Assegnazioni): una riga per regione, niente ricerca per autoscuola
  if (!search) {
    const regions = await db
      .select()
      .from(regionAssignmentLog)
      .where(
        and(
          before ? lt(regionAssignmentLog.createdAt, before) : undefined,
          opts.userId ? eq(regionAssignmentLog.changedBy, opts.userId) : undefined
        )
      )
      .orderBy(desc(regionAssignmentLog.createdAt))
      .limit(PAGE)
    const ids = [...new Set(regions.flatMap((r) => [r.fromUserId, r.toUserId]).filter((x): x is string => !!x))]
    const names = new Map(
      ids.length ? (await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids))).map((u) => [u.id, u.name]) : []
    )
    for (const r of regions) {
      const n = Object.keys(r.previous ?? {}).length
      out.push({
        key: `r${r.id}`,
        at: r.createdAt.toISOString(),
        userId: r.changedBy,
        kind: "regione",
        autoscuola: null,
        head: `${r.region}: ${(r.fromUserId && names.get(r.fromUserId)) || "Nessuno"} → ${(r.toUserId && names.get(r.toUserId)) || "Nessuno"}`,
        rest: [n === 1 ? "1 autoscuola spostata" : `${n} autoscuole spostate`],
        source: SOURCES.territorio,
      })
    }
  }

  out.sort((a, b) => (a.at < b.at ? 1 : -1))
  return out.slice(0, PAGE)
}
