"use client"

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { countWorkdays, hasHolidays, type Params, type RateId, reverseFunnel, WORKDAYS, type Workday } from "@/lib/calcolatore"
import { FOCUS, Icon, PATHS } from "@/components/sales-ui"
import { saveCalcSettings } from "@/lib/actions/focus"

// Misure, colori e disposizione del file di design (Calcolatore.dc.html), 1:1.
// Le colonne vanno una sotto l'altra quando la pagina è stretta (container query: conta anche la sidebar).

const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
const DAY_LABELS: Record<Workday, string> = { 1: "Lun", 2: "Mar", 3: "Mer", 4: "Gio", 5: "Ven" }
const GOAL_DIGITS = 6

const LABEL = "text-[12px] font-bold tracking-[1.6px] text-[#6a6a6a]"
const HINT = "mt-2.5 text-[14px] text-[#6a6a6a]"
const ARROW = `flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#222222] transition-colors duration-[120ms] hover:bg-[#f0f0f0] ${FOCUS}`
const LINE = <div className="my-8 h-px bg-[#e3e3e3]" />

// In italiano il punto delle migliaia va forzato sui numeri di quattro cifre
function num(value: number) {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")
}
function eur(value: number) {
  return `${num(value)} €`
}
function oneDecimal(value: number) {
  return String(Math.round(value * 10) / 10).replace(".", ",")
}

// ── Giorni di lavoro, ricordati su questo browser ────────────────────
const DAYS_KEY = "reglo-rfm-giorni"
const listeners = new Set<() => void>()
// Vale anche quando il browser blocca localStorage
let daysFallback: string | null = null

function readDays() {
  try {
    return localStorage.getItem(DAYS_KEY) ?? daysFallback
  } catch {
    return daysFallback
  }
}

function saveDays(days: Record<Workday, boolean>) {
  daysFallback = JSON.stringify(days)
  try {
    localStorage.setItem(DAYS_KEY, daysFallback)
  } catch {
    // resta valido finché la pagina è aperta
  }
  listeners.forEach((notify) => notify())
}

function subscribeDays(notify: () => void) {
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
  }
}

function parseDays(raw: string | null) {
  const days: Record<Workday, boolean> = { 1: true, 2: true, 3: true, 4: true, 5: true }
  try {
    const saved = raw ? JSON.parse(raw) : null
    for (const day of WORKDAYS) if (typeof saved?.[day] === "boolean") days[day] = saved[day]
  } catch {
    // valore salvato non leggibile: tutti i giorni attivi
  }
  return days
}

// ── Pagina ───────────────────────────────────────────────────────────
const daysCode = (days: Record<Workday, boolean>) => WORKDAYS.filter((d) => days[d]).join("")

