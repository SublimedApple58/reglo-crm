"use server"

import { visibleSede } from "@/lib/groups"
import { revalidatePath } from "next/cache"
import { and, asc, desc, eq, gte, inArray, isNull, lte, notInArray, or, sql } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { ratesFor } from "@/lib/rates"
import { db } from "@/lib/db"
import { activities, autoscuole, focusOutcomes, userSettings, users } from "@/lib/db/schema"
import { getCalendarEvents, hasGoogleConnected } from "@/lib/actions/calendar"
import { updateAutoscuolaStage } from "@/lib/actions/autoscuole"
import { instantFromWall, storedFromWall, wallFromInstant, wallFromStored } from "@/lib/rome-time"
import { formatCity } from "@/lib/utils"
import { SCRIPT_ACTIVITY_TITLE } from "@/lib/script"
import {
  callSeconds,
  durationText,
  addDays,
  dayStreak,
  type FocusItem,
  focusTargets,
  isOutcome,
  mondayOf,
  OUTCOMES,
  type OutcomeId,
  type OutcomeRow,
  type QueueKind,
} from "@/lib/focus"

export type FocusTheme = "system" | "light" | "dark"
export type Person = { id: string; name: string; avatar: string | null; color: string }
export type FocusEvent = { id: string; title: string; start: string; demo: boolean }

export type FocusData = {
  me: Person
  items: FocusItem[]
  theme: FocusTheme
  dnd: boolean
  targets: ReturnType<typeof focusTargets>
  today: { calls: number; appts: number; points: number }
  /** Punti di oggi di tutto il team (venditori attivi). */
  board: (Person & { points: number })[]
  /** Lunedì–venerdì di questa settimana: obiettivo raggiunto. */
  week: boolean[]
  streak: number
  events: FocusEvent[]
}

async function me() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  return session.user
}

/** Venditori della Classifica: sales e sales+admin attivi. */
async function team(): Promise<Person[]> {
  return db
    .select({ id: users.id, name: users.name, avatar: users.avatar, color: users.color })
    .from(users)
    .where(and(eq(users.active, true), inArray(users.role, ["sales", "both"])))
    .orderBy(asc(users.name))
}

async function settingsOf(userId: string) {
  const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId))
  return row ?? null
}

/** Esiti dal giorno `fromDay` compreso, con l'ora italiana. */
async function outcomesSince(fromDay: string, userIds?: string[]): Promise<OutcomeRow[]> {
  const rows = await db
    .select({ userId: focusOutcomes.userId, outcome: focusOutcomes.outcome, points: focusOutcomes.points, createdAt: focusOutcomes.createdAt })
    .from(focusOutcomes)
    .where(
      and(
        gte(focusOutcomes.createdAt, instantFromWall(`${fromDay}T00:00`)),
        userIds ? inArray(focusOutcomes.userId, userIds) : undefined
      )
    )
  return rows.map((r) => ({ userId: r.userId, outcome: r.outcome, points: r.points, wall: wallFromInstant(r.createdAt) }))
}

// Righe scritte dal CRM: non sono «Dove eravate»
function isHandwritten(a: { type: string; title: string }) {
  if (a.type === "stage_change") return false
  if (a.type === "call" && (a.title === SCRIPT_ACTIVITY_TITLE || a.title.startsWith("Chiamata in Focus"))) return false
  return !(a.type === "note" && /^(Assegnazione cambiata|Richiamo programmato|Richiamo tolto)/.test(a.title))
}

type SchoolRow = {
  id: string
  name: string
  town: string
  address: string | null
  province: string
  phone: string | null
  email: string | null
  owner: string | null
  stageId: string
  followUpAt: Date | null
  callbackContact: string | null
}

const schoolFields = {
  id: autoscuole.id,
  name: autoscuole.name,
  town: autoscuole.town,
  address: autoscuole.address,
  province: autoscuole.province,
  phone: autoscuole.phone,
  email: autoscuole.email,
  owner: autoscuole.owner,
  stageId: autoscuole.stageId,
  followUpAt: autoscuole.followUpAt,
  callbackContact: autoscuole.callbackContact,
}

