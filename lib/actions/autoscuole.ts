"use server"

import { isSource, type Source } from "@/lib/history"
import { db } from "@/lib/db"
import { autoscuole, pipelineStages, activities, users, autoscuoleCestino, salesTerritories } from "@/lib/db/schema"
import { eq, and, ilike, or, desc, asc, sql, inArray } from "drizzle-orm"
import { getStage, MONTHS_IT, PROVINCE_NAMES, REGIONI_PROVINCE, regionOfProvince, STAGES, stageChangeText, TRIAL_DAYS } from "@/lib/constants"
import { clampTrialDays, isValidReason, recontactDay, STAGE_PROMPTS } from "@/lib/stage-rules"
import { storedFromWall, toWall, wallFromInstant, wallFromStored, wallLabel } from "@/lib/rome-time"
import { CALLBACK_CONTACTS, type CallbackContact, isCallbackContact } from "@/lib/callback"
import { ASK_DAYS } from "@/lib/demo-outcome"
import { auth } from "@/lib/auth"
import { revalidatePath } from "next/cache"
import { restoreStatements, trashStatements } from "@/lib/trash"
import { groupIdsOf, visibleSede } from "@/lib/groups"
import { removeCallbackEvents, syncCallbackEvent } from "@/lib/google/callback-events"

export async function getAutoscuole(filters?: {
  stageId?: string
  province?: string
  assignedTo?: string
  search?: string
}) {
  const conditions = []

  if (filters?.stageId) {
    conditions.push(eq(autoscuole.stageId, filters.stageId))
  }
  if (filters?.province) {
    conditions.push(eq(autoscuole.province, filters.province))
  }
  if (filters?.assignedTo) {
    conditions.push(eq(autoscuole.assignedTo, filters.assignedTo))
  }
  if (filters?.search) {
    conditions.push(
      or(
        ilike(autoscuole.name, `%${filters.search}%`),
        ilike(autoscuole.town, `%${filters.search}%`)
      )
    )
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined

  return db
    .select({
      autoscuola: autoscuole,
      stage: pipelineStages,
      salesUser: users,
    })
    .from(autoscuole)
    .innerJoin(pipelineStages, eq(autoscuole.stageId, pipelineStages.id))
    .leftJoin(users, eq(autoscuole.assignedTo, users.id))
    .where(where)
    .orderBy(asc(autoscuole.name))
}

export async function getAutoscuola(id: string) {
  const [result] = await db
    .select({
      autoscuola: autoscuole,
      stage: pipelineStages,
      salesUser: users,
    })
    .from(autoscuole)
    .innerJoin(pipelineStages, eq(autoscuole.stageId, pipelineStages.id))
    .leftJoin(users, eq(autoscuole.assignedTo, users.id))
    .where(eq(autoscuole.id, id))
    .limit(1)

  return result
}

export async function updateAutoscuolaStage(
  id: string,
  stageId: string,
  opts?: { lostReason?: string; trialDays?: number; recontactMonth?: number; via?: Source }
) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")
  if (!STAGES.some((s) => s.id === stageId)) throw new Error("Stato non valido")

  const [current] = await db
    .select({ stageId: autoscuole.stageId })
    .from(autoscuole)
    .where(eq(autoscuole.id, id))
  if (!current) throw new Error("Autoscuola non trovata")
  const prompt = STAGE_PROMPTS[stageId]
  // Con una finestra (motivo, durata, mese) si può confermare anche restando nello stesso stato
  if (current.stageId === stageId && !prompt) return

  const update: Partial<typeof autoscuole.$inferInsert> = { stageId }
  let detail = ""

  const reason = opts?.lostReason?.trim()
  if (prompt?.kind === "reason") {
    if (!isValidReason(stageId, reason)) throw new Error(`Il motivo è obbligatorio per «${getStage(stageId).label}»`)
    update.lostReason = reason
    detail = `\nMotivo: ${reason}`
  } else if (current.stageId === "non_chiuso" || current.stageId === "non_valido") {
    // Uscendo da Non chiuso o Non valido il motivo si azzera; la storia resta nell'attività
    update.lostReason = null
  }

  // La prova riparte da oggi a ogni ingresso in «In prova», con la durata scelta
  if (stageId === "in_prova") {
    const days = clampTrialDays(opts?.trialDays ?? TRIAL_DAYS)
    update.trialStartAt = new Date()
    update.trialDays = days
    detail = `\nProva di ${days} giorni`
  }

  if (prompt?.kind === "month") {
    const month = opts?.recontactMonth
    if (month == null || !Number.isInteger(month) || month < 0 || month > 11) {
      throw new Error("Il mese di ricontatto è obbligatorio")
    }
    const day = recontactDay(month, wallFromInstant(new Date()).slice(0, 10))
    update.recontactAt = new Date(`${day}T00:00:00.000Z`)
    detail = `\nDa risentire a ${MONTHS_IT[month]}`
  } else if (current.stageId === "da_risentire") {
    update.recontactAt = null
  }

  // Sedi unite: lo stato (e i suoi dati) cambia per tutto il gruppo; la voce di storico resta su questa sede
  const ids = await groupIdsOf(id)
  await db.update(autoscuole).set(update).where(inArray(autoscuole.id, ids))
  // Uscendo da «Da richiamare» l'evento del richiamo ancora da venire non serve più
  if (current.stageId === "da_richiamare" && stageId !== "da_richiamare") await removeCallbackEvents(ids, [session.user.id])

  // Spostarla in No show dice già com'è andata la demo: non si richiede l'esito (lib/actions/demo-outcome.ts)
  if (stageId === "no_show") {
    await db
      .update(activities)
      .set({ outcome: "no_show", outcomeMinutes: null, outcomeFor: sql`scheduled_at`, outcomeAt: new Date(), outcomeBy: session.user.id })
      .where(
        and(
          inArray(activities.autoscuolaId, ids),
          eq(activities.type, "meeting"),
          eq(activities.status, "scheduled"),
          ilike(activities.title, "demo%"),
          sql`scheduled_at BETWEEN (now() AT TIME ZONE 'UTC') - ${`${ASK_DAYS} days`}::interval AND (now() AT TIME ZONE 'UTC')`,
          sql`(outcome IS NULL OR outcome_for IS DISTINCT FROM scheduled_at)`
        )
      )
  }

  await db.insert(activities).values({
    autoscuolaId: id,
    userId: session.user.id,
    type: "stage_change",
    title: "Stato cambiato",
    body: stageChangeText(current.stageId, stageId) + detail,
    source: isSource(opts?.via) ? opts.via : null,
  })

  revalidatePath("/pipeline")
  for (const s of ids) revalidatePath(`/autoscuola/${s}`)
}

