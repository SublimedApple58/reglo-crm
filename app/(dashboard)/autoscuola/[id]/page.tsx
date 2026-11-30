import { auth } from "@/lib/auth"
import { redirect, notFound } from "next/navigation"
import { getAutoscuola, getActivities, getGroupMembers } from "@/lib/actions/autoscuole"
import { getDocuments } from "@/lib/actions/documents"
import { hasGoogleConnected, getSalesWithGoogle } from "@/lib/actions/calendar"
import { getSalesTeam } from "@/lib/actions/data"
import { AutoscuolaClient } from "@/components/pages/autoscuola-client"
import { STAGES } from "@/lib/constants"

export default async function AutoscuolaPage(props: {
  params: Promise<{ id: string }>
}) {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const { id } = await props.params

  const [result, activitiesResult, documentsResult, contractResult, googleConnected, team, calendarSales] = await Promise.all([
    getAutoscuola(id),
    getActivities(id),
    getDocuments(id),
    // Tab «Contratto» nascosta: la richiesta contratto non viene più letta né inviata al browser.
    Promise.resolve(null),
    hasGoogleConnected(),
    getSalesTeam(),
    getSalesWithGoogle(),
  ])

  if (!result) notFound()

  const groupMembers = result.autoscuola.groupId ? await getGroupMembers(result.autoscuola.groupId) : []

  const activitiesFlat = activitiesResult.map((a) => ({
    ...a.activity,
    userName: a.user.name,
    userColor: a.user.color,
    userInitials: a.user.name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2),
  }))

  const u = session.user as Record<string, unknown>
  const role = u.role as string
  const isAdmin = role === "admin" || role === "both"

  const salesUsers = team.map((t) => ({ id: t.user.id, name: t.user.name }))

  return (
    <AutoscuolaClient
      autoscuola={result.autoscuola}
      stage={result.stage}
      salesUser={result.salesUser}
      activities={activitiesFlat}
      stages={[...STAGES]}
      documents={documentsResult}
      contractRequest={contractResult}
      isAdmin={isAdmin}
      googleConnected={googleConnected}
      salesUsers={salesUsers}
      currentUserId={session.user.id}
      currentUserName={session.user.name ?? ""}
      calendarSalesUsers={calendarSales}
      groupMembers={groupMembers}
    />
  )
}
