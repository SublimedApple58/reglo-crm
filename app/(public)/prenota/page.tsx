import type { Metadata } from "next"
import { PrenotaClient } from "@/components/pages/prenota-client"
import { loadBooking } from "./load"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Prenotate una demo · Reglo",
  description: "Scegliete giorno e ora della vostra analisi strategica con Reglo, su Google Meet.",
}

export default async function PrenotaTeamPage() {
  const data = await loadBooking()
  return <PrenotaClient {...data} />
}