export async function updateAutoscuola(
  id: string,
  data: Partial<{
    name: string
    owner: string
    phone: string
    email: string
    notes: string
    address: string
    assignedTo: string | null
    interesseQuiz: boolean | null
    interesseRinnovo: boolean | null
    setter: string | null
    closer: string | null
    trialStartAt: Date | null
  }>
) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  // Solo gli admin decidono a chi è assegnata un'autoscuola
  if ("assignedTo" in data) await requireAdmin()

  // Venditore e inizio prova valgono per tutte le sedi unite, il resto solo per questa
  const { assignedTo, trialStartAt, ...own } = data
  const shared: Partial<typeof autoscuole.$inferInsert> = {}
  if ("assignedTo" in data) shared.assignedTo = assignedTo
  if ("trialStartAt" in data) shared.trialStartAt = trialStartAt
  if (Object.keys(own).length) await db.update(autoscuole).set(own).where(eq(autoscuole.id, id))
  if (Object.keys(shared).length) await db.update(autoscuole).set(shared).where(inArray(autoscuole.id, await groupIdsOf(id)))

  revalidatePath(`/autoscuola/${id}`)
  revalidatePath("/pipeline")
  revalidatePath("/admin/assegnazioni")
}

export async function updateAutoscuolaInfo(id: string, info: Record<string, string>) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  await db.update(autoscuole).set({ info }).where(eq(autoscuole.id, id))
  revalidatePath(`/autoscuola/${id}`)
}

export async function createAutoscuola(data: {
  name: string
  owner?: string
  province: string
  town: string
  phone?: string
  email?: string
  stageId: string
  assignedTo?: string
}) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  // Una provincia sconosciuta non appartiene a nessuna regione: l'autoscuola resterebbe fuori da Assegnazioni
  data = { ...data, province: data.province.trim().toUpperCase() }
  if (!PROVINCE_NAMES[data.province]) throw new Error("Provincia non riconosciuta")

  const id = `as_${Date.now()}`

  // Auto-assign: check if the province belongs to a region assigned to a sales
  let assignedTo = data.assignedTo ?? null
  if (!assignedTo) {
    const allTerritories = await db.select().from(salesTerritories)
    for (const t of allTerritories) {
      const provinces = REGIONI_PROVINCE[t.region] ?? []
      if (provinces.includes(data.province)) {
        assignedTo = t.userId
        break
      }
    }
  }

  await db.insert(autoscuole).values({
    id,
    ...data,
    assignedTo,
    pipelineValue: 0,
    students: 0,
    lastContact: 0,
  })

  revalidatePath("/pipeline")
  return id
}

export async function getActivities(autoscuolaId: string) {
  return db
    .select({
      activity: activities,
      user: users,
    })
    .from(activities)
    .innerJoin(users, eq(activities.userId, users.id))
    .where(inArray(activities.autoscuolaId, await groupIdsOf(autoscuolaId)))
    .orderBy(desc(activities.createdAt))
}

export async function createActivity(data: {
  autoscuolaId: string
  type: "call" | "email" | "meeting" | "note"
  title: string
  body?: string | null
  meetLink?: string | null
  calendarEventId?: string | null
  scheduledAt?: string | null
}) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  await db.insert(activities).values({
    autoscuolaId: data.autoscuolaId,
    type: data.type,
    title: data.title,
    body: data.body ?? null,
    meetLink: data.meetLink ?? null,
    calendarEventId: data.calendarEventId ?? null,
    scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
    userId: session.user.id,
  })

  revalidatePath(`/autoscuola/${data.autoscuolaId}`)
}

