"use client"

import { useId, useState } from "react"
import { CloseButton, Dialog, FOCUS, Icon, PATHS, Pending } from "@/components/sales-ui"
import { MONTHS_IT, TRIAL_DAYS, TRIAL_DAYS_MAX } from "@/lib/constants"
import { reasonText, type StagePrompt } from "@/lib/stage-rules"

// Finestra di Main.dc.html (showLost) per Non chiuso, Non valido, In prova e Da risentire più avanti, 1:1.
// La card cambia stato solo dopo Conferma.

export type StageMoveValue = { lostReason?: string; trialDays?: number; recontactMonth?: number }

const WEEKDAYS_LONG = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"]

const CHIP = "h-10 cursor-pointer rounded-full px-4 text-[14px] font-semibold transition-colors duration-150"
const MONTH_CHIP = "h-10 cursor-pointer rounded-[12px] text-[14px] font-semibold capitalize transition-colors duration-150"
const ON = "bg-[#111111] text-white"
const OFF = "bg-white text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] hover:bg-[#f7f7f7]"
const ROUND =
  "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-colors duration-150 hover:bg-[#f0f0f0]"

export function StageMoveDialog({
  prompt,
  autoscuolaName,
  onConfirm,
  onClose,
  isPending = false,
}: {
  prompt: StagePrompt
  autoscuolaName: string
  onConfirm: (value: StageMoveValue) => void
  onClose: () => void
  isPending?: boolean
}) {
  const titleId = useId()
  const [option, setOption] = useState("")
  const [note, setNote] = useState("")
  const [days, setDays] = useState<number>(TRIAL_DAYS)
  const [month, setMonth] = useState<number | null>(null)

  const canConfirm = prompt.kind === "reason" ? !!option : prompt.kind === "month" ? month != null : true

  function confirm() {
    if (!canConfirm || isPending) return
    if (prompt.kind === "reason") onConfirm({ lostReason: reasonText(option, prompt.note ? note : "") })
    else if (prompt.kind === "trial") onConfirm({ trialDays: days })
    else if (month != null) onConfirm({ recontactMonth: month })
  }

  const end = new Date()
  end.setDate(end.getDate() + days)

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} className="w-[480px]">
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.2px] text-[#111111]">
              {prompt.title}
            </h2>
            <p className="mt-1.5 text-[14px] leading-[1.5] text-[#6a6a6a]">
              <span className="font-semibold text-[#222222]">{autoscuolaName}</span>: {prompt.text}
            </p>
          </div>
          <CloseButton onClick={onClose} disabled={isPending} />
        </div>

        {prompt.kind === "reason" && (
          <>
            <div className="flex flex-col gap-2.5">
              <span className="text-[14px] font-semibold text-[#222222]">
                Motivo <span className="text-[#c13515]">*</span>
              </span>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Motivo">
                {prompt.options.map((o) => (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={option === o}
                    onClick={() => setOption(o)}
                    className={`${CHIP} ${option === o ? ON : OFF} ${FOCUS}`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
            {prompt.note && (
              <label className="flex flex-col gap-2">
                <span className="text-[14px] font-semibold text-[#222222]">
                  Nota <span className="font-medium text-[#8a8a8a]">(facoltativa)</span>
                </span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="Aggiungi dettagli, se servono"
                  className="w-full resize-none rounded-[14px] bg-white px-4 py-3 text-[15px] leading-[1.5] text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-150 outline-none placeholder:text-[#9a9a9a] focus:shadow-[inset_0_0_0_1.5px_#111111]"
                />
              </label>
            )}
          </>
        )}

        {prompt.kind === "month" && (
          <div className="flex flex-col gap-2.5">
            <span className="text-[14px] font-semibold text-[#222222]">
              Quando ricontattarli <span className="text-[#c13515]">*</span>
            </span>
            <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Mese di ricontatto">
              {MONTHS_IT.map((m, i) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={month === i}
                  onClick={() => setMonth(i)}
                  className={`${MONTH_CHIP} ${month === i ? ON : OFF} ${FOCUS}`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        )}

        {prompt.kind === "trial" && (
          <div className="flex flex-col gap-2.5">
            <span className="text-[14px] font-semibold text-[#222222]">Durata della prova</span>
            <div className="flex items-center gap-4 rounded-[18px] py-3 pr-3 pl-[18px] shadow-[inset_0_0_0_1px_#dddddd]">
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="text-[17px] font-bold text-[#111111] tabular-nums">{days} giorni</span>
                <span className="text-[13px] text-[#6a6a6a]">
                  Finisce {WEEKDAYS_LONG[end.getDay()]} {end.getDate()} {MONTHS_IT[end.getMonth()]}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setDays((d) => Math.max(1, d - 1))}
                aria-label="Un giorno in meno"
                className={`${ROUND} ${FOCUS}`}
              >
                <Icon paths={["M5 12h14"]} size={18} />
              </button>
              <button
                type="button"
                onClick={() => setDays((d) => Math.min(TRIAL_DAYS_MAX, d + 1))}
                aria-label="Un giorno in più"
                className={`${ROUND} ${FOCUS}`}
              >
                <Icon paths={PATHS.plus} size={18} />
              </button>
            </div>
          </div>
        )}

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
            onClick={confirm}
            aria-disabled={!canConfirm}
            aria-busy={isPending}
            className={`h-12 rounded-full px-[22px] text-[15px] font-semibold text-white transition-colors duration-150 ${
              canConfirm ? "cursor-pointer bg-[#111111] hover:bg-[#2b2b2b]" : "cursor-default bg-[#d4d4d4]"
            } ${FOCUS}`}
          >
            <Pending show={isPending}>Conferma</Pending>
          </button>
        </div>
      </div>
    </Dialog>
  )
}
