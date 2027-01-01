"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { addDays, dayLabel } from "@/lib/availability"
import type { getReport } from "@/lib/actions/report"
import { setTimeOff } from "@/lib/actions/report"
import { clock, FIRST_FULL_WEEK, FIRST_WEEK, type Flag, hoursText, type Kind, type PersonWeek, WEEK_DAYS, weekTitle } from "@/lib/report"
import { Dot, FOCUS, Icon, PATHS, ROUND_OUTLINE, SalesAvatar } from "@/components/sales-ui"

type Report = Awaited<ReturnType<typeof getReport>>
type PersonRow = Report["rows"][number]

const KINDS: { id: Kind; label: string; color: string }[] = [
  { id: "calls", label: "Chiamate", color: "#111111" },
  { id: "demo", label: "Demo e incontri", color: "#3b3fb0" },
  { id: "meeting", label: "Riunioni con voi", color: "#94a3b8" },
  { id: "admin", label: "Note e sistemazioni", color: "#c9c9c9" },
]
const colorOf = (kind: Kind) => KINDS.find((k) => k.id === kind)!.color
const FULL_DAYS = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"]
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function ReportClient({ week, current, closed, rows }: Report) {
  const router = useRouter()
  const [moving, startMove] = useTransition()
  const [open, setOpen] = useState<string | null>(null)
  const live = week === current

  const go = (weeks: number) => startMove(() => router.push(`/admin/report?settimana=${addDays(week, weeks * 7)}`))

  return (
    <div className="mx-auto max-w-[1060px] px-4 pt-8 pb-16 leading-[normal] text-[#222222] sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Report</h1>
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => go(-1)} disabled={moving || week <= FIRST_WEEK} aria-label="Settimana precedente" className={`h-10 w-10 disabled:cursor-default disabled:opacity-35 ${ROUND_OUTLINE}`}>
            <Icon paths={PATHS.left} size={18} />
          </button>
          <span className="min-w-[190px] text-center text-[15px] font-semibold text-[#111111]">{weekTitle(week)}</span>
          <button type="button" onClick={() => go(1)} disabled={moving || live} aria-label="Settimana successiva" className={`h-10 w-10 disabled:cursor-default disabled:opacity-35 ${ROUND_OUTLINE}`}>
            <Icon paths={PATHS.right} size={18} />
          </button>
        </div>
      </div>
      <p className="mt-2 max-w-[640px] text-[15px] leading-[1.5] text-[#6a6a6a]">
        {week < FIRST_FULL_WEEK
          ? "Dati parziali: durata delle chiamate, esito delle demo e cambi di orario si registrano dal 1 gennaio 2027."
          : live
            ? "Settimana in corso: i numeri cambiano fino a domenica."
            : closed
              ? "Settimana chiusa. Le telefonate fatte fuori dal CRM qui non si vedono."
              : "Settimana finita, si chiude domattina."}
      </p>

      <ul className={`mt-7 flex flex-col gap-4 transition-opacity duration-200 ${moving ? "opacity-40" : ""}`}>
        {rows.map((r) => (
          <PersonCard key={r.person.id} row={r} live={live} open={open === r.person.id} onToggle={() => setOpen((o) => (o === r.person.id ? null : r.person.id))} />
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[#6a6a6a]">
        {KINDS.map((k) => (
          <span key={k.id} className="inline-flex items-center gap-2">
            <Dot color={k.color} />
            {k.label}
          </span>
        ))}
      </div>
    </div>
  )
}

function PersonCard({ row, live, open, onToggle }: { row: PersonRow; live: boolean; open: boolean; onToggle: () => void }) {
  const { person, data, trend } = row
  const missing = data.target - data.worked
  const scale = Math.max(data.target, data.worked, 1)
  const r = data.results
  return (
    <li className="rounded-[22px] bg-white shadow-[inset_0_0_0_1px_#ececec]">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`block w-full cursor-pointer rounded-[22px] p-5 text-left transition-colors duration-150 hover:bg-[#fafafa] sm:p-6 ${FOCUS}`}
      >
        <span className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <SalesAvatar person={person} size={40} />
          <span className="min-w-0 flex-1 text-[17px] font-bold text-[#111111]">{person.name}</span>
          <span className="text-right">
            <span className="block text-[20px] font-bold text-[#111111] tabular-nums">
              {hoursText(data.worked)}
              <span className="text-[15px] font-medium text-[#6a6a6a]">{` di ${hoursText(data.target)}`}</span>
            </span>
            {!live && missing > 0 && <span className="block text-[13px] font-semibold text-[#c13515]">{`Mancano ${hoursText(missing)}`}</span>}
          </span>
          <Icon paths={PATHS.down} size={18} className={`text-[#6a6a6a] transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </span>
        <span aria-hidden="true" className="mt-4 flex h-2 overflow-hidden rounded-full bg-[#f0f0f0]">
          {KINDS.map((k) => (
            <span key={k.id} style={{ width: `${(data.by[k.id] / scale) * 100}%`, background: k.color }} />
          ))}
        </span>
        <span className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] text-[#222222]">
          <span>{count(r.calls, "chiamata", "chiamate")}</span>
          <span>{count(r.appointments, "appuntamento fissato", "appuntamenti fissati")}</span>
          <span>{count(r.demos, "demo fatta", "demo fatte")}</span>
          <span>{count(r.noShow, "no show", "no show")}</span>
          <span>{count(r.contracts, "contratto inviato", "contratti inviati")}</span>
          <span>{count(r.customers, "nuovo cliente", "nuovi clienti")}</span>
        </span>
      </button>
      {open && <Detail data={data} trend={trend} />}
    </li>
  )
}

function Detail({ data, trend }: { data: PersonWeek; trend: PersonRow["trend"] }) {
  const weeks = [...trend, { week: data.week, worked: data.worked, target: data.target }]
  const top = Math.max(...weeks.map((w) => Math.max(w.worked, w.target)), 1)
  return (
    <div className="border-t border-[#ececec] px-5 pt-5 pb-6 duration-200 animate-in fade-in sm:px-6">
      <p className="text-[14px] text-[#6a6a6a]">
        {KINDS.filter((k) => data.by[k.id] > 0)
          .map((k) => `${k.label} ${hoursText(data.by[k.id])}`)
          .join(", ") || "Nessuna attività registrata"}
        {`. Dichiarate ${hoursText(data.declared)}`}
        {data.outside > 0 && `, lavorate fuori da quegli orari ${hoursText(data.outside)}`}.
      </p>
      <Days data={data} />
      <Flags flags={data.flags} />
      {trend.length > 0 && (
        <div className="mt-7">
          <h3 className="text-[15px] font-bold text-[#111111]">Andamento</h3>
          <ul className="mt-3 flex items-end gap-4">
            {weeks.map((w) => (
              <li key={w.week} className="flex w-[64px] flex-col items-center gap-1.5">
                <span className="text-[13px] font-semibold text-[#222222] tabular-nums">{hoursText(w.worked)}</span>
                <span aria-hidden="true" className="flex h-[72px] w-full items-end rounded-[8px] bg-[#f5f5f5]">
                  <span className="w-full rounded-[8px] bg-[#111111]" style={{ height: `${(w.worked / top) * 100}%` }} />
                </span>
                <span className="text-[12px] text-[#6a6a6a]">{dayLabel(w.week)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** Giorno per giorno: fascia chiara = orario dichiarato, blocchi = lavoro registrato. */
function Days({ data }: { data: PersonWeek }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const shown = data.days.filter((d, i) => i < 5 || d.spans.length > 0)
  const edges = shown.flatMap((d) => [...d.declared.flat(), ...d.spans.flatMap((s) => [s.start, s.end])])
  const from = Math.min(8 * 60, ...edges.map((e) => Math.floor(e / 60) * 60))
  const to = Math.max(20 * 60, ...edges.map((e) => Math.ceil(e / 60) * 60))
  const at = (m: number) => `${((m - from) / (to - from)) * 100}%`

  async function toggle(day: string, on: boolean) {
    setBusy(day)
    setFailed(false)
    try {
      await setTimeOff(data.userId, day, on)
      router.refresh()
    } catch {
      setFailed(true)
    }
    setBusy(null)
  }

  return (
    <div className="mt-5">
      <ul className="flex flex-col">
        {shown.map((d) => {
          const index = data.days.indexOf(d)
          const label = d.holiday ? "Festivo" : d.leave ? "Ferie" : hoursText(d.worked)
          const spoken = d.spans.map((s) => `dalle ${clock(s.start)} alle ${clock(s.end)}`).join(", ")
          return (
            <li key={d.day} className="grid grid-cols-[72px_1fr_64px] items-center gap-3 border-b border-[#f0f0f0] py-2.5 sm:grid-cols-[92px_1fr_72px_104px]">
              <span className="text-[14px] font-semibold text-[#222222]">{`${WEEK_DAYS[index]} ${dayLabel(d.day)}`}</span>
              <span role="img" aria-label={spoken ? `Lavoro: ${spoken}` : "Nessuna attività"} className="relative h-7 rounded-[8px]">
                <span className="absolute inset-x-0 top-1/2 h-px bg-[#ececec]" />
                {!d.holiday && !d.leave && d.declared.map(([a, b]) => (
                  <span key={a} title={`Dichiarato dalle ${clock(a)} alle ${clock(b)}`} className="absolute inset-y-0 rounded-[8px] bg-[#f0f0f0]" style={{ left: at(a), width: `calc(${at(b)} - ${at(a)})` }} />
                ))}
                {d.spans.map((s) => (
                  <span
                    key={`${s.start}-${s.kind}`}
                    title={`${KINDS.find((k) => k.id === s.kind)!.label}, dalle ${clock(s.start)} alle ${clock(s.end)}`}
                    className="absolute inset-y-1 min-w-[3px] rounded-[3px]"
                    style={{ left: at(s.start), width: `calc(${at(s.end)} - ${at(s.start)})`, background: colorOf(s.kind) }}
                  />
                ))}
              </span>
              <span className={`text-right text-[14px] tabular-nums ${d.holiday || d.leave || d.worked === 0 ? "text-[#6a6a6a]" : "font-semibold text-[#111111]"}`}>{label}</span>
              {index < 5 && !d.holiday ? (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => toggle(d.day, !d.leave)}
                  className={`col-start-2 h-9 cursor-pointer justify-self-start rounded-full text-[13px] font-semibold text-[#222222] underline-offset-[3px] hover:underline disabled:opacity-50 sm:col-start-auto sm:justify-self-end ${FOCUS}`}
                >
                  {d.leave ? "Togli ferie" : "Segna ferie"}
                </button>
              ) : (
                <span className="max-sm:hidden" />
              )}
            </li>
          )
        })}
      </ul>
      <div aria-hidden="true" className="mt-1.5 grid grid-cols-[72px_1fr_64px] gap-3 sm:grid-cols-[92px_1fr_72px_104px]">
        <span className="relative col-start-2 h-4 text-[11px] text-[#8a8a8a] tabular-nums">
          {[from, (from + to) / 2, to].map((m, i) => (
            <span key={m} className="absolute" style={{ left: at(m), transform: `translateX(-${i * 50}%)` }}>
              {clock(m)}
            </span>
          ))}
        </span>
      </div>
      {failed && (
        <p role="alert" className="mt-2 text-[14px] font-medium text-[#c13515]">
          Ferie non salvate. Riprova.
        </p>
      )}
    </div>
  )
}

