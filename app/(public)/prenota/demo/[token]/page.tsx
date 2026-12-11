import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PrenotaDemoClient } from "@/components/pages/prenota-demo-client"
import { loadDemo } from "@/lib/booking-manage"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "La vostra demo · Reglo",
  robots: { index: false, follow: false },
}

/** Pagina della demo prenotata online: dettagli, Aggiungi al calendario, Riprogramma, Annulla. */
// «?annulla=1» (link «Annulla» delle email) apre subito il riquadro per annullare.
export default async function DemoPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ annulla?: string }> }) {
  const { token } = await params
  const { annulla } = await searchParams
  const demo = await loadDemo(token)
  if (!demo) notFound()
  return <PrenotaDemoClient view={demo} startCancelling={annulla === "1"} />
}
