import { redirect } from "next/navigation"
import { MetricheClient } from "@/components/pages/metriche-client"
import { getMetrics } from "@/lib/actions/metrics"
import { auth } from "@/lib/auth"

export default async function MetrichePage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const { mese } = await searchParams
  return <MetricheClient {...await getMetrics(mese)} />
}
