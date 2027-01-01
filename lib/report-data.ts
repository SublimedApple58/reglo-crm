import { and, asc, eq, inArray, sql } from "drizzle-orm"
import { addDays, slotsFor } from "@/lib/availability"
import { loadAvailability } from "@/lib/availability-data"
import { db } from "@/lib/db"
import { notifications, timeOff, users, weeklyReports, workChanges } from "@/lib/db/schema"
import { DEFAULT_MINUTES, isDemo, isDemoOutcome } from "@/lib/demo-outcome"
import { getGoogleCalendarClient } from "@/lib/google/client"
import { type Action, type CallbackDue, callbackWall, computeWeek, type Demo, type PersonWeek } from "@/lib/report"
import { instantFromWall, wallFromInstant } from "@/lib/rome-time"
import { SCRIPT_ACTIVITY_TITLE } from "@/lib/script"

// Dati del report settimanale (regole in lib/report.ts). Nessun controllo di accesso qui: lo fanno la pagina
// (lib/actions/report.ts, solo admin) e il cron (app/api/cron/report-settimanale).

/** Storico di tutte le autoscuole, anche di quelle nel cestino: le ore lavorate non spariscono eliminandole. */
export const ALL_ACTIVITIES = sql`(
  SELECT a.*, s.name school, s.assigned_to follower, s.closer FROM activities a JOIN autoscuole s ON s.id = a.autoscuola_id
  UNION ALL
  SELECT r.*, c.name, c.assigned_to, c.data->'autoscuole'->>'closer'
  FROM autoscuole_cestino c, jsonb_populate_recordset(NULL::activities, c.data->'activities') r
)`
const list = (values: string[]) => sql`(${sql.join(values.map((v) => sql`${v}`), sql`, `)})`

export async function reportPeople() {
  return db
    .select({ id: users.id, name: users.name, color: users.color, avatar: users.avatar })
    .from(users)
    .where(and(eq(users.active, true), eq(users.role, "sales")))
    .orderBy(asc(users.name))
}

type CalendarWeek = { ok: boolean; ids: Set<string>; meetings: { id: string; start: number; end: number }[] }

/** Settimana di un venditore su Google: a quali eventi partecipa e quali sono riunioni con un admin. */
async function calendarWeek(userId: string, from: Date, to: Date, admins: Set<string>): Promise<CalendarWeek> {
  const out: CalendarWeek = { ok: false, ids: new Set(), meetings: [] }
  try {
    const calendar = await getGoogleCalendarClient(userId)
    if (!calendar) return out
    const res = await calendar.events.list({
      calendarId: "primary",
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 1000,
    })
    out.ok = true
    for (const e of res.data.items ?? []) {
      if (!e.id || !e.start?.dateTime || !e.end?.dateTime || e.status === "cancelled") continue
      if (e.attendees?.some((a) => a.self && a.responseStatus === "declined")) continue
      out.ids.add(e.id)
      const mark = e.extendedProperties?.private
      if (e.transparency === "transparent" || mark?.crmFollowUpOf || mark?.crmCallbackOf) continue
      const withAdmin =
        admins.has(e.organizer?.email?.toLowerCase() ?? "") ||
        e.attendees?.some((a) => admins.has(a.email?.toLowerCase() ?? "") && a.responseStatus !== "declined")
      if (withAdmin) out.meetings.push({ id: e.id, start: Date.parse(e.start.dateTime), end: Date.parse(e.end.dateTime) })
    }
  } catch (e) {
    console.error("Calendario non letto per il report", userId, e instanceof Error ? e.message : "errore")
    out.ok = false
  }
  return out
}

