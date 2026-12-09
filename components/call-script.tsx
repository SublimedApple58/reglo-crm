"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { saveScript } from "@/lib/actions/script"
import {
  fillScript,
  SCRIPT_PROBLEMS,
  SCRIPT_STEPS,
  type ScriptLine,
  type ScriptState,
  type ScriptStepId,
  toSecondPlural,
} from "@/lib/script"

// Script di chiamata a freddo (Script.dc.html, specifiche sezione 8), nella scheda (vista Script) e nel Focus.
// Clic sul titolo o sul testo di una fase = barrata (secondo clic la toglie). Le note si salvano per autoscuola
// e finiscono nello storico in un'unica voce «Chiamata con lo script», aggiornata mentre si scrive.

const SAY = "text-[17px] leading-[1.55] text-[color:var(--c-111111)]"
const HINT = "text-[14px] leading-[1.5] text-[color:var(--c-6a6a6a)]"
const SAVE_DELAY = 700

export function CallScript({
  autoscuolaId,
  initial,
  values,
}: {
  autoscuolaId: string
  initial: ScriptState
  /** Dati che compilano le parti tra parentesi quadre: autoscuola, venditore, città, titolare. */
  values: { autoscuola: string; venditore: string; città: string; titolare: string }
}) {
  const router = useRouter()
  const [state, setState] = useState<ScriptState>(initial)
  const [failed, setFailed] = useState(false)
  const pending = useRef<ScriptState | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  async function flush() {
    const next = pending.current
    if (!next) return
    pending.current = null
    try {
      const changed = await saveScript(autoscuolaId, next)
      setFailed(false)
      // La voce di storico è cambiata: la scheda la rilegge
      if (changed) router.refresh()
    } catch {
      setFailed(true)
    }
  }

  // Uscendo dalla vista o dalla pagina si salva quello che manca
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
      void flush()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )

  function update(next: ScriptState) {
    setState(next)
    pending.current = next
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), SAVE_DELAY)
  }

  const toggle = (id: ScriptStepId) => update({ ...state, done: { ...state.done, [id]: !state.done[id] } })
  const fill = {
    ...values,
    titolare: values.titolare.split(" ")[0] ?? "",
    problema: toSecondPlural(state.notes.uncino ?? ""),
  }
  const problem = SCRIPT_PROBLEMS.find((p) => p.id === state.prob)

  return (
    <div className="flex flex-col gap-9 px-1 pt-1 pb-7">
      {SCRIPT_STEPS.map((step, i) => {
        const done = !!state.done[step.id]
        const textBox = `flex cursor-pointer flex-col gap-2.5 rounded-[8px] transition-opacity duration-200 outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--c-111111)] ${
          done ? "line-through decoration-[color:var(--c-9a9a9a)] opacity-45" : ""
        }`
        const press = (e: React.KeyboardEvent) => {
          if (e.key !== "Enter" && e.key !== " ") return
          e.preventDefault()
          toggle(step.id)
        }
        return (
          <div key={step.id} className="flex flex-col gap-2.5">
            <div
              role="button"
              tabIndex={0}
              aria-pressed={done}
              title={done ? "Clicca per togliere la barra" : "Clicca per segnarlo come fatto"}
              onClick={() => toggle(step.id)}
              onKeyDown={press}
              className={textBox}
            >
              <span className="text-[13px] font-semibold tracking-[0.4px] text-[color:var(--c-6a6a6a)] uppercase">
                {i + 1}. {step.title}
              </span>
              {step.lines.map((line, j) => (
                <Line key={j} line={line} values={fill} />
              ))}
            </div>

            {step.problems && (
              // Punto fatto: si barra tutto, anche la domanda del problema scelto
              <div className={`flex flex-col gap-2.5 transition-opacity duration-200 ${done ? "opacity-45" : ""}`}>
                <div role="group" aria-label="Problema" className="flex flex-wrap gap-1.5">
                  {SCRIPT_PROBLEMS.map((p) => {
                    const on = state.prob === p.id
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => update({ ...state, prob: on ? "" : p.id })}
                        className={`h-[34px] cursor-pointer rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--c-111111)] ${
                          // Scelta nera, anche col tema scuro (Gabriele)
                          on ? "bg-black text-white shadow-[inset_0_0_0_1px_var(--c-8a8a8a)]" : "bg-[color:var(--c-f2f2f2)] text-[color:var(--c-6a6a6a)] hover:bg-[color:var(--c-ebebeb)]"
                        }`}
                      >
                        {p.label}
                      </button>
                    )
                  })}
                </div>
                {problem && (
                  <div
                    key={problem.id}
                    className={`${SAY} duration-200 animate-in fade-in slide-in-from-top-1 ${done ? "line-through decoration-[color:var(--c-9a9a9a)]" : ""}`}
                  >
                    {`“${problem.question}”`}
                  </div>
                )}
              </div>
            )}

            {step.after && (
              <div
                role="button"
                tabIndex={0}
                aria-pressed={done}
                onClick={() => toggle(step.id)}
                onKeyDown={press}
                className={textBox}
              >
                {step.after.map((line, j) => (
                  <Line key={j} line={line} values={fill} />
                ))}
              </div>
            )}

            {step.placeholder && (
              <textarea
                rows={1}
                value={state.notes[step.id] ?? ""}
                onChange={(e) => update({ ...state, notes: { ...state.notes, [step.id]: e.target.value } })}
                placeholder={step.placeholder}
                aria-label={step.placeholder}
                className="w-full resize-none border-b border-[color:var(--c-e6e6e6)] bg-transparent py-2 text-[15px] leading-[1.5] text-[color:var(--c-111111)] transition-colors duration-150 [field-sizing:content] outline-none placeholder:text-[color:var(--c-a3a3a3)] focus:border-[color:var(--c-cfcfcf)]"
              />
            )}
          </div>
        )
      })}
      {failed && (
        <p role="alert" className="text-[14px] font-medium text-[color:var(--c-c13515)]">
          Le note dello script non sono state salvate. Controlla la connessione: riprovo al prossimo cambio.
        </p>
      )}
    </div>
  )
}

function Line({ line, values }: { line: ScriptLine; values: Partial<Record<string, string>> }) {
  const text = line.kind === "say" ? `“${line.text}”` : line.text
  return (
    <div className={line.kind === "say" ? SAY : HINT}>
      {fillScript(text, values).map((part, i) =>
        part.kind === "plain" ? (
          <span key={i}>{part.text}</span>
        ) : (
          <span
            key={i}
            className={part.kind === "filled" ? "font-bold text-[color:var(--c-111111)]" : "font-semibold text-[color:var(--c-violet)]"}
          >
            {part.text}
          </span>
        )
      )}
    </div>
  )
}