async function toItems(rows: SchoolRow[]): Promise<FocusItem[]> {
  const ids = rows.map((r) => r.id)
  const history = ids.length
    ? await db
        .select({ autoscuolaId: activities.autoscuolaId, type: activities.type, title: activities.title, body: activities.body })
        .from(activities)
        .where(inArray(activities.autoscuolaId, ids))
        .orderBy(desc(activities.createdAt))
    : []
  const notes = new Map<string, string>()
  for (const h of history) {
    if (notes.has(h.autoscuolaId) || !isHandwritten(h)) continue
    const text = (h.type === "note" && h.body ? h.body : h.body ? `${h.title}: ${h.body}` : h.title).replace(/\s+/g, " ").trim()
    notes.set(h.autoscuolaId, text.length > 220 ? `${text.slice(0, 219).trimEnd()}…` : text)
  }
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    place: formatCity(r),
    phone: r.phone,
    email: r.email,
    owner: r.owner?.trim() ? `Titolare: ${r.owner.trim()}` : null,
    kind: r.stageId as QueueKind,
    callbackWall: r.stageId === "da_richiamare" && r.followUpAt ? wallFromStored(r.followUpAt) : null,
    contact: r.callbackContact === "receptionist" ? "receptionist" : "titolare",
    // Senza una nota scritta non c'è un punto della situazione da mostrare (Gabriele)
    note: notes.get(r.id) ?? null,
  }))
}

/** Autoscuole già chiamate oggi in Focus (escluse dalla coda, salvo un richiamo fissato per più tardi). */
async function calledToday(userId: string, todayWall: string) {
  const rows = await db
    .selectDistinct({ id: focusOutcomes.autoscuolaId })
    .from(focusOutcomes)
    .where(and(eq(focusOutcomes.userId, userId), gte(focusOutcomes.createdAt, instantFromWall(`${todayWall.slice(0, 10)}T00:00`))))
  return rows.map((r) => r.id).filter((x): x is string => !!x)
}

/** Tutto quello che serve al Focus del venditore collegato. */
export async function getFocusData(): Promise<FocusData> {
  const user = await me()
  const nowWall = wallFromInstant(new Date())
  const today = nowWall.slice(0, 10)
  const endOfToday = storedFromWall(`${today}T23:59`)

  const [settings, people, called, googleConnected] = await Promise.all([
    settingsOf(user.id),
    team(),
    calledToday(user.id, nowWall),
    hasGoogleConnected(),
  ])
  const targets = focusTargets(settings?.calcGoal, settings?.calcDays, nowWall, (await ratesFor(nowWall.slice(0, 7))).params)

  // Richiami (fino a oggi), No show, Non risponde
  const priority = await db
    .select(schoolFields)
    .from(autoscuole)
    .where(
      and(
        eq(autoscuole.assignedTo, user.id),
        visibleSede,
        or(
          inArray(autoscuole.stageId, ["no_show", "non_risponde"]),
          and(eq(autoscuole.stageId, "da_richiamare"), or(isNull(autoscuole.followUpAt), lte(autoscuole.followUpAt, endOfToday)))
        )
      )
    )
  // Chiamate oggi: restano fuori, tranne i richiami fissati per dopo
  const recalled = (r: SchoolRow) =>
    r.stageId === "da_richiamare" && r.followUpAt && wallFromStored(r.followUpAt).slice(0, 10) === today
  const keep = priority.filter((r) => !called.includes(r.id) || recalled(r))
  const fresh = await db
    .select(schoolFields)
    .from(autoscuole)
    .where(
      and(
        eq(autoscuole.assignedTo, user.id),
        visibleSede,
        eq(autoscuole.stageId, "da_chiamare"),
        called.length ? notInArray(autoscuole.id, called) : undefined
      )
    )
    .orderBy(asc(autoscuole.createdAt), asc(autoscuole.id))
    .limit(Math.max(10, targets.dayCalls - keep.length))
  const items = await toItems([...keep, ...fresh])

  // Punti, appuntamenti e serie
  const monday = mondayOf(today)
  const rows = await outcomesSince(addDays(today, -60))
  const todayRows = rows.filter((r) => r.wall.slice(0, 10) === today)
  const mineToday = todayRows.filter((r) => r.userId === user.id)
  const perDay = (day: string) => rows.filter((r) => r.userId === user.id && r.outcome === "appuntamento" && r.wall.startsWith(day)).length

  const everyone = people.some((p) => p.id === user.id)
    ? people
    : [...people, { id: user.id, name: user.name ?? "", avatar: (user as { avatar?: string | null }).avatar ?? null, color: "#111111" }]

  let events: FocusEvent[] = []
  if (googleConnected) {
    const from = instantFromWall(`${today}T00:00`).toISOString()
    const to = instantFromWall(`${addDays(today, 1)}T00:00`).toISOString()
    events = (await getCalendarEvents(from, to))
      .filter((e) => !e.allDay && e.start && !e.autoFollowUp)
      .map((e) => ({
        id: e.id,
        title: e.title,
        start: wallFromInstant(new Date(e.start)),
        demo: e.kind === "demo" || e.kind === "post_demo" || /^(post )?demo\b/i.test(e.title),
      }))
  }

  const self = everyone.find((p) => p.id === user.id)!
  return {
    me: self,
    items,
    theme: (["system", "light", "dark"].includes(settings?.focusTheme ?? "") ? settings!.focusTheme : "dark") as FocusTheme,
    dnd: settings?.focusDnd ?? false,
    targets,
    today: {
      calls: mineToday.length,
      appts: mineToday.filter((r) => r.outcome === "appuntamento").length,
      points: mineToday.reduce((n, r) => n + r.points, 0),
    },
    board: everyone.map((p) => ({ ...p, points: todayRows.filter((r) => r.userId === p.id).reduce((n, r) => n + r.points, 0) })),
    week: [0, 1, 2, 3, 4].map((i) => perDay(addDays(monday, i)) >= targets.dayAppts),
    streak: dayStreak(rows, user.id, nowWall, targets.dayAppts, settings?.calcDays),
    events,
  }
}