export async function updateActivity(id: number, text: string) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")
  if (!text.trim()) throw new Error("Il testo non può essere vuoto")

  const [activity] = await db.select().from(activities).where(eq(activities.id, id))
  if (!activity) throw new Error("Attività non trovata")
  if (activity.type === "stage_change") throw new Error("I cambi di stage non sono modificabili")

  const u = session.user as Record<string, unknown>
  const isAdmin = u.role === "admin" || u.role === "both"
  if (!isAdmin && activity.userId !== session.user.id) throw new Error("Non autorizzato")

  // Il testo vive in body per call/email/meeting/note; nei task (body null) vive in title
  await db
    .update(activities)
    .set(activity.body !== null ? { body: text } : { title: text })
    .where(eq(activities.id, id))

  revalidatePath(`/autoscuola/${activity.autoscuolaId}`)
}

// Come la Pipeline: gli admin contano tutte le autoscuole, i sales solo le proprie
export async function getPipelineCounts() {
  const session = await auth()
  if (!session?.user) return []
  const role = (session.user as Record<string, unknown>).role
  const isAdmin = role === "admin" || role === "both"

  const result = await db
    .select({
      stageId: autoscuole.stageId,
      count: sql<number>`count(*)::int`,
    })
    .from(autoscuole)
    .where(and(visibleSede, isAdmin ? undefined : eq(autoscuole.assignedTo, session.user.id!)))
    .groupBy(autoscuole.stageId)

  return result
}

export async function bulkReassign(autoscuolaIds: string[], newSalesId: string | null) {
  await requireAdmin()

  for (const id of autoscuolaIds) {
    await db.update(autoscuole).set({ assignedTo: newSalesId }).where(inArray(autoscuole.id, await groupIdsOf(id)))
  }

  revalidatePath("/admin/assegnazioni")
  revalidatePath("/pipeline")
}

/** «Elimina»: l'autoscuola va nel cestino con tutto il suo storico (lib/trash.ts), da lì si ripristina. */
export async function deleteAutoscuola(id: string) {
  const { userId } = await requireOwner([id])

  const [target] = await db
    .select({ groupId: autoscuole.groupId, assignedTo: autoscuole.assignedTo })
    .from(autoscuole)
    .where(eq(autoscuole.id, id))
  if (!target) throw new Error("Autoscuola non trovata")

  const [first, ...rest] = trashStatements(id, userId).map((s) => db.execute(s))
  await db.batch([first, ...rest])

  // Se apparteneva a un gruppo, sistema primary/dissoluzione. Da sola: via il richiamo dal calendario
  if (target.groupId) await normalizeGroup(target.groupId)
  else await removeCallbackEvents([id], [target.assignedTo])

  revalidatePath("/pipeline")
  revalidatePath("/cestino")
  revalidatePath("/admin/assegnazioni")
}

/** Cestino: i sales vedono le loro autoscuole eliminate, gli admin tutte. */
export async function getTrash() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const role = (session.user as Record<string, unknown>).role
  const isAdmin = role === "admin" || role === "both"
  return db
    .select({
      id: autoscuoleCestino.id,
      name: autoscuoleCestino.name,
      town: autoscuoleCestino.town,
      province: autoscuoleCestino.province,
      address: sql<string | null>`${autoscuoleCestino.data}->'autoscuole'->>'address'`,
      stageId: sql<string>`${autoscuoleCestino.data}->'autoscuole'->>'stage_id'`,
      deletedBy: users.name,
      deletedAt: autoscuoleCestino.deletedAt,
    })
    .from(autoscuoleCestino)
    .innerJoin(users, eq(users.id, autoscuoleCestino.deletedBy))
    .where(isAdmin ? undefined : eq(autoscuoleCestino.assignedTo, session.user.id))
    .orderBy(desc(autoscuoleCestino.deletedAt))
}

/** «Ripristina»: torna com'era, stesso stato e stesso venditore. */
export async function restoreAutoscuola(id: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const role = (session.user as Record<string, unknown>).role
  const isAdmin = role === "admin" || role === "both"

  const [row] = await db.select().from(autoscuoleCestino).where(eq(autoscuoleCestino.id, id))
  if (!row) throw new Error("Non è più nel cestino")
  if (!isAdmin && row.assignedTo !== session.user.id) throw new Error("Puoi farlo solo sulle tue autoscuole")

  const [first, ...rest] = restoreStatements(id).map((s) => db.execute(s))
  await db.batch([first, ...rest])

  // Era unita ad altre sedi: si riunisce se sono ancora dello stesso venditore. Comanda chi è rimasto in
  // Pipeline: la sede ripristinata non torna principale e prende stato e richiamo del gruppo.
  const oldGroup = row.data.autoscuole.group_id
  const siblings = row.data.sedi.length
    ? await db
        .select({ id: autoscuole.id, groupId: autoscuole.groupId, assignedTo: autoscuole.assignedTo })
        .from(autoscuole)
        .where(inArray(autoscuole.id, row.data.sedi))
    : []
  const together = siblings.filter((s) => s.assignedTo === row.assignedTo)
  const inGroup = together.find((s) => s.groupId === oldGroup)
  const alone = together.find((s) => s.groupId === null)
  if (oldGroup && (inGroup || alone)) {
    // Il gruppo si era sciolto perché era rimasta una sede sola: si rifà con lei come principale
    if (!inGroup) {
      await db.update(autoscuole).set({ groupId: oldGroup, isGroupPrimary: true }).where(eq(autoscuole.id, alone!.id))
    }
    await db.update(autoscuole).set({ groupId: oldGroup, isGroupPrimary: false }).where(eq(autoscuole.id, id))
    await alignGroup(oldGroup)
  } else {
    const [back] = await db.select().from(autoscuole).where(eq(autoscuole.id, id))
    if (back?.stageId === "da_richiamare" && back.followUpAt) {
      const contact = isCallbackContact(back.callbackContact) ? back.callbackContact : null
      await syncCallbackEvent(id, [id], wallFromStored(back.followUpAt), contact, session.user.id)
    }
  }

  await db.insert(activities).values({
    autoscuolaId: id,
    userId: session.user.id,
    type: "note",
    title: "Ripristinata dal cestino",
  })

  revalidatePath("/pipeline")
  revalidatePath("/cestino")
  revalidatePath("/admin/assegnazioni")
}

