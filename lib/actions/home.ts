"use server"

import { visibleSede } from "@/lib/groups"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { activities, autoscuole, homeDone } from "@/lib/db/schema"
import { getCalendarEvents } from "@/lib/actions/calendar"
import { addMinutes, instantFromWall, storedFromWall, wallFromInstant } from "@/lib/rome-time"
import { trialDaysLeft } from "@/lib/stage-rules"
import { type AgendaEvent, type AgendaKind, type QueueCounts, TRIAL_SOON_DAYS } from "@/lib/home"
import { getPendingDemos, type PendingDemo } from "@/lib/actions/demo-outcome"
import { SCRIPT_ACTIVITY_TITLE } from "@/lib/script"

export type HomeTodo = { id: string; autoscuolaId: string; name: string; why: string; when: string; whenWall?: string }
export type HomeData = {
  agenda: AgendaEvent[]
  /** Demo e incontri finiti di cui manca l'esito (lib/demo-outcome.ts). */
  pending: PendingDemo[]
  confirm: HomeTodo[]
  postDemo: (HomeTodo & { sinceWall: string | null })[]
  trials: (HomeTodo & { left: number })[]
  queue: QueueCounts
  googleConnected: boolean
  /** Righe segnate come fatte oggi (tabella home_done). */
  done: string[]
}

function kindOf(kind: string | null, title: string): AgendaKind {
  if (kind === "demo" || /^demo\b/i.test(title)) return "demo"
  if (kind === "post_demo" || /^post demo\b/i.test(title)) return "call"
  return "other"
}

const short = (text: string, max = 90) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

