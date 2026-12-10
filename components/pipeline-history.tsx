"use client"

import Link from "next/link"
import { useEffect, useMemo, useState, useTransition } from "react"
import { getHistory, type HistoryRow } from "@/lib/actions/history"
import { getStage, stageIdFromLabel } from "@/lib/constants"
import { ArrowText, Dot, FOCUS, type Person, SalesAvatar, SelectMenu } from "@/components/sales-ui"

// Terza vista della Pipeline (Gabriele, 10/12/2026): chi ha spostato cosa, quando e da dove, per tutte
// le autoscuole e tutto il team. La ricerca è quella della Pipeline (nome dell'autoscuola).

const KIND_TEXT: Record<HistoryRow["kind"], string> = {
  stato: "ha spostato",
  assegnazione: "ha riassegnato",
  richiamo: "ha programmato il richiamo di",
  regione: "ha cambiato una regione",
}

const DAY_NAMES = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"]
const MONTH_NAMES = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
const romeDay = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })
const romeTime = (iso: string) => new Date(iso).toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" })

function dayTitle(day: string) {
  const today = romeDay(new Date().toISOString())
  const yesterday = romeDay(new Date(Date.now() - 86_400_000).toISOString())
  if (day === today) return "Oggi"
  if (day === yesterday) return "Ieri"
  const [y, m, d] = day.split("-").map(Number)
  const name = DAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${name[0].toUpperCase()}${name.slice(1)} ${d} ${MONTH_NAMES[m - 1]}${y !== Number(today.slice(0, 4)) ? ` ${y}` : ""}`
}

/** «Da chiamare → Appuntamento» con il pallino del colore di ogni stato. */
function StageChange({ text }: { text: string }) {
  const parts = text.split("→").map((p) => p.trim())
  const known = parts.map((p) => (p ? stageIdFromLabel(p) : null))
  if (parts.length !== 2 || !known[1]) return <ArrowText text={text} />
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      {parts[0] && (
        <span className="inline-flex items-center gap-1.5 text-[#6a6a6a]">
          {known[0] && <Dot color={getStage(known[0]).color} />}
          {parts[0]}
        </span>
      )}
      {parts[0] && <ArrowText text="→" />}
      <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
        <Dot color={getStage(known[1]).color} />
        {parts[1]}
      </span>
    </span>
  )
}

export function PipelineHistory({ people, search }: { people: Person[]; search: string }) {
  const [userId, setUserId] = useState("")
  const [rows, setRows] = useState<HistoryRow[] | null>(null)
  const [more, setMore] = useState(true)
  const [failed, setFailed] = useState(false)
  const [isPending, startTransition] = useTransition()
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])
  const query = search.trim()

  // Ricerca e persona: si ricarica dopo una piccola pausa, non a ogni lettera
  useEffect(() => {
    const timer = setTimeout(() => {
      startTransition(async () => {
        try {
          const next = await getHistory({ userId: userId || undefined, search: query || undefined })
          setRows(next)
          setMore(next.length >= 60)
          setFailed(false)
        } catch {
          setFailed(true)
        }
      })
    }, 250)
    return () => clearTimeout(timer)
  }, [userId, query])

  function loadMore() {
    if (!rows?.length) return
    startTransition(async () => {
      try {
        const next = await getHistory({ before: rows[rows.length - 1].at, userId: userId || undefined, search: query || undefined })
        setRows([...rows, ...next.filter((r) => !rows.some((x) => x.key === r.key))])
        setMore(next.length >= 60)
      } catch {
        setFailed(true)
      }
    })
  }

  const days = useMemo(() => {
    const out: { day: string; rows: HistoryRow[] }[] = []
    for (const r of rows ?? []) {
      const day = romeDay(r.at)
      if (out.at(-1)?.day !== day) out.push({ day, rows: [] })
      out.at(-1)!.rows.push(r)
    }
    return out
  }, [rows])

  const personOptions = [
    { value: "", label: "Tutto il team" },
    ...people.map((p) => ({ value: p.id, label: p.name, leading: <SalesAvatar person={p} size={22} /> })),
  ]

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
        <div>
          <h2 className="text-[22px] font-semibold tracking-[-0.3px] text-[#111111]">Storico</h2>
          <p className="mt-0.5 text-[14px] text-[#6a6a6a]">Chi ha spostato cosa, quando e da dove.</p>
        </div>
        <div className="relative w-[240px]">
          <SelectMenu label="Persona" value={userId} options={personOptions} onChange={setUserId} check />
        </div>
      </div>

      {failed && (
        <p role="alert" className="py-6 text-center text-[14px] font-medium text-[#c13515]">
          Lo storico non si è caricato. Riprova tra un attimo.
        </p>
      )}

      {rows === null && !failed && (
        <div aria-hidden className="flex flex-col gap-3 pt-6">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-[68px] animate-pulse rounded-[18px] bg-[#f5f5f5]" />
          ))}
        </div>
      )}

      {rows && rows.length === 0 && (
        <p className="py-16 text-center text-[15px] text-[#6a6a6a]">
          {query || userId ? "Nessuno spostamento con questi filtri." : "Ancora nessuno spostamento."}
        </p>
      )}

      <div className={`transition-opacity duration-200 ${isPending && rows ? "opacity-60" : "opacity-100"}`}>
        {days.map(({ day, rows: list }) => (
          <section key={day} className="pt-6">
            <h3 className="sticky top-0 z-10 bg-white pb-2 text-[13px] font-semibold tracking-[0.2px] text-[#8a8a8a]">{dayTitle(day)}</h3>
            <ul className="flex flex-col">
              {list.map((r) => {
                const person = r.userId ? peopleById.get(r.userId) : null
                return (
                  <li key={r.key} className="flex items-start gap-3.5 border-b border-[#f0f0f0] py-3.5 last:border-b-0">
                    <span className="pt-0.5">
                      <SalesAvatar person={person} size={32} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] leading-[1.4] text-[#222222]">
                        <span className="font-semibold text-[#111111]">{person?.name ?? "Il CRM"}</span>{" "}
                        {r.kind === "richiamo" && r.head.startsWith("Richiamo tolto") ? "ha tolto il richiamo di" : KIND_TEXT[r.kind]}{" "}
                        {r.autoscuola && (
                          <Link
                            href={`/autoscuola/${r.autoscuola.id}`}
                            prefetch={false}
                            className={`rounded-[4px] font-semibold text-[#111111] underline-offset-2 hover:underline ${FOCUS}`}
                          >
                            {r.autoscuola.name}
                          </Link>
                        )}
                      </p>
                      <div className="mt-1 text-[14px] leading-[1.4] text-[#222222]">
                        {r.kind === "stato" ? <StageChange text={r.head} /> : <ArrowText text={r.head} />}
                      </div>
                      {r.rest.length > 0 && (
                        <p className="mt-0.5 line-clamp-2 text-[13px] leading-[1.4] text-[#6a6a6a]">{r.rest.join(" · ")}</p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[13px] font-medium text-[#222222] tabular-nums">{romeTime(r.at)}</div>
                      {r.source && <div className="mt-0.5 text-[12px] text-[#8a8a8a]">{r.source}</div>}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>

      {rows && rows.length > 0 && more && (
        <button
          type="button"
          onClick={loadMore}
          disabled={isPending}
          className={`mx-auto mt-6 h-11 cursor-pointer rounded-full bg-white px-5 text-[14px] font-semibold text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-150 hover:shadow-[inset_0_0_0_1px_#bdbdbd] disabled:opacity-60 ${FOCUS}`}
        >
          Mostra altri
        </button>
      )}
    </div>
  )
}