export async function getRecentActivities(limit: number = 10) {
  return db
    .select({
      activity: activities,
      user: users,
      autoscuola: autoscuole,
    })
    .from(activities)
    .innerJoin(users, eq(activities.userId, users.id))
    .innerJoin(autoscuole, eq(activities.autoscuolaId, autoscuole.id))
    .orderBy(desc(activities.createdAt))
    .limit(limit)
}

// ── Sales Territories ─────────────────────────────────────────────────

export async function getSalesTerritories(userId: string) {
  return db.select().from(salesTerritories).where(eq(salesTerritories.userId, userId))
}

export async function getAllSalesTerritories() {
  return db
    .select({ territory: salesTerritories, user: { id: users.id, name: users.name } })
    .from(salesTerritories)
    .innerJoin(users, eq(salesTerritories.userId, users.id))
}

/**
 * Passa una regione a un sales (o la libera, con null) insieme alle sue autoscuole.
 * - A un sales: passano le autoscuole del sales di prima e quelle da assegnare, anche clienti.
 *   Quelle fuori territorio (assegnate a mano a un altro) restano a chi le segue (decisione di Gabriele, 9/12/2026).
 * - Libera: tornano da assegnare solo quelle del sales che la seguiva.
 * È un'unica istruzione SQL: regione, autoscuole e registro cambiano insieme o per niente.
 * Restituisce quante autoscuole sono cambiate.
 */
export async function setRegionOwner(region: string, userId: string | null): Promise<number> {
  const session = await requireAdmin()

  const provinces = REGIONI_PROVINCE[region]
  if (!provinces) throw new Error("Regione non riconosciuta")

  if (userId) {
    const [target] = await db
      .select({ role: users.role, active: users.active })
      .from(users)
      .where(eq(users.id, userId))
    if (!target?.active || (target.role !== "sales" && target.role !== "both")) {
      throw new Error("Questo utente non può seguire una regione")
    }
  }

  const inRegion = sql`${autoscuole.province} IN (${sql.join(
    provinces.map((p) => sql`${p}`),
    sql`, `
  )})`
  const to = sql`${userId}::text`

  const result = await db.execute<{ changed: number }>(sql`
    WITH owner AS (
      SELECT user_id FROM sales_territories WHERE region = ${region}
    ), changed AS (
      SELECT id, assigned_to FROM autoscuole
      WHERE ${inRegion} AND ${
        userId
          ? sql`assigned_to IS DISTINCT FROM ${to} AND (assigned_to IS NULL OR assigned_to = (SELECT user_id FROM owner))`
          : sql`assigned_to = (SELECT user_id FROM owner)`
      }
      FOR UPDATE
    ), territory AS (
      ${
        userId
          ? sql`INSERT INTO sales_territories (user_id, region) VALUES (${to}, ${region})
                ON CONFLICT (region) DO UPDATE SET user_id = EXCLUDED.user_id RETURNING 1`
          : sql`DELETE FROM sales_territories WHERE region = ${region} RETURNING 1`
      }
    ), log AS (
      INSERT INTO region_assignment_log (region, from_user_id, to_user_id, previous, changed_by)
      SELECT ${region}, (SELECT user_id FROM owner), ${to},
        COALESCE((SELECT jsonb_object_agg(id, assigned_to) FROM changed), '{}'::jsonb), ${session.user.id!}
      RETURNING 1
    ), updated AS (
      UPDATE autoscuole SET assigned_to = ${to} FROM changed WHERE autoscuole.id = changed.id RETURNING 1
    )
    SELECT count(*)::int AS changed FROM updated
  `)
  // Sedi unite: il venditore del gruppo è quello della sede principale
  await db.execute(sql`
    UPDATE autoscuole s SET assigned_to = p.assigned_to
    FROM autoscuole p
    WHERE p.is_group_primary AND s.group_id = p.group_id AND s.id <> p.id
      AND s.assigned_to IS DISTINCT FROM p.assigned_to
  `)

  revalidatePath("/admin/assegnazioni")
  revalidatePath("/pipeline", "layout")
  return result.rows[0]?.changed ?? 0
}

/**
 * «Assegnata a» della scheda (solo admin): passa questa sola autoscuola a un sales, anche fuori territorio.
 * Il territorio non cambia; se il sales non è quello della regione l'autoscuola diventa un'eccezione
 * («Fuori territorio» in Assegnazioni), che resta anche quando la regione cambia sales.
 */
