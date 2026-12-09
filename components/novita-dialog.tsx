"use client"

import { useId, useRef, useState, useSyncExternalStore } from "react"
import { markNovitaSeen } from "@/lib/actions/novita"
import type { NovitaPhoto } from "@/lib/novita"
import { Dialog, FOCUS, Icon, PATHS } from "@/components/sales-ui"
import office from "./novita-office.jpg"

// Popup «Novità», alle misure del file di design (Novita.dc.html): si vede una volta sola per ogni sales.
// Il selettore Gomma / Matita viene dalle istruzioni (PDF): nel file il suo posto è vuoto.
// Sotto i 1024px l'illustrazione va sopra il testo, in scala: il file ha solo la versione larga.

const STEPS = [
  {
    tag: "Novità",
    title: "Il CRM Sales cambia faccia",
    text: "Più pulito e più veloce, per passare meno tempo a cercare e più tempo a chiamare. Ti mostro in pochi passaggi cosa cambia.",
  },
  {
    tag: "Pipeline",
    title: "Una pipeline più chiara",
    text: "C'è la nuova colonna «Da richiamare», così «Follow up» non si intasa più. Per partire puliti ti ho fissato una call: sistemiamo insieme la tua pipeline e teniamo solo le opportunità giuste. Confermamela in chat. 📆",
  },
  {
    tag: "Disponibilità",
    title: "Dicci quando ci sei",
    text: "Segna le fasce in cui lavori, così nessuno ti cerca fuori orario. (No, non siamo una grande famiglia: niente call alle 20 di venerdì.) Basta farlo una volta: si ripete ogni settimana, e puoi cambiare solo la settimana che ti serve.",
  },
  {
    tag: "The Office Gallery",
    title: "I nostri momenti epici",
    text: "Una pagina tutta nostra con le foto di quando ci vediamo, quando lavoriamo insieme e dei momenti da ricordare. Aggiungi le tue con il +.",
  },
]

const ROUND = `flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-[120ms] ${FOCUS}`
const ART = "shrink-0 duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] animate-in fade-in zoom-in-97"

// Vale finché la scheda è aperta: tornando indietro il browser può riusare la pagina di prima
let closedHere = false

const noSubscription = () => () => {}

export function NovitaDialog() {
  const titleId = useId()
  // La finestra si disegna nel body, che sul server non c'è
  const mounted = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false
  )
  const [open, setOpen] = useState(true)
  const [step, setStep] = useState(0)
  const nextRef = useRef<HTMLButtonElement>(null)
  const current = STEPS[step]
  const last = step === STEPS.length - 1

  if (!mounted || !open || closedHere) return null

  function close() {
    closedHere = true
    setOpen(false)
    // Un secondo tentativo se la rete salta; se fallisce anche quello, il popup torna al prossimo accesso
    markNovitaSeen().catch(() => markNovitaSeen().catch(() => {}))
  }

  function back() {
    // Al primo passaggio la freccia sparisce: il focus resta nella finestra
    if (step === 1) nextRef.current?.focus({ preventScroll: true })
    setStep(step - 1)
  }

  return (
    <Dialog
      labelledBy={titleId}
      onClose={close}
      backdrop="bg-[rgba(17,17,17,0.45)] backdrop-blur-[10px] p-4 sm:p-8"
      className="flex h-[720px] w-[560px] flex-col-reverse !overflow-hidden !p-0 lg:grid lg:h-[640px] lg:w-[1000px] lg:grid-cols-2"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col px-6 pt-6 pb-6 lg:px-[52px] lg:pt-14 lg:pb-11">
        <div aria-live="polite" className="min-h-0 flex-1 overflow-y-auto">
          <div
            key={step}
            className="flex flex-col duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] animate-in fade-in slide-in-from-bottom-[10px]"
          >
            <span className="self-start rounded-[12px] bg-[#ececec] px-3.5 py-2 text-[15px] font-bold text-[#111111]">
              {current.tag}
            </span>
            <h2
              id={titleId}
              className="mt-4 text-[34px] leading-[1.02] font-bold tracking-[-1.2px] text-[#111111] lg:mt-6 lg:text-[44px]"
            >
              {current.title}
            </h2>
            <p className="mt-4 text-[18px] leading-[1.55] text-[#4a4a4a] max-lg:text-[16px] lg:mt-[22px]">{current.text}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 max-lg:pt-4">
          <div className="flex flex-1 gap-1.5">
            {STEPS.map((s, i) => (
              <button
                key={s.tag}
                type="button"
                onClick={() => setStep(i)}
                aria-label={`Passaggio ${i + 1}`}
                aria-current={i === step ? "step" : undefined}
                className={`relative h-2 cursor-pointer rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] after:absolute after:-inset-x-[3px] after:-inset-y-4 ${FOCUS} ${
                  i === step ? "w-6 bg-[#111111]" : "w-2 bg-[#d4d4d4]"
                }`}
              />
            ))}
          </div>
          {step > 0 && (
            <button type="button" onClick={back} aria-label="Indietro" className={`${ROUND} bg-[#f2f2f2] text-[#111111] hover:bg-[#e9e9e9]`}>
              <Icon paths={["M5 12l14 0", "M5 12l6 6", "M5 12l6 -6"]} size={22} stroke={2} />
            </button>
          )}
          <button
            ref={nextRef}
            type="button"
            onClick={() => (last ? close() : setStep(step + 1))}
            aria-label={last ? "Iniziamo" : "Avanti"}
            className={`${ROUND} bg-[#111111] text-white hover:bg-[#2b2b2b]`}
          >
            <Icon paths={last ? PATHS.check : ["M5 12l14 0", "M13 18l6 -6", "M13 6l6 6"]} size={22} stroke={2} />
          </button>
        </div>
      </div>

      <div className="relative flex shrink-0 items-center justify-center overflow-hidden bg-[#efede7] max-lg:h-[min(280px,36dvh)]">
        <button
          type="button"
          onClick={close}
          aria-label="Chiudi"
          className={`absolute top-5 right-5 z-[5] flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[rgba(255,255,255,0.85)] text-[#111111] transition-colors duration-[120ms] hover:bg-white max-lg:top-3 max-lg:right-3 ${FOCUS}`}
        >
          <Icon paths={PATHS.x} size={20} stroke={2} />
        </button>
        {step === 0 && (
          <div
            role="img"
            aria-label="Il team"
            style={{ backgroundImage: `url(${office.src})` }}
            className={`absolute inset-0 bg-cover bg-top ${ART}`}
          />
        )}
        {step === 1 && <Calls />}
        {step === 2 && <Week />}
        {step === 3 && <Polaroids />}
      </div>
    </Dialog>
  )
}

