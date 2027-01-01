"use client"

import { useId, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { type PendingDemo, saveDemoOutcome } from "@/lib/actions/demo-outcome"
import { DEMO_OUTCOMES, type DemoOutcome, isDemo, MAX_MINUTES, MIN_MINUTES } from "@/lib/demo-outcome"
import { wallLabel } from "@/lib/rome-time"
import { CloseButton, Dialog, FOCUS, Icon, PATHS, Pending, ROUND_OUTLINE, SOLID_BUTTON } from "@/components/sales-ui"

const STEP = 5
const MINUS = ["M5 12h14"]

/**
 * «Com'è andata?»: esito e durata vera di una demo finita, per il report settimanale.
 * Con `done` l'esito è già «Fatta» (spostata in Post demo): si chiede solo la durata. Chiudendo, resta nella Home.
 */
export function DemoOutcomeDialog({ demo, done = false, onClose }: { demo: PendingDemo; done?: boolean; onClose: () => void }) {
  const titleId = useId()
  const router = useRouter()
  const [outcome, setOutcome] = useState<DemoOutcome | null>(done ? "fatta" : null)
  const [minutes, setMinutes] = useState(demo.planned)
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()
  const demoEvent = isDemo(demo.title)
  const hint = done
    ? ""
    : outcome === "spostata"
      ? "Cambia l’orario nel Calendario: dopo il nuovo appuntamento te lo richiedo."
      : demoEvent && outcome === "no_show"
        ? "L’autoscuola passa in No show."
        : demoEvent && outcome === "fatta"
          ? "L’autoscuola passa in Post demo."
          : ""

  function save() {
    if (!outcome) return
    setError("")
    startTransition(async () => {
      try {
        await saveDemoOutcome(demo.id, outcome, outcome === "fatta" ? minutes : null)
        router.refresh()
        onClose()
      } catch {
        setError("Non salvato. Controlla la connessione e riprova.")
      }
    })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} className="w-[440px]">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.2px] text-[#111111]">
            {done ? "Quanto è durata la demo?" : "Com’è andata?"}
          </h2>
          <p className="mt-1 text-[15px] text-[#6a6a6a]">{`${demo.name}, ${wallLabel(demo.wall)}`}</p>
        </div>
        <CloseButton onClick={onClose} disabled={isPending} />
      </div>
      {!done && <div role="radiogroup" aria-labelledby={titleId} className="mt-5 flex flex-col gap-2">
        {DEMO_OUTCOMES.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={outcome === o.id}
            disabled={isPending}
            onClick={() => setOutcome(o.id)}
            className={`flex h-12 cursor-pointer items-center justify-between rounded-[16px] px-4 text-left text-[15px] font-semibold transition-colors duration-150 ${
              outcome === o.id ? "bg-[#111111] text-white" : "bg-white text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] hover:bg-[#f7f7f7]"
            } ${FOCUS}`}
          >
            {o.label}
            {outcome === o.id && <Icon paths={PATHS.check} size={18} />}
          </button>
        ))}
      </div>}
      {/* Altezza fissa: scegliendo l'esito la finestra non salta */}
      <div className="my-4 flex h-[72px] flex-col justify-center gap-2">
        {outcome === "fatta" && (
          <div className="flex items-center justify-between gap-4 duration-200 animate-in fade-in">
            <span className="text-[15px] font-medium text-[#222222]">{done ? "Durata vera" : "Quanto è durata davvero"}</span>
            <span className="flex items-center gap-2">
              <button
                type="button"
                aria-label="5 minuti in meno"
                disabled={isPending || minutes <= MIN_MINUTES}
                onClick={() => setMinutes((m) => Math.max(MIN_MINUTES, m - STEP))}
                className={`h-10 w-10 disabled:opacity-40 ${ROUND_OUTLINE}`}
              >
                <Icon paths={MINUS} size={16} />
              </button>
              <span aria-live="polite" className="w-[72px] text-center text-[16px] font-semibold text-[#111111] tabular-nums">
                {minutes} min
              </span>
              <button
                type="button"
                aria-label="5 minuti in più"
                disabled={isPending || minutes >= MAX_MINUTES}
                onClick={() => setMinutes((m) => Math.min(MAX_MINUTES, m + STEP))}
                className={`h-10 w-10 disabled:opacity-40 ${ROUND_OUTLINE}`}
              >
                <Icon paths={PATHS.plus} size={16} />
              </button>
            </span>
          </div>
        )}
        {hint && <p className="text-[14px] text-[#6a6a6a]">{hint}</p>}
      </div>
      {error && (
        <p role="alert" className="mb-3 text-[14px] font-medium text-[#c13515]">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={save}
        disabled={!outcome || isPending}
        aria-busy={isPending}
        className={`h-12 w-full text-[15px] ${SOLID_BUTTON} ${outcome ? "" : "bg-[#d4d4d4]"}`}
      >
        <Pending show={isPending}>Salva</Pending>
      </button>
    </Dialog>
  )
}
