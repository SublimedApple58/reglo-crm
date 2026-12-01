import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getTeamAvailability } from "@/lib/actions/availability"
import { currentWeek } from "@/lib/availability"
import { DisponibilitaTeamClient } from "@/components/pages/admin/disponibilita-team-client"

export default async function DisponibilitaTeamPage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const role = (session.user as Record<string, unknown>).role as string
  if (role !== "admin" && role !== "both") redirect("/pipeline")

  return <DisponibilitaTeamClient team={await getTeamAvailability()} current={currentWeek()} />
}
