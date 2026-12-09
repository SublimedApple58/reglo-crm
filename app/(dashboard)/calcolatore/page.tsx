import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { CalcolatoreClient } from "@/components/pages/calcolatore-client"
import { getCalcSettings } from "@/lib/actions/focus"

export default async function CalcolatorePage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  // Il mese di partenza arriva dal server, così pagina e browser coincidono
  const [year, month] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" })
    .format(new Date())
    .split("-")
    .map(Number)

  return <CalcolatoreClient initialMonth={{ year, month: month - 1 }} saved={await getCalcSettings()} />
}
