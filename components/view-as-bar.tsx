"use client"

import { useState } from "react"
import { useSession } from "next-auth/react"
import { FOCUS } from "@/components/sales-ui"

/** Ricarica tutto dalla Home: ogni pagina va riletta con gli occhi dell'altro. */
export async function switchView(userId: string | null) {
  const res = await fetch("/api/vedi-come", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId }),
  })
  if (!res.ok) throw new Error("Vista non cambiata")
  window.location.href = "/"
}

/** Avviso sempre visibile mentre Gabriele guarda il CRM come un sales («Vedi come…», lib/view-as.ts). */
export function ViewAsBar() {
  const { data: session } = useSession()
  const [leaving, setLeaving] = useState(false)
  const shown = session?.user?.viewerId ? session.user.name : null
  if (!shown) return null
  return (
    <div
      role="status"
      className="fixed bottom-5 left-1/2 z-40 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-4 rounded-full bg-[#111111] py-1.5 pr-1.5 pl-5 text-[14px] text-white shadow-[0_12px_32px_-12px_rgba(0,0,0,0.5)] duration-200 animate-in fade-in slide-in-from-bottom-2"
    >
      <span className="truncate">
        Vedi come <b className="font-semibold">{shown}</b>, sola lettura
      </span>
      <button
        type="button"
        disabled={leaving}
        onClick={() => {
          setLeaving(true)
          switchView(null).catch(() => setLeaving(false))
        }}
        className={`h-9 shrink-0 cursor-pointer rounded-full bg-white px-4 font-semibold text-[#111111] transition-colors duration-150 hover:bg-[#e8e8e8] disabled:opacity-60 ${FOCUS}`}
      >
        Torna a me
      </button>
    </div>
  )
}