/** Altri 10 nuovi contatti, quando la lista di oggi è finita. */
export async function getMoreFocusItems(exclude: string[]): Promise<FocusItem[]> {
  const user = await me()
  const called = await calledToday(user.id, wallFromInstant(new Date()))
  const skip = [...new Set([...exclude, ...called])].slice(0, 2000)
  const rows = await db
    .select(schoolFields)
    .from(autoscuole)
    .where(
      and(
        eq(autoscuole.assignedTo, user.id),
        visibleSede,
        inArray(autoscuole.stageId, ["da_chiamare", "non_risponde"]),
        skip.length ? notInArray(autoscuole.id, skip) : undefined
      )
    )
    .orderBy(asc(autoscuole.createdAt), asc(autoscuole.id))
    .limit(10)
  return toItems(rows)
}

/**
 * Registra l'esito di una chiamata in Focus: punti, riga di storico e stato.
 * Appuntamento e Da richiamare arrivano dopo «Crea evento» e «Conferma» (lo stato lo cambiano loro).
 * Appuntamento vuole la Demo appena creata: i punti restano legati a lei, una volta sola,
 * e se ne vanno quando la Demo viene eliminata (deleteCalendarEvent).
 */
export async function recordOutcome(autoscuolaId: string, outcome: OutcomeId, calendarEventId?: string, duration?: number) {
  const user = await me()
  if (!isOutcome(outcome)) throw new Error("Esito non valido")
  const [school] = await db
    .select({ id: autoscuole.id, stageId: autoscuole.stageId })
    .from(autoscuole)
    .where(eq(autoscuole.id, autoscuolaId))
  if (!school) throw new Error("Autoscuola non trovata")

  if (outcome === "appuntamento") {
    if (!calendarEventId) throw new Error("Manca la Demo")
    const [demo] = await db
      .select({ status: activities.status })
      .from(activities)
      .where(
        and(
          eq(activities.calendarEventId, calendarEventId),
          eq(activities.autoscuolaId, autoscuolaId),
          eq(activities.type, "meeting")
        )
      )
      .limit(1)
    if (!demo || demo.status === "cancelled") throw new Error("Demo non trovata")
    const [counted] = await db
      .select({ id: focusOutcomes.id })
      .from(focusOutcomes)
      .where(eq(focusOutcomes.calendarEventId, calendarEventId))
      .limit(1)
    if (counted) return { points: 0 }
  } else {
    calendarEventId = undefined
  }

  if (outcome === "non_interessato") await updateAutoscuolaStage(autoscuolaId, "non_interessato", { via: "focus" })
  // Non risponde resta in coda: un nuovo contatto passa a «Non risponde», gli altri restano dove sono
  if (outcome === "non_risponde" && school.stageId === "da_chiamare") await updateAutoscuolaStage(autoscuolaId, "non_risponde", { via: "focus" })

  const { label, points } = OUTCOMES[outcome]
  const seconds = callSeconds(duration)
  await db.insert(activities).values({
    autoscuolaId,
    userId: user.id,
    type: "call",
    title: `Chiamata in Focus: ${label}`,
    body: seconds === null ? null : `Durata: ${durationText(seconds)}`,
    status: "completed",
  })
  await db.insert(focusOutcomes).values({ userId: user.id, autoscuolaId, outcome, points, calendarEventId: calendarEventId ?? null, seconds })
  revalidatePath(`/autoscuola/${autoscuolaId}`)
  revalidatePath("/classifica")
  return { points }
}