export async function assignAutoscuola(id: string, userId: string) {
  // Gli admin assegnano qualsiasi autoscuola; un sales può solo passare una delle sue a un collega
  const { userId: byUserId } = await requireOwner([id])
  const [target] = await db
    .select({ name: users.name, role: users.role, active: users.active })
    .from(users)
    .where(eq(users.id, userId))
  if (!target?.active || (target.role !== "sales" && target.role !== "both")) {
    throw new Error("Questo utente non può seguire autoscuole")
  }
  const [current] = await db
    .select({ assignedTo: autoscuole.assignedTo, name: users.name })
    .from(autoscuole)
    .leftJoin(users, eq(users.id, autoscuole.assignedTo))
    .where(eq(autoscuole.id, id))
  if (!current) throw new Error("Autoscuola non trovata")
  if (current.assignedTo === userId) return

  await db.update(autoscuole).set({ assignedTo: userId }).where(inArray(autoscuole.id, await groupIdsOf(id)))
  await db.insert(activities).values({
    autoscuolaId: id,
    userId: byUserId,
    type: "note",
    title: "Assegnazione cambiata",
    body: `${current.name ?? "Non assegnata"} → ${target.name}`,
    source: "scheda",
  })

  revalidatePath(`/autoscuola/${id}`)
  revalidatePath("/pipeline")
  revalidatePath("/admin/assegnazioni")
}

/** Sales che segue la regione della provincia (null se nessuno o provincia sconosciuta). */
export async function getTerritoryOf(province: string) {
  const region = regionOfProvince(province)
  if (!region) return null
  const [row] = await db
    .select({ id: users.id, name: users.name })
    .from(salesTerritories)
    .innerJoin(users, eq(users.id, salesTerritories.userId))
    .where(eq(salesTerritories.region, region))
  return { region, owner: row ?? null }
}

/** Autoscuole seguite da un sales diverso da quello della loro regione (eccezioni di Assegnazioni). */
export async function getOutOfTerritory() {
  await requireAdmin()
  const [rows, territories] = await Promise.all([
    db
      .select({
        id: autoscuole.id,
        name: autoscuole.name,
        town: autoscuole.town,
        address: autoscuole.address,
        province: autoscuole.province,
        assignedTo: autoscuole.assignedTo,
      })
      .from(autoscuole)
      .where(sql`${autoscuole.assignedTo} IS NOT NULL`)
      .orderBy(asc(autoscuole.name)),
    db.select({ region: salesTerritories.region, userId: salesTerritories.userId }).from(salesTerritories),
  ])
  const owners = new Map(territories.map((t) => [t.region, t.userId]))
  return rows.flatMap((r) => {
    const region = regionOfProvince(r.province)
    if (!region) return []
    const owner = owners.get(region) ?? null
    return owner === r.assignedTo ? [] : [{ ...r, region, regionOwner: owner }]
  })
}

/** «Riporta a …» / «Rimetti in regione» di Assegnazioni: l'autoscuola torna al sales della sua regione. */
export async function returnToTerritory(id: string) {
  const session = await requireAdmin()
  const [row] = await db
    .select({ province: autoscuole.province, assignedTo: autoscuole.assignedTo, name: users.name })
    .from(autoscuole)
    .leftJoin(users, eq(users.id, autoscuole.assignedTo))
    .where(eq(autoscuole.id, id))
  if (!row) throw new Error("Autoscuola non trovata")
  const territory = await getTerritoryOf(row.province)
  const to = territory?.owner ?? null
  if (row.assignedTo === (to?.id ?? null)) return

  await db.update(autoscuole).set({ assignedTo: to?.id ?? null }).where(inArray(autoscuole.id, await groupIdsOf(id)))
  await db.insert(activities).values({
    autoscuolaId: id,
    userId: session.user.id!,
    type: "note",
    title: "Assegnazione cambiata",
    body: `${row.name ?? "Non assegnata"} → ${to?.name ?? "Non assegnata"}`,
    source: "territorio",
  })

  revalidatePath(`/autoscuola/${id}`)
  revalidatePath("/pipeline")
  revalidatePath("/admin/assegnazioni")
}

// Usate solo dalla vecchia pagina del singolo sales, non più raggiungibile
export async function assignRegion(userId: string, region: string) {
  await setRegionOwner(region, userId)
}

export async function unassignRegion(userId: string, region: string) {
  await requireAdmin()
  const [owner] = await db
    .select({ userId: salesTerritories.userId })
    .from(salesTerritories)
    .where(eq(salesTerritories.region, region))
  if (owner?.userId === userId) await setRegionOwner(region, null)
}

/** Autoscuole per provincia e sales, per i numeri di Assegnazioni. */
export async function getAssignmentCounts() {
  await requireAdmin()
  return db
    .select({
      province: autoscuole.province,
      assignedTo: autoscuole.assignedTo,
      count: sql<number>`count(*)::int`,
    })
    .from(autoscuole)
    .groupBy(autoscuole.province, autoscuole.assignedTo)
}

