import type { Metadata } from "next"
import { PrenotaClient } from "@/components/pages/prenota-client"
import { loadBooking } from "./load"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Prenotate una demo · Reglo",
  description: "Scegliete con chi parlare, il giorno e l’ora: la demo di Reglo dura 45 minuti su Google Meet.",
}

export default async function PrenotaTeamPage() {
  const { people, provinces } = await loadBooking()
  return <PrenotaClient people={people} provinces={provinces} team />
}
