import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PrenotaClient } from "@/components/pages/prenota-client"
import { loadBooking } from "../load"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Prenotate una demo · Reglo",
  description: "Scegliete il giorno e l’ora: la demo di Reglo dura 45 minuti su Google Meet.",
}

export default async function PrenotaPersonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { people, provinces } = await loadBooking(slug)
  if (people.length === 0) notFound()
  return <PrenotaClient people={people} provinces={provinces} team={false} />
}