export async function getRegionAutoscuole(region: string) {
  await requireAdmin()
  const provinces = REGIONI_PROVINCE[region]
  if (!provinces) return []
  return db
    .select({
      id: autoscuole.id,
      name: autoscuole.name,
      town: autoscuole.town,
      province: autoscuole.province,
      address: autoscuole.address,
      stageId: autoscuole.stageId,
    })
    .from(autoscuole)
    .where(inArray(autoscuole.province, provinces))
    .orderBy(asc(autoscuole.name))
}

export async function getAutoscuoleBySales(userId: string) {
  return db
    .select({
      autoscuola: autoscuole,
      stage: pipelineStages,
    })
    .from(autoscuole)
    .innerJoin(pipelineStages, eq(autoscuole.stageId, pipelineStages.id))
    .where(eq(autoscuole.assignedTo, userId))
    .orderBy(asc(autoscuole.name))
}

/**
 * Prossimo richiamo (specifiche, sezione 5): data e ora italiane + con chi parlare.
 * Fissarlo porta l'autoscuola in «Da richiamare»; toglierlo lascia lo stato com'è.
 * Crea anche un evento di 10 minuti su Google Calendar (lib/google/callback-events.ts):
 * cambiando il richiamo si sposta, togliendolo sparisce.
 */
export async function setCallback(autoscuolaId: string, when: string | null, contact?: CallbackContact, via?: Source) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")

  const wall = when ? toWall(when) : null
  if (wall && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(wall)) throw new Error("Orario non valido")
  if (contact !== undefined && !isCallbackContact(contact)) throw new Error("Interlocutore non valido")

  const [current] = await db
    .select({ stageId: autoscuole.stageId })
    .from(autoscuole)
    .where(eq(autoscuole.id, autoscuolaId))
  if (!current) throw new Error("Autoscuola non trovata")

  const moves = !!wall && current.stageId !== "da_richiamare"
  const update: Partial<typeof autoscuole.$inferInsert> = { followUpAt: wall ? storedFromWall(wall) : null }
  if (contact) update.callbackContact = contact
  if (moves) {
    update.stageId = "da_richiamare"
    // Come in updateAutoscuolaStage: lasciando questi stati i loro dati si azzerano
    if (current.stageId === "non_chiuso" || current.stageId === "non_valido") update.lostReason = null
    if (current.stageId === "da_risentire") update.recontactAt = null
  }
  const ids = await groupIdsOf(autoscuolaId)
  await db.update(autoscuole).set(update).where(inArray(autoscuole.id, ids))
  await syncCallbackEvent(autoscuolaId, ids, wall, contact, session.user.id)

  const who = CALLBACK_CONTACTS.find((c) => c.id === (contact ?? "titolare"))!.label
  const text = wall ? `Richiamo programmato: ${wallLabel(wall)} · ${who}` : "Richiamo tolto"
  await db.insert(activities).values({
    autoscuolaId,
    userId: session.user.id,
    type: moves ? "stage_change" : "note",
    title: moves ? "Stato cambiato" : text,
    body: moves ? `${stageChangeText(current.stageId, "da_richiamare")}\n${text}` : null,
    source: isSource(via) ? via : null,
  })

  revalidatePath(`/autoscuola/${autoscuolaId}`)
  revalidatePath("/pipeline")
}

// ── Gruppi multi-sede (Unisci sedi) ──────────────────────────────────
// Modello: gruppo "piatto" — le sedi condividono un groupId, una sola è primary.
// Nessuna FK viene riscritta: attività, documenti, contratti e commissioni restano per-sede.

async function requireAdmin() {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")
  const u = session.user as Record<string, unknown>
  if (u.role !== "admin" && u.role !== "both") throw new Error("Operazione riservata agli admin")
  return session
}

/**
 * «Elimina» e «Unisci sedi» sono di tutti (Gabriele, 31/12/2026): gli admin su qualsiasi autoscuola,
 * i sales solo sulle proprie. Con `free` vanno bene anche quelle non assegnate a nessuno.
 */
async function requireOwner(ids: string[], free = false) {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  const role = (session.user as Record<string, unknown>).role
  const isAdmin = role === "admin" || role === "both"
  if (!isAdmin) {
    const rows = await db
      .select({ assignedTo: autoscuole.assignedTo })
      .from(autoscuole)
      .where(inArray(autoscuole.id, ids))
    const mine = rows.every((r) => r.assignedTo === session.user!.id || (free && r.assignedTo === null))
    if (rows.length === 0 || !mine) throw new Error("Puoi farlo solo sulle tue autoscuole")
  }
  return { userId: session.user.id, isAdmin }
}

/**
 * Sedi unite = un cliente solo: tutte prendono stato, venditore, richiamo, prova, mese e motivo
 * della principale. Usata quando si uniscono le sedi o cambia la principale.
 */
async function alignGroup(groupId: string) {
  await db.execute(sql`
    UPDATE autoscuole s SET
      stage_id = p.stage_id, assigned_to = p.assigned_to, follow_up_at = p.follow_up_at,
      callback_contact = p.callback_contact, trial_start_at = p.trial_start_at, trial_days = p.trial_days,
      recontact_at = p.recontact_at, lost_reason = p.lost_reason
    FROM autoscuole p
    WHERE p.group_id = ${groupId} AND p.is_group_primary AND s.group_id = p.group_id AND s.id <> p.id
  `)
}

