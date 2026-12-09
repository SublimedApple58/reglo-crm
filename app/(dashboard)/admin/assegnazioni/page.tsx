import { Suspense } from "react"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getAllSalesTerritories, getAssignmentCounts, getOutOfTerritory } from "@/lib/actions/autoscuole"
import { getSalesTeam } from "@/lib/actions/data"
import { AssegnazioniClient } from "@/components/pages/admin/assegnazioni-client"

export default async function AssegnazioniPage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const role = (session.user as Record<string, unknown>).role as string
  if (role !== "admin" && role !== "both") redirect("/pipeline")

  const [counts, territories, team, outOfTerritory] = await Promise.all([
    getAssignmentCounts(),
    getAllSalesTerritories(),
    getSalesTeam(),
    getOutOfTerritory(),
  ])

  const owners = Object.fromEntries(territories.map((t) => [t.territory.region, t.territory.userId]))
  const owning = new Set(Object.values(owners))

  // Ordine fisso: le caselle non si scambiano di posto quando cambiano i numeri
  const sorted = [...team].sort((a, b) => a.user.createdAt.getTime() - b.user.createdAt.getTime())
  const toPerson = ({ user }: (typeof team)[number]) => ({
    id: user.id,
    name: user.name,
    color: user.color,
    avatar: user.avatar,
  })
  // Una casella per ogni sales attivo; «both» e non attivi solo se hanno già regioni o autoscuole
  const cards = sorted.filter(
    (t) => (t.user.active && t.user.role === "sales") || owning.has(t.user.id) || t.autoscuoleCount > 0
  )

  return (
    <Suspense>
      <AssegnazioniClient
        counts={counts}
        owners={owners}
        cards={cards.map(toPerson)}
        people={sorted.map(toPerson)}
        outOfTerritory={outOfTerritory}
      />
    </Suspense>
  )
}
