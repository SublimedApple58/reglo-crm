import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { ClassificaClient } from "@/components/pages/classifica-client"
import { getLeaderboard } from "@/lib/actions/focus"
import { wallFromInstant } from "@/lib/rome-time"

// Classifica (specifiche CRM Sales, sezioni 10 e 12): settimana per settimana, per punti
export default async function ClassificaPage({ searchParams }: { searchParams: Promise<{ settimana?: string }> }) {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const { settimana } = await searchParams
  const data = await getLeaderboard(settimana)
  const weekday = new Date(`${wallFromInstant(new Date()).slice(0, 10)}T00:00:00Z`).getUTCDay()

  return <ClassificaClient data={data} todayIndex={(weekday + 6) % 7} />
}
