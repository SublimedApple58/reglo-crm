"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { restoreAutoscuola } from "@/lib/actions/autoscuole"
import { Dot, FOCUS, OUTLINE_BUTTON, Pending } from "@/components/sales-ui"
import { getStage } from "@/lib/constants"

type Row = {
  id: string
  name: string
  town: string | null
  province: string | null
  address: string | null
  stageId: string
  deletedBy: string
  when: string
}

/** Cestino: le autoscuole eliminate, con «Ripristina» (lib/trash.ts). */
export function CestinoClient({ rows }: { rows: Row[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [restored, setRestored] = useState<{ id: string; name: string } | null>(null)
  const [, startTransition] = useTransition()

  function restore(row: Row) {
    setBusy(row.id)
    setFailed(null)
    setRestored(null)
    startTransition(async () => {
      try {
        await restoreAutoscuola(row.id)
        setRestored({ id: row.id, name: row.name })
        router.refresh()
      } catch {
        setFailed(row.id)
      }
      setBusy(null)
    })
  }

  return (
    <div className="mx-auto max-w-[720px] px-7 pt-7 pb-12 leading-[normal]">
      <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Cestino</h1>
      <p className="mt-2 text-[15px] text-[#6a6a6a]">
        Le autoscuole eliminate restano qui con tutto il loro storico, finché non le ripristini.
      </p>
      <div role="status">
        {restored && (
          <p className="mt-5 text-[15px] text-[#222222]">
            {`${restored.name} è di nuovo in Pipeline. `}
            <Link href={`/autoscuola/${restored.id}`} className={`rounded-[6px] font-semibold underline underline-offset-2 ${FOCUS}`}>
              Apri la scheda
            </Link>
          </p>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="mt-6 rounded-[20px] bg-[#f7f7f7] px-6 py-12 text-center text-[15px] text-[#6a6a6a]">
          Il cestino è vuoto
        </p>
      ) : (
        <ul className="mt-6 border-t border-[#efefef]">
          {rows.map((r) => {
            const stage = getStage(r.stageId)
            return (
              <li key={r.id} className="flex items-center gap-4 border-b border-[#efefef] py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[#111111]">{r.name}</p>
                  <p className="mt-0.5 text-[14px] text-[#6a6a6a]">
                    {r.address || [r.town, r.province].filter(Boolean).join(", ")}
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#6a6a6a]">
                    {stage && (
                      <span className="inline-flex items-center gap-1.5">
                        <Dot color={stage.color} />
                        {stage.label}
                      </span>
                    )}
                    <span>{`Eliminata da ${r.deletedBy}, ${r.when}`}</span>
                  </p>
                  {failed === r.id && (
                    <p role="alert" className="mt-1.5 text-[13px] font-medium text-[#c13515]">
                      Non ripristinata. Riprova.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => restore(r)}
                  disabled={busy !== null}
                  aria-busy={busy === r.id}
                  aria-label={`Ripristina ${r.name}`}
                  className={`h-11 shrink-0 px-[18px] text-[14px] ${OUTLINE_BUTTON}`}
                >
                  <Pending show={busy === r.id}>Ripristina</Pending>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