/** Calcola la settimana (lunedì «YYYY-MM-DD») per questi venditori. */
export async function buildWeek(week: string, ids: string[]): Promise<PersonWeek[]> {
  if (!ids.length) return []
  const from = instantFromWall(`${week}T00:00`)
  const to = instantFromWall(`${addDays(week, 7)}T00:00`)
  const minute = (ms: number) => (ms - from.getTime()) / 60_000
  const between = (column: string) => sql`${sql.raw(column)} >= ${from.toISOString()}::timestamp AND ${sql.raw(column)} < ${to.toISOString()}::timestamp`
  const ms = (column: string, as: string) => sql.raw(`(extract(epoch FROM ${column}) * 1000)::float8 AS ${as}`)

  const [acts, calls, demos, recalls, availability, leave, changes, admins] = await Promise.all([
    db.execute<{ user_id: string; id: string; school: string; type: string; title: string; body: string | null; source: string | null; at: number }>(sql`
      SELECT a.user_id, a.autoscuola_id id, a.school, a.type, a.title, a.body, a.source, ${ms("a.created_at", "at")}
      FROM ${ALL_ACTIVITIES} a WHERE a.user_id IN ${list(ids)} AND ${between("a.created_at")} ORDER BY a.created_at`),
    db.execute<{ user_id: string; id: string; school: string | null; seconds: number | null; at: number }>(sql`
      SELECT f.user_id, f.autoscuola_id id, coalesce(s.name, c.name) school, f.seconds, ${ms("f.created_at", "at")}
      FROM focus_outcomes f LEFT JOIN autoscuole s ON s.id = f.autoscuola_id LEFT JOIN autoscuole_cestino c ON c.id = f.autoscuola_id
      WHERE f.user_id IN ${list(ids)} AND ${between("f.created_at")}`),
    db.execute<{
      id: string; school: string; title: string; status: string; event: string; user_id: string; follower: string | null; closer: string | null
      planned: number | null; outcome: string | null; minutes: number | null; at: number
    }>(sql`
      SELECT a.autoscuola_id id, a.school, a.title, a.status, a.calendar_event_id event, a.user_id, a.follower, a.closer, a.planned_minutes planned,
        CASE WHEN a.outcome_for = a.scheduled_at THEN a.outcome END outcome, a.outcome_minutes minutes, ${ms("a.scheduled_at", "at")}
      FROM ${ALL_ACTIVITIES} a
      WHERE a.type = 'meeting' AND a.calendar_event_id IS NOT NULL AND a.title NOT ILIKE 'follow-up%' AND ${between("a.scheduled_at")}`),
    db.execute<{ id: string; school: string; user_id: string; text: string; at: number }>(sql`
      SELECT a.autoscuola_id id, a.school, a.user_id, a.title || E'\n' || coalesce(a.body, '') AS text, ${ms("a.created_at", "at")}
      FROM ${ALL_ACTIVITIES} a
      WHERE a.created_at > ${from.toISOString()}::timestamp - interval '1 year' AND a.created_at < ${to.toISOString()}::timestamp
        AND (a.title LIKE 'Richiamo %' OR a.body LIKE '%Richiamo programmato%') ORDER BY a.created_at`),
    loadAvailability(ids, "work"),
    db.select({ userId: timeOff.userId, day: timeOff.day }).from(timeOff).where(inArray(timeOff.userId, ids)),
    db
      .select()
      .from(workChanges)
      .where(and(inArray(workChanges.userId, ids), sql`${workChanges.createdAt} >= ${from.toISOString()}::timestamp AND ${workChanges.createdAt} < ${to.toISOString()}::timestamp`)),
    db.select({ email: users.email }).from(users).where(and(eq(users.active, true), inArray(users.role, ["admin", "both"]))),
  ])

  // Richiami che scadono in questa settimana e non sono stati spostati o tolti prima
  const due = recalls.rows.flatMap((r, i) => {
    if (!ids.includes(r.user_id)) return []
    const wall = callbackWall(r.text, wallFromInstant(new Date(r.at)))
    if (!wall || wall < `${week}T00:00` || wall >= `${addDays(week, 7)}T00:00`) return []
    const at = instantFromWall(wall).getTime()
    const replaced = recalls.rows.slice(i + 1).some((n) => n.id === r.id && n.at < at)
    return replaced || at < r.at ? [] : [{ ...r, due: at }]
  })
  const dueIds = [...new Set(due.map((d) => d.id))]
  const touched = dueIds.length
    ? (
        await db.execute<{ id: string; at: number; settles: boolean }>(sql`
          SELECT a.autoscuola_id id, (a.type = 'stage_change' OR a.title = 'Assegnazione cambiata') settles, ${ms("a.created_at", "at")} FROM ${ALL_ACTIVITIES} a
          WHERE a.autoscuola_id IN ${list(dueIds)} AND coalesce(a.source, '') NOT IN ('automatico', 'prenotazione', 'territorio')
            AND a.created_at >= to_timestamp(${Math.min(...due.map((d) => d.at)) / 1000}) AT TIME ZONE 'UTC'`)
      ).rows
    : []

  const adminEmails = new Set(admins.map((a) => a.email.toLowerCase()))
  const calendars = new Map(await Promise.all(ids.map(async (id) => [id, await calendarWeek(id, from, to, adminEmails)] as const)))
  const linked = new Set(demos.rows.map((d) => d.event))

  /** Chi c'era: chi ha l'evento in calendario; se nessuno, chi segue la chiusura o l'autoscuola. */
  const present = (d: (typeof demos.rows)[number]) => {
    const people = ids.filter((id) => calendars.get(id)!.ids.has(d.event))
    return people.length ? people : [d.closer ?? d.follower ?? d.user_id]
  }

  return ids.map((userId) => {
    const mine = acts.rows.filter((a) => a.user_id === userId)
    const focus = calls.rows.filter((c) => c.user_id === userId)
    const actions: Action[] = focus.map((c) => ({ at: minute(c.at), kind: "calls", seconds: c.seconds, name: c.school ?? undefined, id: c.id }))
    for (const a of mine) {
      if (a.source === "automatico" || a.source === "prenotazione" || a.source === "focus") continue
      if (a.title.startsWith("Chiamata in Focus")) {
        // Di norma c'è già tra gli esiti; eliminando la demo l'esito sparisce, ma la telefonata è stata fatta
        if (focus.some((c) => c.id === a.id && Math.abs(c.at - a.at) < 10_000)) continue
        const m = a.body?.match(/^Durata: (\d+) (min|sec)/)
        actions.push({ at: minute(a.at), kind: "calls", seconds: m ? Number(m[1]) * (m[2] === "min" ? 60 : 1) : null, name: a.school, id: a.id })
        continue
      }
      actions.push({ at: minute(a.at), kind: a.type === "call" ? "calls" : "admin", seconds: null, name: a.school, id: a.id })
    }

    const attended = demos.rows.filter((d) => d.status !== "cancelled" && present(d).includes(userId))
    const moved = (stage: string) => new Set(mine.filter((a) => a.type === "stage_change" && a.body?.split("\n")[0].endsWith(`→ ${stage}`)).map((a) => a.id)).size
    const callbacks: CallbackDue[] = due
      .filter((d, i) => d.user_id === userId && due.findIndex((x) => x.id === d.id && x.due === d.due) === i)
      .map((d) => {
        const endOfDay = instantFromWall(`${addDays(wallFromInstant(new Date(d.due)).slice(0, 10), 1)}T00:00`).getTime()
        // Fatto: qualcosa sull'autoscuola entro la giornata, ma non nella stessa chiamata in cui l'ha fissato.
        // Cambiata di stato o passata a un collega subito dopo: il richiamo non tocca più a chi l'aveva fissato
        const done = touched.some((t) => t.id === d.id && t.at > d.at + (t.settles ? 1_000 : 10 * 60_000) && t.at < endOfDay)
        return { id: d.id, name: d.school, at: minute(d.due), done }
      })
    const calendar = calendars.get(userId)!

    return computeWeek({
      userId,
      week,
      now: minute(Date.now()),
      actions,
      demos: attended.map(
        (d): Demo => ({
          id: d.id,
          name: d.school,
          at: minute(d.at),
          planned: d.planned ?? DEFAULT_MINUTES,
          outcome: isDemoOutcome(d.outcome) ? d.outcome : null,
          minutes: d.minutes,
        })
      ),
      meetings: calendar.meetings.filter((m) => !linked.has(m.id)).map((m) => ({ start: minute(m.start), end: minute(m.end) })),
      availability: availability[userId],
      changes: changes
        .filter((c) => c.userId === userId)
        .map((c) => ({ at: minute(c.createdAt.getTime()), before: slotsFor(c.before, week), after: slotsFor(c.after, week) })),
      leave: leave.filter((l) => l.userId === userId).map((l) => l.day),
      callbacks,
      results: {
        calls: focus.length + mine.filter((a) => a.type === "call" && a.title !== SCRIPT_ACTIVITY_TITLE && !a.title.startsWith("Chiamata in Focus")).length,
        appointments: mine.filter((a) => a.type === "meeting" && a.source !== "prenotazione" && isDemo(a.title)).length,
        demos: attended.filter((d) => d.outcome === "fatta").length,
        noShow: attended.filter((d) => d.outcome === "no_show").length,
        contracts: moved("Contratto inviato"),
        customers: moved("Cliente"),
      },
      calendar: calendar.ok,
    })
  })
}

/** Chiude la settimana: salva il report e avvisa gli admin. Rifarlo non cambia niente. */
export async function closeWeek(week: string) {
  const people = await reportPeople()
  const closed = await db.select({ userId: weeklyReports.userId }).from(weeklyReports).where(eq(weeklyReports.week, week))
  const missing = people.filter((p) => !closed.some((c) => c.userId === p.id))
  if (!missing.length) return 0
  const rows = await buildWeek(week, missing.map((p) => p.id))
  const saved = await db
    .insert(weeklyReports)
    .values(rows.map((data) => ({ week, userId: data.userId, data })))
    .onConflictDoNothing()
    .returning({ userId: weeklyReports.userId })
  if (saved.length && !closed.length) {
    const admins = await db.select({ id: users.id }).from(users).where(and(eq(users.active, true), inArray(users.role, ["admin", "both"])))
    if (admins.length) await db.insert(notifications).values(admins.map((a) => ({ userId: a.id, kind: "report", data: { week }, status: "info" })))
  }
  return saved.length
}
