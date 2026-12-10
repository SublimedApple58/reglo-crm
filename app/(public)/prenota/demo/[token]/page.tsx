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
export default async function DemoPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const demo = await loadDemo(token)
  if (!demo) notFound()
  return <PrenotaDemoClient view={demo} />
}
