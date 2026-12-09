import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { HomeClient } from "@/components/pages/home-client"
import { getHomeData } from "@/lib/actions/home"
import { hasGoogleConnected } from "@/lib/actions/calendar"
import { wallFromInstant } from "@/lib/rome-time"

// Home (specifiche CRM Sales, sezione 9): pagina di atterraggio, prima voce del menu
export default async function HomePage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const data = await getHomeData(await hasGoogleConnected())

  return <HomeClient userName={session.user.name ?? ""} nowWall={wallFromInstant(new Date())} data={data} />
}
