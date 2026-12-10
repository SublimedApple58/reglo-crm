import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { PrenotaClient } from "@/components/pages/prenota-client"
import { loadDemo } from "@/lib/booking-manage"
import { bookablePeople, slotsOfLink } from "@/lib/booking-server"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Riprogramma la demo · Reglo",
  robots: { index: false, follow: false },
}

const layoutOf = (v: string | string[] | undefined) => (v === "settimana" ? "week" : v === "colonne" ? "column" : "month") as "month" | "week" | "column"

/** «Riprogramma»: il calendario di prenotazione con i soli orari liberi del venditore della demo. */
export default async function RiprogrammaPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ vista?: string }> }) {
  const [{ token }, { vista }] = await Promise.all([params, searchParams])
  const demo = await loadDemo(token)
  if (!demo) notFound()
  if (demo.state !== "scheduled") redirect(`/prenota/demo/${token}`)
  const chosen = (await bookablePeople()).filter((p) => p.slug === demo.sales.slug)
  if (chosen.length === 0) redirect(`/prenota/demo/${token}`)
  const slots = await slotsOfLink(chosen)
  const people = chosen.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar }))
  return (
    <PrenotaClient
      slug={chosen[0].slug}
      people={people}
      slots={slots}
      any={slots}
      provinces={[]}
      layout={layoutOf(vista)}
      reschedule={{ token, from: demo.start, minutes: demo.minutes }}
    />
  )
}
