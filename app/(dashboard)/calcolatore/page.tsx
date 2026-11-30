import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { Figtree } from "next/font/google"
import { CalcolatoreClient } from "@/components/pages/calcolatore-client"

// Il carattere del file di design
const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
})

export default async function CalcolatorePage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  // Il mese di partenza arriva dal server, così pagina e browser coincidono
  const [year, month] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" })
    .format(new Date())
    .split("-")
    .map(Number)

  return (
    <div className={figtree.variable}>
      <CalcolatoreClient initialMonth={{ year, month: month - 1 }} />
    </div>
  )
}