// ── Illustrazioni ────────────────────────────────────────────────────
const CALLS = [
  { color: "#2f5fc4", photo: "1796083780083-torta.jpg", text: "Call 1:1 con Gabriele · 9:30" },
  { color: "#b0306a", photo: "1796083781236-aurora.jpg", text: "Call 1:1 con Aurora · 10:15" },
  { color: "#e07a1f", photo: "1796083781678-daniel.jpg", text: "Call 1:1 con Daniel · 11:15" },
]

function Calls() {
  return (
    <div className="max-lg:scale-[0.7]">
      <div className={`flex flex-col gap-3.5 ${ART}`}>
        {CALLS.map((call) => (
          <div
            key={call.color}
            style={{ backgroundColor: call.color }}
            className="flex w-[372px] items-center gap-3.5 rounded-[18px] px-4 py-3.5 text-white"
          >
            <span
              aria-hidden="true"
              style={{ backgroundImage: `url(/api/editor-image/editor/${call.photo})` }}
              className="h-12 w-12 shrink-0 rounded-full border-2 border-[rgba(255,255,255,0.7)] bg-[#dddddd] bg-cover bg-center"
            />
            <span className="min-w-0">
              <span className="block text-[16px] font-bold">🧹 Pulizia pipeline</span>
              <span className="mt-0.5 block text-[13px] opacity-85">{call.text}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Righe della griglia (25px l'una) in cui inizia e finisce ogni fascia. */
const WEEK: { name: string; blocks: [number, number][] }[] = [
  { name: "LUN", blocks: [[1, 5], [6, 8]] },
  { name: "MAR", blocks: [[1, 5]] },
  { name: "MER", blocks: [[2, 5], [6, 8]] },
  { name: "GIO", blocks: [[1, 4]] },
  { name: "VEN", blocks: [[0, 3]] },
]

function Week() {
  return (
    <div aria-hidden="true" className="max-lg:scale-[0.66]">
      <div className={`w-[372px] rounded-[22px] bg-white p-4 ${ART}`}>
        <div className="flex justify-end">
          <div className="flex rounded-full bg-[#f5f5f5] p-1 text-[13px]">
            <span className="flex h-8 items-center gap-1.5 px-3 font-medium text-[#8a8a8a]">
              <Icon paths={PATHS.eraser} size={15} />
              Gomma
            </span>
            <span className="flex h-8 items-center gap-1.5 rounded-full bg-white px-3 font-semibold text-[#111111]">
              <Icon paths={PATHS.pencil} size={15} />
              Matita
            </span>
          </div>
        </div>
        <div className="mt-3.5 grid grid-cols-5 gap-1.5">
          {WEEK.map((day) => (
            <div key={day.name}>
              <span className="mb-1.5 block text-center text-[11px] font-bold text-[#8a8a8a]">{day.name}</span>
              <div className="relative h-[200px] rounded-[10px] bg-[repeating-linear-gradient(to_bottom,#f0f0f0_0,#f0f0f0_1px,transparent_1px,transparent_25px)]">
                {day.blocks.map(([from, to]) => (
                  <span
                    key={from}
                    style={{ top: from * 25, height: (to - from) * 25 - 3 }}
                    className="absolute inset-x-[3px] rounded-[8px] bg-[#5b4bd6]"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const POLAROIDS: { photo: NovitaPhoto; place: string }[] = [
  { photo: "milano", place: "top-0 left-1 z-[1] w-[186px] -rotate-6" },
  { photo: "gatto", place: "top-[26px] right-1 z-[2] w-[182px] rotate-6" },
  { photo: "torta", place: "right-3.5 bottom-0 z-[3] w-[184px] -rotate-4" },
  { photo: "notaio", place: "bottom-[60px] left-[47px] z-[4] w-[196px] rotate-3" },
]

function Polaroids() {
  return (
    <div role="img" aria-label="Quattro foto del team" className="shrink-0 max-lg:scale-[0.54]">
      <div className={`relative h-[470px] w-[420px] ${ART}`}>
        {POLAROIDS.map(({ photo, place }) => (
          <div
            key={photo}
            className={`absolute rounded-[4px] bg-white px-2.5 pt-2.5 pb-[34px] shadow-[0_0_0_1px_rgba(0,0,0,0.05)] ${place}`}
          >
            <span
              style={{ backgroundImage: `url(/api/novita/${photo})` }}
              className="block aspect-square bg-[#eeeeee] bg-cover bg-center"
            />
          </div>
        ))}
      </div>
    </div>
  )
}
