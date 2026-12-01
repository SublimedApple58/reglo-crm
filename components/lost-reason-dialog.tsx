"use client"

import { useId, useState } from "react"
import { CloseButton, Dialog, FOCUS, Pending } from "@/components/sales-ui"

export function LostReasonDialog({
  autoscuolaName,
  onConfirm,
  onClose,
  isPending = false,
}: {
  autoscuolaName: string
  onConfirm: (reason: string) => void
  onClose: () => void
  isPending?: boolean
}) {
  const titleId = useId()
  const [reason, setReason] = useState("")
  const canConfirm = reason.trim().length > 0

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} className="w-[480px]">
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.2px] text-[#111111]">
              Sposta in «Non chiuso»
            </h2>
            <p className="mt-1.5 text-[14px] leading-[1.5] text-[#6a6a6a]">
              Scrivi perché <span className="font-semibold text-[#222222]">{autoscuolaName}</span> non ha chiuso: il
              motivo resta visibile nella scheda.
            </p>
          </div>
          <CloseButton onClick={onClose} disabled={isPending} />
        </div>
        <label className="flex flex-col gap-2 text-[14px] font-semibold text-[#222222]">
          <span>
            Motivo <span className="text-[#c13515]">*</span>
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={4}
            autoFocus
            placeholder="Es. ha scelto un altro gestionale, prezzo troppo alto, tempistiche…"
            className="w-full resize-none rounded-[14px] bg-white px-4 py-3 text-[15px] leading-[1.5] font-normal text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-150 outline-none placeholder:text-[#9a9a9a] focus:shadow-[inset_0_0_0_1.5px_#111111]"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className={`h-12 cursor-pointer rounded-full bg-white px-[22px] text-[15px] font-semibold text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-colors duration-150 hover:bg-[#f0f0f0] disabled:cursor-default ${FOCUS}`}
          >
            Annulla
          </button>
          <button
            type="button"
            onClick={() => onConfirm(reason.trim())}
            disabled={!canConfirm || isPending}
            aria-busy={isPending}
            className={`h-12 rounded-full px-[22px] text-[15px] font-semibold text-white transition-colors duration-150 ${
              canConfirm ? "cursor-pointer bg-[#111111] hover:bg-[#2b2b2b] disabled:cursor-default" : "cursor-default bg-[#d4d4d4]"
            } ${FOCUS}`}
          >
            <Pending show={isPending}>Conferma</Pending>
          </button>
        </div>
      </div>
    </Dialog>
  )
}