/** Tutto quello che serve alla Home del venditore collegato (sezione 9 delle specifiche). */
export async function getHomeData(googleConnected: boolean): Promise<HomeData> {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const me = session.user.id

  const nowWall = wallFromInstant(new Date())
  const today = nowWall.slice(0, 10)
  const from = instantFromWall(`${today}T00:00`).toISOString()
  const to = instantFromWall(`${addMinutes(`${today}T00:00`, 24 * 60).slice(0, 10)}T00:00`).toISOString()

  const [pending, events, mine] = await Promise.all([
    getPendingDemos(),
    googleConnected ? getCalendarEvents(from, to) : Promise.resolve([]),
    db
      .select({
        id: autoscuole.id,
        name: autoscuole.name,
        owner: autoscuole.owner,
        stageId: autoscuole.stageId,
        followUpAt: autoscuole.followUpAt,
        trialStartAt: autoscuole.trialStartAt,
        trialDays: autoscuole.trialDays,
      })
      .from(autoscuole)
      .where(
        and(
          eq(autoscuole.assignedTo, me),
          visibleSede,
          inArray(autoscuole.stageId, ["post_demo", "in_prova", "no_show", "da_richiamare", "non_risponde"])
        )
      ),
  ])

  // Agenda: eventi con orario, senza i follow up (stanno in «Conferma le demo di domani»)
  const timed = events.filter((e) => !e.allDay && e.start)
  const agenda: AgendaEvent[] = timed
    .filter((e) => !e.autoFollowUp)
    .map((e) => ({
      id: e.id,
      title: e.title,
      start: wallFromInstant(new Date(e.start)),
      end: wallFromInstant(new Date(e.end)),
      kind: kindOf(e.kind, e.title),
      meet: !!e.meetLink,
    }))

  // Conferma le demo di domani: i follow up automatici di oggi
  const followUps = timed.filter((e) => e.autoFollowUp)
  const followIds = followUps.map((e) => e.followUpAutoscuolaId ?? e.autoscuola?.id).filter((x): x is string => !!x)
  const linked = followIds.length
    ? await db
        .select({ id: autoscuole.id, name: autoscuole.name, owner: autoscuole.owner })
        .from(autoscuole)
        .where(inArray(autoscuole.id, followIds))
    : []
  const byId = new Map(linked.map((a) => [a.id, a]))
  const confirm: HomeTodo[] = followUps.flatMap((e) => {
    const school = byId.get(e.followUpAutoscuolaId ?? e.autoscuola?.id ?? "")
    if (!school) return []
    const demo = addMinutes(wallFromInstant(new Date(e.start)), 24 * 60)
    return [
      {
        id: `conf:${e.id}`,
        autoscuolaId: school.id,
        name: school.name,
        why: `Follow up: chiama ${school.owner?.trim() || "il titolare"} per confermare`,
        when: `Demo ${demo.slice(11, 16)}`,
        whenWall: wallFromInstant(new Date(e.start)),
      },
    ]
  })

  // Post demo: da quando ci sono e l'ultima nota scritta a mano
  const post = mine.filter((a) => a.stageId === "post_demo")
  const postIds = post.map((a) => a.id)
  const history = postIds.length
    ? await db
        .select({
          autoscuolaId: activities.autoscuolaId,
          type: activities.type,
          title: activities.title,
          body: activities.body,
          createdAt: activities.createdAt,
        })
        .from(activities)
        .where(inArray(activities.autoscuolaId, postIds))
        .orderBy(desc(activities.createdAt))
    : []
  const postDemo = post.map((a) => {
    const rows = history.filter((h) => h.autoscuolaId === a.id)
    const entered = rows.find((h) => h.type === "stage_change" && /(Post demo|post_demo)\s*$/m.test(h.body?.split("\n")[0] ?? ""))
    const note = rows.find(
      (h) =>
        h.type !== "stage_change" &&
        !(h.type === "call" && h.title === SCRIPT_ACTIVITY_TITLE) &&
        !(h.type === "note" && /^(Assegnazione cambiata|Richiamo programmato|Richiamo tolto)/.test(h.title))
    )
    const text = note ? (note.type === "note" && note.body ? note.body : note.title) : ""
    return {
      id: `post:${a.id}`,
      autoscuolaId: a.id,
      name: a.name,
      why: text ? short(text.replace(/\s+/g, " ")) : "Nessuna nota dopo la demo",
      when: "",
      sinceWall: entered ? wallFromInstant(entered.createdAt) : null,
    }
  })

  // Prove in scadenza: entro TRIAL_SOON_DAYS giorni o già scadute
  const trials = mine
    .filter((a) => a.stageId === "in_prova" && a.trialStartAt)
    .map((a) => ({ a, left: trialDaysLeft(a.trialStartAt!, a.trialDays) }))
    .filter(({ left }) => left <= TRIAL_SOON_DAYS)
    .sort((x, y) => x.left - y.left)
    .map(({ a, left }) => ({ id: `prova:${a.id}`, autoscuolaId: a.id, name: a.name, why: "", when: "", left }))

  // Coda di Focus: richiami a orario, No show, Da richiamare, Non risponde, Da chiamare
  const [{ daChiamare }] = await db
    .select({ daChiamare: sql<number>`count(*)::int` })
    .from(autoscuole)
    .where(and(eq(autoscuole.assignedTo, me), eq(autoscuole.stageId, "da_chiamare"), visibleSede))
  const endOfToday = storedFromWall(`${today}T23:59`)
  const recall = mine.filter((a) => a.stageId === "da_richiamare")
  const timedRecall = recall.filter((a) => a.followUpAt && a.followUpAt <= endOfToday).length
  const queue: QueueCounts = {
    richiami: timedRecall,
    noShow: mine.filter((a) => a.stageId === "no_show").length,
    daRichiamare: recall.length - timedRecall,
    nonRisponde: mine.filter((a) => a.stageId === "non_risponde").length,
    daChiamare,
  }

  const doneRows = await db
    .select({ itemId: homeDone.itemId })
    .from(homeDone)
    .where(and(eq(homeDone.userId, me), eq(homeDone.day, today)))

  return { agenda, pending, confirm, postDemo, trials, queue, googleConnected, done: doneRows.map((r) => r.itemId) }
}

/** Segna o toglie il cerchio «fatto» di una riga della Home, per oggi (ora italiana). */
export async function setHomeDone(itemId: string, done: boolean) {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const day = wallFromInstant(new Date()).slice(0, 10)
  const id = itemId.slice(0, 200)
  if (done) {
    await db.insert(homeDone).values({ userId: session.user.id, day, itemId: id }).onConflictDoNothing()
  } else {
    await db
      .delete(homeDone)
      .where(and(eq(homeDone.userId, session.user.id), eq(homeDone.day, day), eq(homeDone.itemId, id)))
  }
}
