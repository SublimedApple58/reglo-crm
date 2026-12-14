import type { Metadata } from "next"
import { DemoVideos } from "@/components/demo-videos"
import { Shell } from "@/components/pages/prenota-client"

export const metadata: Metadata = {
  title: "Prima della demo · Reglo",
  description: "I video da guardare prima della vostra demo con Reglo.",
  robots: { index: false, follow: false },
}

/**
 * Pagina pubblica con l'intro e le testimonianze (lib/demo-videos.ts): la aprono le miniature della
 * mail di conferma (?v=<id> apre subito quel video) e il link che i sales mandano al follow up.
 */
export default async function VideoPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v } = await searchParams
  return (
    <Shell white>
      <div className="mx-auto w-full max-w-[600px] text-center">
        <h1 className="m-0 text-[28px] leading-[34px] font-bold tracking-[-0.03em] text-[#111111]">Prima della vostra demo</h1>
        <p className="mt-2 text-[16px] leading-6 text-[#6a6a6a]">Qualche minuto per arrivare alla call già pronti.</p>
      </div>
      <DemoVideos openId={v} />
    </Shell>
  )
}
