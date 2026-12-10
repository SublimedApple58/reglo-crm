import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PrenotaClient } from "@/components/pages/prenota-client"
import { loadBooking } from "../load"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Prenotate una demo · Reglo",
  description: "Scegliete giorno e ora della vostra analisi strategica con Reglo, su Google Meet.",
}


const layoutOf = (v: string | string[] | undefined) => (v === "settimana" ? "week" : v === "colonne" ? "column" : "month") as "month" | "week" | "column"

export default async function PrenotaPersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ vista?: string }>
}) {
  const [{ slug }, { vista }] = await Promise.all([params, searchParams])
  const data = await loadBooking(slug)
  if (data.people.length === 0) notFound()
  return <PrenotaClient {...data} layout={layoutOf(vista)} />
}