export function CalcolatoreClient({
  initialMonth,
  saved,
  rates: { params, real },
}: {
  initialMonth: { year: number; month: number }
  /** Obiettivo e giorni salvati: da qui Focus e Classifica prendono gli obiettivi (sezione 10). */
  saved: { goal: number | null; days: string | null }
  /** Percentuali del mese (lib/rates.ts): `real` = quelle calcolate sui dati, le altre sono stime. */
  rates: { params: Params; real: RateId[] }
}) {
  const [{ year, month }, setMonth] = useState(initialMonth)
  const [goal, setGoal] = useState(saved.goal ?? 580)
  const [daily, setDaily] = useState(true)
  const [info, setInfo] = useState<string | null>(null)
  const selected = parseDays(useSyncExternalStore(subscribeDays, readDays, () => null))
  const lastSaved = useRef(saved.goal != null ? `${saved.goal}|${saved.days ?? "12345"}` : "")

  // I giorni salvati sul server valgono anche su un altro computer
  useEffect(() => {
    if (saved.days == null) return
    const days = Object.fromEntries(WORKDAYS.map((d) => [d, saved.days!.includes(String(d))])) as Record<Workday, boolean>
    if (daysCode(parseDays(readDays())) !== saved.days) saveDays(days)
  }, [saved.days])

  // Obiettivo e giorni si salvano da soli, poco dopo l'ultima modifica
  const code = `${goal}|${daysCode(selected)}`
  useEffect(() => {
    if (code === lastSaved.current || (!lastSaved.current && code === "580|12345")) return
    const id = setTimeout(() => {
      lastSaved.current = code
      void saveCalcSettings(goal, daysCode(selected)).catch(() => {
        lastSaved.current = ""
      })
    }, 800)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  function shiftMonth(delta: number) {
    setMonth((m) => {
      const index = m.year * 12 + m.month + delta
      return { year: Math.floor(index / 12), month: index % 12 }
    })
  }

  const days = countWorkdays(year, month, selected)
  const daysText = `${days} ${days === 1 ? "giorno" : "giorni"}`
  const workdaysText = `${daysText} ${days === 1 ? "lavorativo" : "lavorativi"}`
  const monthName = MONTHS[month]
  const { gross, income, deals, demos, appointments, calls } = reverseFunnel(goal, params)
  const perPeriod = (value: number) => (daily ? oneDecimal(value / Math.max(days, 1)) : num(value))

  const rows = [
    {
      id: "lorda",
      label: "Provvigione lorda",
      value: eur(gross),
      about: "Come si calcola la provvigione lorda",
      why: `Su ogni 100 € di provvigione te ne restano circa ${params.net}: il resto sono tasse e contributi.`,
    },
    {
      id: "incassato",
      label: "Incassato da portare",
      value: eur(income),
      about: "Come si calcola l'incassato",
      why: "Scaglioni progressivi sull'incassato del mese, senza IVA: 10% fino a 1.500 €, 20% fino a 4.000 €, 35% oltre.",
    },
    {
      id: "contratti",
      label: "Contratti da chiudere",
      value: num(deals),
      about: "Come si calcolano i contratti",
      why: `Il contratto annuale medio vale ${eur(params.contract)}.`,
    },
    {
      id: "demo",
      label: daily ? "Demo al giorno" : "Demo da fare",
      value: perPeriod(demos),
      about: "Come si calcolano le demo",
      why: `Firmano ${oneDecimal(params.close)} autoscuole su 100 demo. Alla demo si presentano ${oneDecimal(params.show)} su 100 appuntamenti.`,
    },
    {
      id: "chiamate",
      label: daily ? "Chiamate al giorno" : "Chiamate da fare",
      value: perPeriod(calls),
      about: "Come si calcolano le chiamate",
      why: `Fissano un appuntamento ${oneDecimal(params.set)} su 100 di chi risponde, e rispondono ${oneDecimal(params.answer)} su 100 chiamate.`,
    },
  ]

  const paramRows: [string, string, RateId?][] = [
    ["Contratto annuale medio", eur(params.contract)],
    ["Rispondono, su 100 chiamate", oneDecimal(params.answer), "answer"],
    ["Fissano un appuntamento, su 100 risposte", oneDecimal(params.set), "set"],
    ["Si presentano, su 100 appuntamenti", oneDecimal(params.show), "show"],
    ["Firmano, su 100 demo", oneDecimal(params.close), "close"],
  ]

  const period =
    goal <= 0
      ? "Scrivi quanto vuoi guadagnare"
      : !days
        ? "Scegli almeno un giorno"
        : daily
          ? `In media al giorno, su ${daysText} a ${monthName}`
          : `A ${monthName}, su ${workdaysText}`

  return (
    <div className="min-h-full bg-white leading-[normal] text-[#222222]">
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-14 sm:px-7">
        <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Calcolatore</h1>
        <p className="mt-1.5 text-[15px] text-[#6a6a6a]">
          Parti da quanto vuoi guadagnare: il calcolo risale fino alle chiamate da fare.
        </p>

        <div className="@container mt-7">
          <div className="grid rounded-[28px] shadow-[inset_0_0_0_1px_#e3e3e3] @min-[860px]:grid-cols-2">
            <div className="min-w-0 border-b border-[#e3e3e3] px-5 pt-7 pb-7 @min-[560px]:px-10 @min-[560px]:pt-10 @min-[560px]:pb-9 @min-[860px]:border-r @min-[860px]:border-b-0">
              <div className="@container">
                <div className="grid gap-x-6 gap-y-7 @min-[455px]:grid-cols-2">
                  <div>
                    <div className={LABEL}>MESE</div>
                    <div className="mt-3 flex h-14 items-center gap-1.5 rounded-[14px] px-2 shadow-[inset_0_0_0_1px_#dddddd]">
                      <button type="button" aria-label="Mese precedente" onClick={() => shiftMonth(-1)} className={ARROW}>
                        <Icon paths={PATHS.left} size={18} />
                      </button>
                      <span aria-live="polite" className="flex-1 text-center text-[17px] font-semibold text-[#111111]">
                        {`${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${year}`}
                      </span>
                      <button type="button" aria-label="Mese successivo" onClick={() => shiftMonth(1)} className={ARROW}>
                        <Icon paths={PATHS.right} size={18} />
                      </button>
                    </div>
                    <div className={HINT}>{`${workdaysText}${hasHolidays(year, month) ? ", festività già tolte" : ""}`}</div>
                  </div>
                  <div>
                    <div className={LABEL}>IN PIÙ DEL FISSO</div>
                    <label className="mt-3 flex h-14 cursor-text items-center gap-3 rounded-[14px] px-4 shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-[120ms] focus-within:shadow-[inset_0_0_0_1.5px_#111111]">
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold text-[#8a8a8a] shadow-[inset_0_0_0_1.5px_#c9c9c9]"
                      >
                        €
                      </span>
                      <GoalInput value={goal} onChange={setGoal} />
                    </label>
                    <div className={HINT}>{`Netti al mese, oltre ai ${eur(params.fixed)} di fisso`}</div>
                  </div>
                </div>
              </div>

              {LINE}

              <div className={LABEL}>GIORNI IN CUI LAVORI</div>
              <div role="group" aria-label="Giorni in cui lavori" className="mt-3 grid grid-cols-5 gap-2">
                {WORKDAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={selected[day]}
                    onClick={() => saveDays({ ...selected, [day]: !selected[day] })}
                    className={`h-12 cursor-pointer rounded-full text-[15px] font-semibold transition-[background-color,color,box-shadow] duration-150 ${FOCUS} ${
                      selected[day]
                        ? "bg-[#111111] text-white"
                        : "bg-white text-[#8a8a8a] shadow-[inset_0_0_0_1px_#dddddd] hover:bg-[#f0f0f0]"
                    }`}
                  >
                    {DAY_LABELS[day]}
                  </button>
                ))}
              </div>

              {LINE}

              <div className={LABEL}>
                PARAMETRI ATTUALI <span className="font-medium tracking-[0.4px]">{`(${MONTHS[initialMonth.month]} ${initialMonth.year})`}</span>
              </div>
              <p className="mt-2 text-[14px] leading-[1.45] text-[#6a6a6a]">
                Dai risultati veri del team negli ultimi tre mesi. Si aggiornano il primo di ogni mese; dove i dati sono ancora pochi resta la stima.
              </p>
              <dl className="mt-2">
                {paramRows.map(([label, value, id]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-3 border-b border-[#f0f0f0] py-2.5 text-[14px] text-[#6a6a6a]"
                  >
                    <dt>{id && !real.includes(id) ? `${label} (stima)` : label}</dt>
                    <dd className="font-semibold whitespace-nowrap text-[#111111]">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="flex min-w-0 flex-col px-5 pt-7 pb-7 @min-[560px]:px-10 @min-[560px]:pt-10 @min-[560px]:pb-9">
              <div className="flex items-center justify-between gap-3">
                <h2 className={LABEL}>RISULTATO</h2>
                <button
                  type="button"
                  onClick={() => setDaily((v) => !v)}
                  className={`relative h-9 cursor-pointer rounded-[10px] bg-[#f0f0f0] px-3.5 text-[14px] font-medium text-[#222222] after:absolute after:-inset-1 ${FOCUS}`}
                >
                  {daily ? "vedi al mese" : "vedi al giorno"}
                </button>
              </div>

              <div className="mt-4">
                {rows.map((row) => (
                  <div key={row.id} className="flex min-h-[61px] items-center justify-between gap-3 border-b border-[#efefef]">
                    <span className="relative flex items-center gap-2.5 text-[16px] text-[#6a6a6a]">
                      {row.label}
                      <InfoTip
                        about={row.about}
                        text={row.why}
                        open={info === row.id}
                        onShow={() => setInfo(row.id)}
                        onHide={() => setInfo((current) => (current === row.id ? null : current))}
                      />
                    </span>
                    <span className="text-[18px] font-bold whitespace-nowrap text-[#111111] tabular-nums">{row.value}</span>
                  </div>
                ))}
              </div>

              <div className="min-h-6 flex-1" />
              <div className="mb-7 h-px bg-[#e3e3e3]" />

              <div
                aria-live="polite"
                className="flex items-center justify-between gap-4 rounded-[22px] p-5 shadow-[inset_0_0_0_1.5px_#dddddd] @min-[560px]:p-7"
              >
                <div>
                  <div className="text-[22px] font-bold tracking-[-0.3px] text-[#111111]">Appuntamenti da prendere</div>
                  <div className="mt-1 text-[14px] text-[#6a6a6a]">{period}</div>
                </div>
                <div className="text-[64px] leading-none font-bold tracking-[-2px] text-[#111111] tabular-nums">
                  {perPeriod(appointments)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Cifre con il punto delle migliaia; il cursore resta dov'è anche quando il punto si sposta. */
function GoalInput({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  // Quante cifre ci sono a destra del cursore
  const after = useRef<number | null>(null)

  useLayoutEffect(() => {
    const input = ref.current
    if (!input || after.current === null) return
    let position = input.value.length
    for (let left = after.current; left > 0 && position > 0; position--) {
      if (/\d/.test(input.value[position - 1])) left--
    }
    input.setSelectionRange(position, position)
    after.current = null
  })

  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={num(value)}
      onChange={(e) => {
        const { value: text, selectionStart } = e.target
        after.current = text.slice(selectionStart ?? text.length).replace(/\D/g, "").length
        const digits = text.replace(/\D/g, "").replace(/^0+/, "")
        onChange(digits.length > GOAL_DIGITS ? value : Number(digits))
      }}
      aria-label="Netto in più del fisso, al mese"
      className="h-full min-w-0 flex-1 bg-transparent text-[18px] font-semibold text-[#111111] outline-none"
    />
  )
}

/** Pallino «i»: la spiegazione si apre al passaggio del mouse, con la tastiera o toccandolo. */
function InfoTip({
  about,
  text,
  open,
  onShow,
  onHide,
}: {
  about: string
  text: string
  open: boolean
  onShow: () => void
  onHide: () => void
}) {
  const id = useId()
  const ref = useRef<HTMLButtonElement>(null)
  const hide = useRef(onHide)

  useEffect(() => {
    hide.current = onHide
  })

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) hide.current()
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") hide.current()
    }
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [open])

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={about}
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => e.pointerType === "mouse" && onShow()}
        onPointerLeave={(e) => e.pointerType === "mouse" && onHide()}
        onFocus={onShow}
        onBlur={onHide}
        onClick={onShow}
        className={`relative flex h-6 w-6 shrink-0 cursor-default items-center justify-center rounded-full bg-[#efefef] text-[12px] font-bold text-[#6a6a6a] after:absolute after:-inset-2.5 ${FOCUS}`}
      >
        i
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="pointer-events-none absolute top-[calc(100%+8px)] left-0 z-[5] w-[288px] max-w-[calc(100vw-72px)] rounded-[14px] bg-[#111111] px-3.5 py-3 text-[13px] leading-[1.45] text-white duration-[160ms] animate-in fade-in slide-in-from-bottom-1"
        >
          {text}
        </span>
      )}
    </>
  )
}
