import { wallFromStored } from "@/lib/rome-time"
import { Suspense } from "react"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getAutoscuole } from "@/lib/actions/autoscuole"
import { getSalesTeam } from "@/lib/actions/data"
import { getSalesWithGoogle, hasGoogleConnected } from "@/lib/actions/calendar"
import { shouldShowNovita } from "@/lib/actions/novita"
import { NovitaDialog } from "@/components/novita-dialog"
import { PipelineClient } from "@/components/pages/pipeline-client"

export default async function PipelinePage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const u = session.user as Record<string, unknown>
  const role = u.role as string
  const isAdmin = role === "admin" || role === "both"

  // Sales see only their assigned autoscuole
  const filters = isAdmin ? undefined : { assignedTo: u.id as string }
  const [results, team, showNovita, googleConnected, calendarColleagues] = await Promise.all([
    getAutoscuole(filters),
    getSalesTeam(),
    shouldShowNovita(),
    hasGoogleConnected(),
    getSalesWithGoogle(),
  ])

  const autoscuole = results.map(({ autoscuola: a }) => ({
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
    assignedTo: a.assignedTo,
  }))

  // Chi non è più attivo resta solo se ha ancora autoscuole
  const people = team
    .filter((t) => t.user.active || t.autoscuoleCount > 0)
    .sort((a, b) => b.autoscuoleCount - a.autoscuoleCount)
    .map(({ user }) => ({ id: user.id, name: user.name, color: user.color, avatar: user.avatar }))

  return (
    <Suspense>
      <PipelineClient
        autoscuole={autoscuole}
        people={people}
        isAdmin={isAdmin}
        googleConnected={googleConnected}
        calendarColleagues={calendarColleagues.map((c) => ({ id: c.id, name: c.name }))}
        currentUserName={session.user.name ?? ""}
      />
      {showNovita && <NovitaDialog />}
    </Suspense>
  )
}
