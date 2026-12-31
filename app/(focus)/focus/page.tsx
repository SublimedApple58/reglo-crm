import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { Providers } from "@/components/providers"
import { FocusClient } from "@/components/pages/focus-client"
import { ViewAsBar } from "@/components/view-as-bar"
import { getFocusData } from "@/lib/actions/focus"
import { getSalesWithGoogle, hasGoogleConnected } from "@/lib/actions/calendar"
import { wallFromInstant } from "@/lib/rome-time"

// Modalità Focus (specifiche CRM Sales, sezione 10): a tutto schermo, senza menu
export default async function FocusPage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const [data, googleConnected, colleagues] = await Promise.all([getFocusData(), hasGoogleConnected(), getSalesWithGoogle()])

  return (
    <Providers>
      <FocusClient
        data={data}
        nowWall={wallFromInstant(new Date())}
        googleConnected={googleConnected}
        colleagues={colleagues.map((c) => ({ id: c.id, name: c.name }))}
        currentUserName={session.user.name ?? ""}
      />
      <ViewAsBar />
    </Providers>
  )
}
