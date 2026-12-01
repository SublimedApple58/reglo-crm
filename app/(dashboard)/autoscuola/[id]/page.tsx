import { auth } from "@/lib/auth"
import { redirect, notFound } from "next/navigation"
import { getAutoscuola, getActivities, getGroupMembers } from "@/lib/actions/autoscuole"
import { getDocuments } from "@/lib/actions/documents"
import { hasGoogleConnected, getSalesWithGoogle } from "@/lib/actions/calendar"
import { getSalesTeam } from "@/lib/actions/data"
import { AutoscuolaClient } from "@/components/pages/autoscuola-client"

export default async function AutoscuolaPage(props: {
  params: Promise<{ id: string }>
}) {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const { id } = await props.params

  const [result, activities, documents, googleConnected, team, calendarColleagues] = await Promise.all([
    getAutoscuola(id),
    getActivities(id),
    getDocuments(id),
    hasGoogleConnected(),
    getSalesTeam(),
    getSalesWithGoogle(),
  ])

  if (!result) notFound()
  const { autoscuola, salesUser } = result

  const groupMembers = autoscuola.groupId ? await getGroupMembers(autoscuola.groupId) : []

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
      salesPerson={isAdmin && salesUser ? toPerson(salesUser) : null}
      activities={activities.map((a) => ({ ...a.activity, userName: a.user.name }))}
      documents={documents}
      isAdmin={isAdmin}
      googleConnected={googleConnected}
      people={people}
      currentUser={{ id: session.user.id ?? "", name: session.user.name ?? "" }}
      calendarColleagues={calendarColleagues
        .map((u) => ({ id: u.id, name: u.name }))
        .sort((a, b) => rank(a.id) - rank(b.id))}
      groupMembers={groupMembers}
    />
  )
}
