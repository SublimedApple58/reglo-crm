"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { buildMetrics, MeasureId } from "@/lib/metrics-data"
import type { RateId } from "@/lib/calcolatore"
import { MONTHS_IT } from "@/lib/constants"
import { FOCUS, Icon, PATHS, ROUND_OUTLINE, SegmentedTabs } from "@/components/sales-ui"

// Metriche e KPI (Gabriele, 1/1/2027): il mese, le percentuali dei passaggi, l'andamento, i motivi di Non chiuso.

type Metrics = Awaited<ReturnType<typeof buildMetrics>>

const CARD = "rounded-[22px] bg-white p-5 shadow-[inset_0_0_0_1px_#ececec] sm:p-6"
const TITLE = "text-[17px] font-bold text-[#111111]"

const MEASURES: { value: MeasureId; label: string }[] = [
  { value: "calls", label: "Chiamate" },
  { value: "appointments", label: "Appuntamenti" },
  { value: "demos", label: "Demo fatte" },
  { value: "customers", label: "Clienti nuovi" },
]
const STEPS: { id: RateId; label: string; of: string; empty: string }[] = [
  { id: "answer", label: "Rispondono", of: "chiamate in Focus", empty: "Nessuna chiamata in Focus in questo mese" },
  { id: "set", label: "Fissano un appuntamento", of: "risposte in Focus", empty: "Nessuna risposta in Focus in questo mese" },
  { id: "show", label: "Si presentano alla demo", of: "demo con l’esito segnato", empty: "Nessuna demo con l’esito segnato" },
  { id: "close", label: "Firmano dopo la demo", of: "autoscuole che hanno fatto la demo", empty: "Nessuna demo fatta in questo mese" },
]

