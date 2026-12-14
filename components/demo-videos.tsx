"use client"

import { useState } from "react"
import { Dialog, FOCUS, Icon, PATHS } from "@/components/sales-ui"
import { introVideo, testimonials, type DemoVideo } from "@/lib/demo-videos"

// Intro e testimonianze sotto la scheda della demo (lib/demo-videos.ts): miniatura con il tasto play,
// il clic apre il video in una finestra sopra la pagina. Larga come la scheda (600px).

export function DemoVideos({ openId }: { openId?: string }) {
  const intro = introVideo()
  const quotes = testimonials()
  const [open, setOpen] = useState<DemoVideo | null>(() => [intro, ...quotes].find((v) => v && v.id === openId) ?? null)
  if (!intro && quotes.length === 0) return null

  return (
    <div className="mx-auto mt-10 w-full max-w-[600px]">
      {intro && (
        <section aria-labelledby="dv-intro" className="mb-10">
          <h2 id="dv-intro" className="m-0 text-[20px] leading-[26px] font-semibold tracking-[-0.02em] text-[#111111]">
            Prima della call
          </h2>
          <p className="mt-1.5 text-[15px] leading-[22px] text-[#6a6a6a]">Un minuto per sapere cosa faremo insieme e cosa preparare.</p>
          <div className="mt-4">
            <Thumb video={intro} onOpen={setOpen} />
          </div>
        </section>
      )}

      {quotes.length > 0 && (
        <section aria-labelledby="dv-quotes">
          <h2 id="dv-quotes" className="m-0 text-[20px] leading-[26px] font-semibold tracking-[-0.02em] text-[#111111]">
            Guarda cosa ne pensano le autoscuole
          </h2>
          <p className="mt-1.5 text-[15px] leading-[22px] text-[#6a6a6a]">Chi usa già Reglo racconta com’è cambiato il lavoro.</p>
          <div className={`mt-4 grid gap-x-4 gap-y-6 ${quotes.length > 1 ? "sm:grid-cols-2" : ""}`}>
            {quotes.map((v) => (
              <Thumb key={v.id} video={v} onOpen={setOpen} />
            ))}
          </div>
        </section>
      )}

      {open && (
        <Dialog labelledBy="dv-player" onClose={() => setOpen(null)} className="w-[920px] !p-3 sm:!p-4">
          <div className="flex items-center justify-between gap-3 px-1 pb-3">
            <h2 id="dv-player" className="m-0 min-w-0 truncate text-[16px] leading-5 font-semibold text-[#111111]">
              {open.name} <span className="font-normal text-[#6a6a6a]">· {open.role}</span>
            </h2>
            <button
              type="button"
              onClick={() => setOpen(null)}
              aria-label="Chiudi"
              className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#111111] transition-colors duration-150 hover:bg-[#f0f0f0] ${FOCUS}`}
            >
              <Icon paths={PATHS.x} size={18} />
            </button>
          </div>
          <video
            key={open.id}
            src={open.src}
            poster={open.poster}
            controls
            autoPlay
            playsInline
            preload="metadata"
            className="block aspect-video w-full rounded-[16px] bg-[#111111]"
          />
        </Dialog>
      )}
    </div>
  )
}

function Thumb({ video, onOpen }: { video: DemoVideo; onOpen: (v: DemoVideo) => void }) {
  return (
    <button type="button" onClick={() => onOpen(video)} className={`group block w-full cursor-pointer rounded-[14px] text-left ${FOCUS}`}>
      <span className="relative block aspect-video overflow-hidden rounded-[14px] bg-[#efefef] shadow-[inset_0_0_0_1px_#e5e5e5]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={video.poster} alt="" className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]" />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-[#111111] transition-transform duration-200 ease-out group-hover:scale-105">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className="ml-0.5">
              <path fill="currentColor" d="M7 4.5v15a1 1 0 0 0 1.52.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z" />
            </svg>
          </span>
        </span>
        <span className="absolute right-2.5 bottom-2.5 rounded-[6px] bg-[rgba(17,17,17,0.75)] px-1.5 py-0.5 text-[12px] font-medium text-white tabular-nums">{video.duration}</span>
      </span>
      <span className="mt-2.5 block text-[15px] leading-5 font-semibold text-[#111111]">{video.name}</span>
      <span className="block text-[14px] leading-5 text-[#6a6a6a]">{video.role}</span>
      <span className="sr-only">Guarda il video</span>
    </button>
  )
}