/** Tema e Non disturbare del Focus (restano salvati). */
export async function saveFocusSettings(patch: { theme?: FocusTheme; dnd?: boolean }) {
  const user = await me()
  const set: Partial<typeof userSettings.$inferInsert> = { updatedAt: new Date() }
  if (patch.theme && ["system", "light", "dark"].includes(patch.theme)) set.focusTheme = patch.theme
  if (typeof patch.dnd === "boolean") set.focusDnd = patch.dnd
  await db
    .insert(userSettings)
    .values({ userId: user.id, ...set })
    .onConflictDoUpdate({ target: userSettings.userId, set })
}

/** Obiettivo e giorni del Calcolatore: da qui il Focus e la Classifica prendono gli obiettivi. */
export async function getCalcSettings() {
  const user = await me()
  const row = await settingsOf(user.id)
  return { goal: row?.calcGoal ?? null, days: row?.calcDays ?? null }
}

export async function saveCalcSettings(goal: number, days: string) {
  const user = await me()
  const clean = Math.min(Math.max(Math.round(goal), 0), 1_000_000)
  const set = { calcGoal: clean, calcDays: days.replace(/[^1-5]/g, "").slice(0, 5) || null, updatedAt: new Date() }
  await db
    .insert(userSettings)
    .values({ userId: user.id, ...set })
    .onConflictDoUpdate({ target: userSettings.userId, set })
}

export type LeaderboardWeek = {
  monday: string
  current: boolean
  people: Person[]
  rows: OutcomeRow[]
  /** Obiettivo di appuntamenti al giorno e alla settimana di ciascuno. */
  targets: Record<string, { day: number; week: number }>
  first: string | null
}

/** Esiti della settimana scelta e di quella prima, per la pagina Classifica. */
export async function getLeaderboard(monday?: string): Promise<LeaderboardWeek> {
  await me()
  const nowWall = wallFromInstant(new Date())
  const current = mondayOf(nowWall.slice(0, 10))
  const week = monday && /^\d{4}-\d{2}-\d{2}$/.test(monday) && monday <= current ? mondayOf(monday) : current
  const people = await team()
  const ids = people.map((p) => p.id)
  const all = await outcomesSince(addDays(week, -7), ids)
  const rows = all.filter((r) => r.wall.slice(0, 10) < addDays(week, 7))
  const settings = ids.length ? await db.select().from(userSettings).where(inArray(userSettings.userId, ids)) : []
  const { params } = await ratesFor(week.slice(0, 7))
  const targets = Object.fromEntries(
    people.map((p) => {
      const s = settings.find((x) => x.userId === p.id)
      const t = focusTargets(s?.calcGoal, s?.calcDays, `${week}T09:00`, params)
      return [p.id, { day: t.dayAppts, week: t.weekAppts }]
    })
  )
  const [firstRow] = await db
    .select({ first: sql<Date | null>`min(${focusOutcomes.createdAt})` })
    .from(focusOutcomes)
  return {
    monday: week,
    current: week === current,
    people,
    rows,
    targets,
    first: firstRow?.first ? mondayOf(wallFromInstant(new Date(firstRow.first)).slice(0, 10)) : null,
  }
}
