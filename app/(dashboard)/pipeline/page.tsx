import { wallFromStored } from "@/lib/rome-time"
import { Suspense } from "react"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { cookies } from "next/headers"
import { getAllSalesTerritories, getAutoscuole, getPipelineDates } from "@/lib/actions/autoscuole"
import { getSalesTeam } from "@/lib/actions/data"
import { getSalesWithGoogle, hasGoogleConnected } from "@/lib/actions/calendar"
import { getBell, openRequestsOf } from "@/lib/actions/notifications"
import { PIPE_VIEW_COOKIE, PipelineClient } from "@/components/pages/pipeline-client"

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const u = session.user as Record<string, unknown>
  const role = u.role as string
  const isAdmin = role === "admin" || role === "both"

  // Sales see only their assigned autoscuole
  const filters = isAdmin ? undefined : { assignedTo: u.id as string }
  const [results, team, googleConnected, calendarColleagues, territories, dates, cookieStore, params, bell, requests] = await Promise.all([
    getAutoscuole(filters),
    getSalesTeam(),
    hasGoogleConnected(),
    getSalesWithGoogle(),
    getAllSalesTerritories(),
    getPipelineDates(isAdmin ? undefined : (u.id as string)),
    cookies(),
    searchParams,
    getBell(),
    openRequestsOf(),
  ])

  // Sedi unite: una card sola, quella della sede principale, con il numero di sedi
  const sedi = new Map<string, number>()
  for (const { autoscuola: a } of results) if (a.groupId) sedi.set(a.groupId, (sedi.get(a.groupId) ?? 0) + 1)
  const autoscuole = results
    .filter(({ autoscuola: a }) => !a.groupId || a.isGroupPrimary)
    .map(({ autoscuola: a }) => ({
    id: a.id,
    name: a.name,
    owner: a.owner,
    province: a.province,
    town: a.town,
    address: a.address,
    phone: a.phone,
    email: a.email,
    stageId: a.stageId,
    trialStartAt: a.trialStartAt,
    trialDays: a.trialDays,
    recontactAt: a.recontactAt,
    lostReason: a.lostReason,
    followUpWall: a.followUpAt ? wallFromStored(a.followUpAt) : null,
    callbackContact: a.callbackContact,
    groupId: a.groupId,
    sedi: a.groupId ? (sedi.get(a.groupId) ?? 1) : 1,
    assignedTo: a.assignedTo,
    lat: a.lat,
    lng: a.lng,
    ...dates[a.id],
    request: requests[a.id],
  }))

  // Chi non è più attivo resta solo se ha ancora autoscuole
  const people = team
    .filter((t) => t.user.active || t.autoscuoleCount > 0)
    .sort((a, b) => b.autoscuoleCount - a.autoscuoleCount)
    .map(({ user }) => ({ id: user.id, name: user.name, color: user.color, avatar: user.avatar }))

  // Territori da Assegnazioni: chi non è admin vede solo i suoi
  const colorOf = new Map(team.map((t) => [t.user.id, t.user.color]))
  const mapTerritories = territories
    .filter((t) => isAdmin || t.territory.userId === u.id)
    .map((t) => ({
      region: t.territory.region,
      userId: t.territory.userId,
      name: t.user.name,
      color: colorOf.get(t.territory.userId) ?? "#929292",
    }))

  // Colonne o Mappa: la scelta resta salvata (cookie); /pipeline/mappa porta qui con ?vista=mappa
  const saved = cookieStore.get(PIPE_VIEW_COOKIE)?.value
  const view =
    params.vista === "mappa" || (!params.vista && saved === "map")
      ? "map"
      : params.vista === "storico" || (!params.vista && saved === "history")
        ? "history"
        : "board"

  return (
    <Suspense>
      <PipelineClient
        autoscuole={autoscuole}
        people={people}
        isAdmin={isAdmin}
        googleConnected={googleConnected}
        calendarColleagues={calendarColleagues.map((c) => ({ id: c.id, name: c.name }))}
        currentUserName={session.user.name ?? ""}
        territories={mapTerritories}
        initialView={view}
        bell={bell}
        currentUserId={u.id as string}
      />
    </Suspense>
  )
}
