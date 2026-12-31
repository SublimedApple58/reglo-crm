import { auth } from "@/lib/auth"
import { redirect, notFound } from "next/navigation"
import { getAutoscuola, getActivities, getGroupMembers, getTerritoryOf } from "@/lib/actions/autoscuole"
import { hasGoogleConnected, getSalesWithGoogle } from "@/lib/actions/calendar"
import { getSalesTeam } from "@/lib/actions/data"
import { AutoscuolaClient } from "@/components/pages/autoscuola-client"
import { getScript } from "@/lib/actions/script"

export default async function AutoscuolaPage(props: {
  params: Promise<{ id: string }>
}) {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const { id } = await props.params

  const [result, activities, googleConnected, team, calendarColleagues] = await Promise.all([
    getAutoscuola(id),
    getActivities(id),
    hasGoogleConnected(),
    getSalesTeam(),
    getSalesWithGoogle(),
  ])

  if (!result) notFound()
  const { autoscuola, salesUser } = result

  const [groupMembers, territory, script] = await Promise.all([
    autoscuola.groupId ? getGroupMembers(autoscuola.groupId) : [],
    getTerritoryOf(autoscuola.province),
    getScript(autoscuola.id),
  ])

  const role = (session.user as Record<string, unknown>).role
  const isAdmin = role === "admin" || role === "both"

  // Solo i campi che servono: le righe di users contengono anche la password cifrata
  const toPerson = (u: { id: string; name: string; color: string; avatar: string | null }) => ({
    id: u.id,
    name: u.name,
    color: u.color,
    avatar: u.avatar,
  })
  const people = team
    .filter((t) => t.user.active || t.user.id === autoscuola.setter || t.user.id === autoscuola.closer)
    .sort((a, b) => b.autoscuoleCount - a.autoscuoleCount)
    .map((t) => toPerson(t.user))

  // Stesso ordine delle altre liste di sales; chi non è un sales (admin) va in fondo
  const rank = (userId: string) => {
    const index = people.findIndex((p) => p.id === userId)
    return index < 0 ? people.length : index
  }

  return (
    <AutoscuolaClient
      key={autoscuola.id}
      autoscuola={autoscuola}
      salesPerson={(isAdmin || autoscuola.assignedTo === session.user.id) && salesUser ? toPerson(salesUser) : null}
      activities={activities.map((a) => ({ ...a.activity, userName: a.user.name }))}
      isAdmin={isAdmin}
      googleConnected={googleConnected}
      people={people}
      currentUser={{ id: session.user.id ?? "", name: session.user.name ?? "" }}
      calendarColleagues={calendarColleagues
        .map((u) => ({ id: u.id, name: u.name }))
        .sort((a, b) => rank(a.id) - rank(b.id))}
      groupMembers={groupMembers}
      territory={territory}
      script={script}
      sellers={team
        .filter((t) => t.user.active && (t.user.role === "sales" || t.user.role === "both"))
        .sort((a, b) => b.autoscuoleCount - a.autoscuoleCount)
        .map((t) => toPerson(t.user))}
    />
  )
}
