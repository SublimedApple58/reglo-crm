import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getMyAvailability } from "@/lib/actions/availability"
import { currentWeek } from "@/lib/availability"
import { DisponibilitaClient } from "@/components/pages/disponibilita-client"
import { CRM_URL } from "@/lib/crm-url"

export default async function DisponibilitaPage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const { color, availability, contract, bookingPath } = await getMyAvailability()

  // Con una nuova settimana la pagina riparte dai dati salvati
  const current = currentWeek()
  return <DisponibilitaClient
      key={current}
      saved={availability}
      contract={contract}
      color={color}
      current={current}
      bookingUrl={bookingPath ? `${CRM_URL}${bookingPath}` : null}
    />
}
