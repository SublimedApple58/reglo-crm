import type { Metadata } from "next"
import { PrenotaClient } from "@/components/pages/prenota-client"
import { loadBooking } from "./load"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Prenotate una demo · Reglo",
  description: "Scegliete giorno e ora della vostra analisi strategica con Reglo, su Google Meet.",
}


const layoutOf = (v: string | string[] | undefined) => (v === "settimana" ? "week" : v === "colonne" ? "column" : "month") as "month" | "week" | "column"

export default async function PrenotaTeamPage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const [data, { vista }] = await Promise.all([loadBooking(), searchParams])
  return <PrenotaClient {...data} layout={layoutOf(vista)} />
}