const monthName = (month: string) => MONTHS_IT[Number(month.slice(5)) - 1]
const title = (month: string) => {
  const name = monthName(month)
  return `${name[0].toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`
}
const shift = (month: string, n: number) => {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + n
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`
}
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")
const percent = (value: number) => `${String(value < 10 ? Math.round(value * 10) / 10 : Math.round(value)).replace(".", ",")}%`

export function MetricheClient({ month, current, first, team, series, rates, usual, reasons, written }: Metrics) {
  const router = useRouter()
  const [moving, startMove] = useTransition()
  const [measure, setMeasure] = useState<MeasureId>("calls")
  const go = (n: number) => startMove(() => router.push(`/metriche?mese=${shift(month, n)}`))

  return (
    <div className="mx-auto max-w-[1060px] px-4 pt-8 pb-16 leading-[normal] text-[#222222] sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Metriche e KPI</h1>
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => go(-1)} disabled={moving || month <= first} aria-label="Mese precedente" className={`h-10 w-10 disabled:cursor-default disabled:opacity-35 ${ROUND_OUTLINE}`}>
            <Icon paths={PATHS.left} size={18} />
          </button>
          <span aria-live="polite" className="min-w-[140px] text-center text-[15px] font-semibold text-[#111111]">
            {title(month)}
          </span>
          <button type="button" onClick={() => go(1)} disabled={moving || month >= current} aria-label="Mese successivo" className={`h-10 w-10 disabled:cursor-default disabled:opacity-35 ${ROUND_OUTLINE}`}>
            <Icon paths={PATHS.right} size={18} />
          </button>
        </div>
      </div>
      <p className="mt-2 text-[15px] text-[#6a6a6a]">
        {`${team ? "I numeri di tutto il team" : "I tuoi numeri"}${month === current ? ", mese in corso" : ""}.`}
      </p>

      <div className={`transition-opacity duration-200 ${moving ? "opacity-40" : ""}`}>
        <ul className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {MEASURES.map((m) => {
            const now = series[m.value].at(-1)!
            const before = series[m.value].at(-2)!
            return (
              <li key={m.value} className={CARD}>
                <span className="text-[14px] font-medium text-[#6a6a6a]">{m.label}</span>
                <span className="mt-2 block text-[32px] leading-none font-bold tracking-[-0.5px] text-[#111111] tabular-nums">
                  {now.n === null ? "–" : num(now.n)}
                </span>
                <span className="mt-2.5 block text-[13px] text-[#6a6a6a]">
                  {now.n === null ? "Non si registravano" : before.n === null ? `${capital(monthName(before.month))} non registrato` : `${num(before.n)} a ${monthName(before.month)}`}
                </span>
              </li>
            )
          })}
        </ul>

        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          <section className={CARD}>
            <h2 className={TITLE}>Dalla chiamata alla firma</h2>
            <ul className="mt-5 flex flex-col gap-5">
              {STEPS.map((s) => {
                const { done, of } = rates[s.id]
                const value = of ? (done / of) * 100 : null
                const expected = usual.params[s.id]
                return (
                  <li key={s.id}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-semibold text-[#222222]">{s.label}</span>
                      <span className="text-[17px] font-bold text-[#111111] tabular-nums">{value === null ? "–" : percent(value)}</span>
                    </div>
                    <div aria-hidden="true" className="relative mt-2 h-2 rounded-full bg-[#f0f0f0]">
                      <span className="absolute inset-y-0 left-0 rounded-full bg-[#111111]" style={{ width: `${Math.min(100, value ?? 0)}%` }} />
                      <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-[#3b3fb0]" style={{ left: `${expected}%` }} />
                    </div>
                    <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-[13px] text-[#6a6a6a]">
                      <span>{of ? `${num(done)} su ${num(of)} ${s.of}` : s.empty}</span>
                      <span className="text-[#3b3fb0]">{`${usual.real.includes(s.id) ? "Di solito" : "Stima"} ${percent(expected)}`}</span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className={CARD}>
            <h2 className={TITLE}>Perché non chiudono</h2>
            {reasons.length === 0 ? (
              <p className="mt-4 text-[15px] text-[#6a6a6a]">Nessuna autoscuola in Non chiuso.</p>
            ) : (
              <ul className="mt-5 flex flex-col gap-4">
                {reasons.map((r) => (
                  <li key={r.label}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[15px] font-semibold text-[#222222]">{r.label}</span>
                      <span className="text-[15px] font-bold text-[#111111] tabular-nums">{r.n}</span>
                    </div>
                    <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-[#f0f0f0]">
                      <span className="block h-full rounded-full bg-[#111111]" style={{ width: `${(r.n / reasons[0].n) * 100}%` }} />
                    </div>
                    {r.label === "Altro" && written.length > 0 && (
                      <details className="group mt-2">
                        <summary className={`relative w-fit cursor-pointer list-none rounded-[6px] text-[13px] font-semibold text-[#222222] underline-offset-[3px] after:absolute after:-inset-2 hover:underline [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                          Leggi i motivi scritti a mano
                          <Icon paths={PATHS.down} size={14} className="ml-1 inline transition-transform duration-200 group-open:rotate-180" />
                        </summary>
                        <ul className="mt-3 flex max-h-[320px] flex-col gap-3 overflow-y-auto pr-2 [scrollbar-width:thin]">
                          {written.map((w) => (
                            <li key={w.id} className="text-[14px] leading-[1.45]">
                              <Link href={`/autoscuola/${w.id}`} prefetch={false} className={`rounded-[6px] font-semibold text-[#111111] underline-offset-[3px] hover:underline ${FOCUS}`}>
                                {w.name}
                              </Link>
                              <p className="text-[#6a6a6a]">{w.text}</p>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-5 text-[13px] text-[#6a6a6a]">Tutte le autoscuole oggi in Non chiuso, non solo di questo mese.</p>
          </section>
        </div>

        <section className={`mt-4 ${CARD}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className={TITLE}>Andamento</h2>
            <SegmentedTabs label="Numero da vedere" value={measure} onChange={setMeasure} options={MEASURES} className="h-11 w-full sm:w-[520px]" />
          </div>
          <Chart points={series[measure]} />
        </section>
      </div>
    </div>
  )
}

const capital = (text: string) => `${text[0].toUpperCase()}${text.slice(1)}`

function Chart({ points }: { points: { month: string; n: number | null }[] }) {
  const top = Math.max(1, ...points.map((p) => p.n ?? 0))
  return (
    <ul className="mt-7 grid grid-cols-6 gap-2 sm:gap-5">
      {points.map((p) => (
        <li key={p.month} className="flex flex-col items-center">
          <span className="flex h-[180px] w-full max-w-[88px] flex-col items-center justify-end">
            <span className={`mb-2 text-[15px] tabular-nums ${p.n === null ? "text-[#8a8a8a]" : "font-bold text-[#111111]"}`}>{p.n === null ? "–" : num(p.n)}</span>
            <span
              aria-hidden="true"
              className={`w-full rounded-[8px] transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${p.n ? "bg-[#111111]" : "bg-[#ececec]"}`}
              style={{ height: p.n ? Math.max(4, (p.n / top) * 148) : 2 }}
            />
          </span>
          <span className="mt-2.5 text-[13px] text-[#6a6a6a] capitalize">
            {monthName(p.month).slice(0, 3)}
            {p.n === null && <span className="sr-only">: non registrato</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}
