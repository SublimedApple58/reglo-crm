import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PrenotaClient } from "@/components/pages/prenota-client"
import { loadBooking } from "../load"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Prenotate una demo · Reglo",
  description: "Scegliete giorno e ora della vostra analisi strategica con Reglo, su Google Meet.",
}

export default async function PrenotaPersonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const data = await loadBooking(slug)
  if (data.people.length === 0) notFound()
  return <PrenotaClient {...data} />
}
