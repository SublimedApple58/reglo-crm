import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getMyAvailability } from "@/lib/actions/availability"
import { currentWeek } from "@/lib/availability"
import { DisponibilitaClient } from "@/components/pages/disponibilita-client"
import { SITE_URL } from "@/lib/site-url"

export default async function DisponibilitaPage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const { color, availability, bookingPath } = await getMyAvailability()

  // Con una nuova settimana la pagina riparte dai dati salvati
  const current = currentWeek()
  return <DisponibilitaClient
      key={current}
      saved={availability}
      color={color}
      current={current}
      bookingUrl={bookingPath ? `${SITE_URL}${bookingPath}` : null}
    />
}