// Garantisce l'invariante del gruppo: 0 membri ok, 1 membro → dissolto, N membri → esattamente un primary
async function normalizeGroup(groupId: string) {
  const members = await db
    .select({ id: autoscuole.id, name: autoscuole.name, isGroupPrimary: autoscuole.isGroupPrimary })
    .from(autoscuole)
    .where(eq(autoscuole.groupId, groupId))
    .orderBy(asc(autoscuole.name))

  if (members.length === 0) return
  if (members.length === 1) {
    await db
      .update(autoscuole)
      .set({ groupId: null, isGroupPrimary: false })
      .where(eq(autoscuole.id, members[0].id))
    return
  }
  if (!members.some((m) => m.isGroupPrimary)) {
    await db.update(autoscuole).set({ isGroupPrimary: true }).where(eq(autoscuole.id, members[0].id))
  }
}

export async function mergeAutoscuole(ids: string[], primaryId: string) {
  const unique = [...new Set(ids)].filter(Boolean)
  const { userId, isAdmin } = await requireOwner(unique, true)
  if (unique.length < 2) throw new Error("Seleziona almeno due sedi da unire")
  if (!unique.includes(primaryId)) throw new Error("La sede principale deve essere tra quelle selezionate")

  const rows = await db
    .select({ id: autoscuole.id, name: autoscuole.name, groupId: autoscuole.groupId })
    .from(autoscuole)
    .where(inArray(autoscuole.id, unique))
  if (rows.length !== unique.length) throw new Error("Una o più sedi non esistono")

  // Se un membro appartiene già a un gruppo, assorbi l'intero gruppo esistente
  const existingGroupIds = [...new Set(rows.map((r) => r.groupId).filter((g): g is string => Boolean(g)))]
  let allIds = [...unique]
  if (existingGroupIds.length > 0) {
    const absorbed = await db
      .select({ id: autoscuole.id })
      .from(autoscuole)
      .where(inArray(autoscuole.groupId, existingGroupIds))
    allIds = [...new Set([...allIds, ...absorbed.map((a) => a.id)])]
  }

  const groupId = `grp_${Date.now()}`
  await db.update(autoscuole).set({ groupId, isGroupPrimary: false }).where(inArray(autoscuole.id, allIds))
  await db.update(autoscuole).set({ isGroupPrimary: true }).where(eq(autoscuole.id, primaryId))
  // Un sales che unisce sedi non assegnate le prende con sé: il gruppo non deve restare senza venditore
  if (!isAdmin) await db.update(autoscuole).set({ assignedTo: userId }).where(eq(autoscuole.id, primaryId))
  await alignGroup(groupId)

  const names = rows.map((r) => r.name.replace("Autoscuola ", "")).join(", ")
  for (const id of allIds) {
    await db.insert(activities).values({
      autoscuolaId: id,
      userId,
      type: "note",
      title: "Sedi unite",
      body: `Unita al gruppo multi-sede (${names})`,
    })
  }

  revalidatePath("/pipeline")
  for (const id of allIds) revalidatePath(`/autoscuola/${id}`)
  return groupId
}

export async function unmergeAutoscuola(id: string) {
  const { userId } = await requireOwner([id])

  const [row] = await db
    .select({ groupId: autoscuole.groupId, name: autoscuole.name })
    .from(autoscuole)
    .where(eq(autoscuole.id, id))
  if (!row?.groupId) return

  await db.update(autoscuole).set({ groupId: null, isGroupPrimary: false }).where(eq(autoscuole.id, id))
  await normalizeGroup(row.groupId)

  await db.insert(activities).values({
    autoscuolaId: id,
    userId,
    type: "note",
    title: "Sede scollegata",
    body: "Rimossa dal gruppo multi-sede",
  })

  revalidatePath("/pipeline")
  revalidatePath(`/autoscuola/${id}`)
}

/** Salva il gruppo di sedi scelto nella scheda: toglie chi è uscito, aggiunge chi è entrato, imposta la principale. */
export async function saveGroup(autoscuolaId: string, memberIds: string[], primaryId: string) {
  const final = [...new Set([autoscuolaId, ...memberIds])].filter(Boolean)
  await requireOwner([autoscuolaId])
  await requireOwner(final, true)
  if (!final.includes(primaryId)) throw new Error("La sede principale deve essere tra quelle selezionate")

  const [current] = await db
    .select({ groupId: autoscuole.groupId })
    .from(autoscuole)
    .where(eq(autoscuole.id, autoscuolaId))
  if (!current) throw new Error("Autoscuola non trovata")

  const existing = current.groupId
    ? await db
        .select({ id: autoscuole.id, isGroupPrimary: autoscuole.isGroupPrimary })
        .from(autoscuole)
        .where(eq(autoscuole.groupId, current.groupId))
    : []
  const removed = existing.filter((m) => !final.includes(m.id))
  const added = final.filter((id) => !existing.some((m) => m.id === id) && id !== autoscuolaId)

  for (const m of removed) await unmergeAutoscuola(m.id)
  if (final.length < 2) return

  if (added.length > 0 || !current.groupId) {
    await mergeAutoscuole(final, primaryId)
  } else if (!existing.some((m) => m.id === primaryId && m.isGroupPrimary)) {
    await db
      .update(autoscuole)
      .set({ isGroupPrimary: sql`${autoscuole.id} = ${primaryId}` })
      .where(inArray(autoscuole.id, final))
    await alignGroup(current.groupId)
    revalidatePath("/pipeline")
    for (const id of final) revalidatePath(`/autoscuola/${id}`)
  }
}