function Flags({ flags }: { flags: Flag[] }) {
  if (!flags.length) return <p className="mt-7 text-[15px] text-[#6a6a6a]">Niente da chiarire.</p>
  const days = [...new Set(flags.map((f) => f.day))]
  return (
    <div className="mt-7">
      <h3 className="text-[15px] font-bold text-[#111111]">Da chiarire</h3>
      <dl className="mt-3 flex flex-col gap-3.5">
        {days.map((day) => {
          const mine = flags.filter((f) => f.day === day)
          const recalls = mine.filter((f) => f.kind === "richiamo")
          return (
            <div key={day ?? "tutta"} className="grid gap-1 sm:grid-cols-[104px_1fr] sm:gap-3">
              <dt className="text-[14px] font-semibold text-[#222222]">{day === null ? "Settimana" : FULL_DAYS[day]}</dt>
              <dd className="flex flex-col gap-1.5 text-[14px] leading-[1.5] text-[#222222]">
                {mine
                  .filter((f) => f.kind !== "richiamo")
                  .map((f, i) => (
                    <FlagText key={i} flag={f} />
                  ))}
                {recalls.length > 2 ? (
                  <details className="group">
                    <summary className={`cursor-pointer list-none rounded-[6px] underline-offset-[3px] hover:underline ${FOCUS}`}>
                      {`${recalls.length} richiami saltati`}
                      <Icon paths={PATHS.down} size={14} className="ml-1 inline text-[#6a6a6a] transition-transform duration-200 group-open:rotate-180" />
                    </summary>
                    <span className="mt-1.5 flex flex-col gap-1 text-[#6a6a6a]">
                      {recalls.map((f, i) => (
                        <FlagText key={i} flag={{ ...f, text: f.text.replace("Richiamo saltato: ", "") }} />
                      ))}
                    </span>
                  </details>
                ) : (
                  recalls.map((f, i) => <FlagText key={i} flag={f} />)
                )}
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

function FlagText({ flag }: { flag: Flag }) {
  if (!flag.autoscuolaId) return <span>{flag.text}</span>
  return (
    <Link href={`/autoscuola/${flag.autoscuolaId}`} prefetch={false} className={`w-fit rounded-[6px] underline-offset-[3px] hover:underline ${FOCUS}`}>
      {flag.text}
    </Link>
  )
}