export async function getGroupMembers(groupId: string) {
  const session = await auth()
  if (!session?.user) return []

  return db
    .select({
      id: autoscuole.id,
      name: autoscuole.name,
      town: autoscuole.town,
      province: autoscuole.province,
      stageId: autoscuole.stageId,
      isGroupPrimary: autoscuole.isGroupPrimary,
    })
    .from(autoscuole)
    .where(eq(autoscuole.groupId, groupId))
    .orderBy(desc(autoscuole.isGroupPrimary), asc(autoscuole.name))
}

// Mappa id → nome/telefono per arricchire le liste follow-up (Google Tasks non porta il telefono)
export async function getAutoscuolePhoneMap(ids: string[]) {
  const session = await auth()
  if (!session?.user) return {}
  const unique = [...new Set(ids)].filter(Boolean)
  if (unique.length === 0) return {}

  const rows = await db
    .select({ id: autoscuole.id, name: autoscuole.name, phone: autoscuole.phone })
    .from(autoscuole)
    .where(inArray(autoscuole.id, unique))

  const map: Record<string, { name: string; phone: string | null }> = {}
  for (const r of rows) map[r.id] = { name: r.name, phone: r.phone }
  return map
}

/** Con `toMerge` un sales trova solo le autoscuole che può unire: le sue e quelle non assegnate. */
export async function searchAutoscuole(query: string, toMerge = false) {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  if (!query || query.length < 2) return []
  const role = (session.user as Record<string, unknown>).role
  const onlyMine = toMerge && role !== "admin" && role !== "both"

  return db
    .select({
      id: autoscuole.id,
      name: autoscuole.name,
      town: autoscuole.town,
      province: autoscuole.province,
      email: autoscuole.email,
    })
    .from(autoscuole)
    .where(
      and(
        onlyMine ? or(eq(autoscuole.assignedTo, session.user.id), sql`${autoscuole.assignedTo} IS NULL`) : undefined,
        or(
          ilike(autoscuole.name, `%${query}%`),
          ilike(autoscuole.town, `%${query}%`),
          ilike(autoscuole.address, `%${query}%`)
        )
      )
    )
    .orderBy(asc(autoscuole.name))
    .limit(10)
}

export async function searchGlobal(query: string) {
  if (!query || query.length < 2) return { autoscuole: [], users: [] }

  const autoscuoleResults = await db
    .select({
      id: autoscuole.id,
      name: autoscuole.name,
      town: autoscuole.town,
      province: autoscuole.province,
    })
    .from(autoscuole)
    .where(
      or(
        ilike(autoscuole.name, `%${query}%`),
        ilike(autoscuole.town, `%${query}%`)
      )
    )
    .orderBy(asc(autoscuole.name))
    .limit(10)

  const usersResults = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
    })
    .from(users)
    .where(
      or(
        ilike(users.name, `%${query}%`),
        ilike(users.email, `%${query}%`)
      )
    )
    .orderBy(asc(users.name))
    .limit(5)

  return { autoscuole: autoscuoleResults, users: usersResults }
}

/**
 * Date per le card della Pipeline (sezione 11): l'ultima Demo non annullata di chi è in Appuntamento
 * e da quando è in No show. Ora italiana "YYYY-MM-DDTHH:mm".
 */
export async function getPipelineDates(assignedTo?: string) {
  const session = await auth()
  if (!session?.user) throw new Error("Non autorizzato")
  const mine = assignedTo ? eq(autoscuole.assignedTo, assignedTo) : undefined

  const demos = await db
    .select({ id: activities.autoscuolaId, at: activities.scheduledAt, createdAt: activities.createdAt })
    .from(activities)
    .innerJoin(autoscuole, eq(activities.autoscuolaId, autoscuole.id))
    .where(
      and(
        eq(autoscuole.stageId, "appuntamento"),
        eq(activities.type, "meeting"),
        ilike(activities.title, "Demo%"),
        sql`${activities.status} <> 'cancelled'`,
        sql`${activities.scheduledAt} IS NOT NULL`,
        mine
      )
    )
    .orderBy(asc(activities.scheduledAt))

  const noShow = await db
    .select({ id: activities.autoscuolaId, since: sql<Date>`max(${activities.createdAt})` })
    .from(activities)
    .innerJoin(autoscuole, eq(activities.autoscuolaId, autoscuole.id))
    .where(and(eq(autoscuole.stageId, "no_show"), eq(activities.type, "stage_change"), mine))
    .groupBy(activities.autoscuolaId)

  const out: Record<string, { demoWall?: string; demoCreatedWall?: string; noShowWall?: string }> = {}
  // In ordine di data: vince l'ultima demo fissata
  for (const d of demos) {
    if (!d.at) continue
    out[d.id] = { demoWall: wallFromInstant(d.at), demoCreatedWall: wallFromInstant(d.createdAt) }
  }
  for (const n of noShow) if (n.since) out[n.id] = { ...out[n.id], noShowWall: wallFromInstant(new Date(n.since)) }
  return out
}
