"use client"

import { useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { saveMyAvailability } from "@/lib/actions/availability"
import {
  addDays,
  type Availability,
  countDay,
  DAY_NAMES,
  dayLabel,
  DAYS,
  hoursLabel,
  isSame,
  type Scope,
  scopeHint,
  scopeOf,
  SLOTS,
  slotsFor,
  slotTime,
  toSave,
  weekLabel,
  withScope,
  withSlots,
  withStart,
} from "@/lib/availability"
import { FOCUS, Icon, PATHS, Pending, SegmentedTabs } from "@/components/sales-ui"
import { ROW, WeekArrows, WeekGridFrame } from "@/components/week-grid"

// Misure, colori e disposizione del file di design (Disponibilita.dc.html), 1:1.
// Differenza voluta: le settimane passate si vedono ma non si modificano.

type Tool = "erase" | "draw"

const SCOPES: { value: Scope; label: string }[] = [
  { value: "week", label: "Questa settimana" },
  { value: "every", label: "Ogni settimana" },
]
const TOOLS: { value: Tool; label: string; icon: React.ReactNode }[] = [
  {
    value: "erase",
    label: "Gomma",
    icon: <Icon size={16} paths={PATHS.eraser} />,
  },
  {
    value: "draw",
    label: "Matita",
    icon: <Icon size={16} paths={PATHS.pencil} />,
  },
]

type Cell = { day: number; slot: number }

/** Tutte le caselle tra due punti: col cursore veloce non se ne salta nessuna. */
function cellsBetween(from: Cell, to: Cell): Cell[] {
  const steps = Math.max(Math.abs(to.day - from.day), Math.abs(to.slot - from.slot))
  return Array.from({ length: steps + 1 }, (_, i) => {
    const ratio = steps ? i / steps : 1
    return {
      day: Math.round(from.day + (to.day - from.day) * ratio),
      slot: Math.round(from.slot + (to.slot - from.slot) * ratio),
    }
  })
}

export function DisponibilitaClient({
  saved,
  color,
  current,
  bookingUrl,
}: {
  saved: Availability
  color: string
  /** Lunedì di questa settimana, secondo il server. */
  current: string
  /** Link pubblico di prenotazione; null senza Google collegato. */
  bookingUrl: string | null
}) {
  const router = useRouter()
  const [week, setWeek] = useState(current)
  const [tool, setTool] = useState<Tool>("draw")
  const [baseline, setBaseline] = useState(() => withStart(saved, current))
  const [draft, setDraft] = useState(baseline)
  const [error, setError] = useState("")
  const [stale, setStale] = useState(false)
  const [focusCell, setFocusCell] = useState(0)
  const [isPending, startTransition] = useTransition()
  const daysRef = useRef<(HTMLDivElement | null)[]>([])
  const painting = useRef<{ pointer: number; last: Cell; add: boolean } | null>(null)

  const slots = slotsFor(draft, week)
  const set = useMemo(() => new Set(slots), [slots])
  const past = week < current
  const locked = past || isPending
  const clean = isSame(draft, baseline, current)

  function paint(cells: Cell[], add: boolean) {
    setError("")
    setDraft((prev) => {
      const next = new Set(slotsFor(prev, week))
      for (const c of cells) {
        const id = c.day * SLOTS + c.slot
        if (add) next.add(id)
        else next.delete(id)
      }
      return withSlots(prev, week, next)
    })
  }

  /** Casella sotto al puntatore, anche se è uscito dalla griglia. */
  function cellAt(x: number, y: number): Cell | null {
    const columns = daysRef.current
    const first = columns[0]?.getBoundingClientRect()
    if (!first) return null
    let day = 0
    columns.forEach((el, i) => {
      if (el && x >= el.getBoundingClientRect().left) day = i
    })
    const slot = Math.floor((y - first.top) / ROW)
    return { day, slot: Math.min(SLOTS - 1, Math.max(0, slot)) }
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (locked || e.button !== 0 || painting.current) return
    const cell = cellAt(e.clientX, e.clientY)
    if (!cell) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    painting.current = { pointer: e.pointerId, last: cell, add: tool === "draw" }
    setFocusCell(cell.day * SLOTS + cell.slot)
    paint([cell], tool === "draw")
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const p = painting.current
    if (!p || p.pointer !== e.pointerId) return
    const cell = cellAt(e.clientX, e.clientY)
    if (!cell || (cell.day === p.last.day && cell.slot === p.last.slot)) return
    paint(cellsBetween(p.last, cell), p.add)
    p.last = cell
  }

  function onPointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    if (painting.current?.pointer === e.pointerId) painting.current = null
  }

  function onKeyDown(e: React.KeyboardEvent, id: number) {
    const day = Math.floor(id / SLOTS)
    const slot = id % SLOTS
    const next = {
      ArrowUp: { day, slot: slot - 1 },
      ArrowDown: { day, slot: slot + 1 },
      ArrowLeft: { day: day - 1, slot },
      ArrowRight: { day: day + 1, slot },
    }[e.key]
    if (next) {
      e.preventDefault()
      if (next.day < 0 || next.day >= DAYS || next.slot < 0 || next.slot >= SLOTS) return
      const target = next.day * SLOTS + next.slot
      setFocusCell(target)
      daysRef.current[next.day]?.querySelector<HTMLElement>(`[data-cell="${target}"]`)?.focus()
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault()
      if (!locked) paint([{ day, slot }], !set.has(id))
    }
  }

  function save() {
    if (clean || isPending) return
    setError("")
    const sent = draft
    startTransition(async () => {
      try {
        const result = await saveMyAvailability(toSave(sent, current), current)
        if (result === "ok") {
          setBaseline(sent)
        } else if (result === "new-week") {
          setStale(true)
          setError("Nel frattempo è iniziata una nuova settimana: ricarica la pagina e segna di nuovo le modifiche.")
        } else {
          setError("Le disponibilità non sono state salvate. Riprova.")
        }
      } catch {
        setError("Le disponibilità non sono state salvate. Riprova.")
      }
    })
  }

  return (
    <div className="min-h-full bg-white leading-[normal] text-[#222222]">
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-12 sm:px-7">
        <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Disponibilità</h1>
        <p className="mt-1.5 text-[15px] text-[#6a6a6a]">
          {past
            ? "Questa settimana è passata: la puoi vedere ma non modificare."
            : "Segna quando ci sei e salva: dal tuo link le autoscuole prenotano la demo negli orari liberi."}
        </p>
        <BookingLink url={bookingUrl} />

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <WeekArrows onMove={(n) => setWeek((w) => addDays(w, n * 7))} />
          <div aria-live="polite" className="ml-2 flex flex-col justify-center gap-0.5">
            <h2 className="text-[18px] leading-6 font-semibold text-[#111111]">{weekLabel(week)}</h2>
            <div className="text-[13px] leading-[18px] whitespace-nowrap text-[#6a6a6a]">{scopeHint(draft, week)}</div>
          </div>
          <div className="flex-1" />
          <div className="relative flex flex-wrap items-center gap-2">
            <span role="status" className="sr-only">
              {clean && slots.length > 0 ? "Disponibilità salvate" : ""}
            </span>
            <SegmentedTabs
              label="Vale per"
              value={scopeOf(draft, week)}
              options={SCOPES}
              disabled={locked}
              onChange={(scope) => {
                setError("")
                setDraft((prev) => withScope(prev, week, scope))
              }}
              className="h-11 w-[320px]"
            />
            <SegmentedTabs
              label="Strumento"
              value={tool}
              options={TOOLS}
              disabled={locked}
              onChange={setTool}
              className="h-11 w-[232px]"
            />
            <button
              type="button"
              onClick={save}
              disabled={clean || isPending || stale}
              aria-busy={isPending}
              className={`h-11 rounded-full px-[22px] text-[14px] font-semibold text-white transition-colors duration-150 ${
                clean || stale ? "cursor-default bg-[#d4d4d4]" : "cursor-pointer bg-[#111111] enabled:hover:bg-[#2b2b2b]"
              } ${FOCUS}`}
            >
              <Pending show={isPending}>Salva</Pending>
            </button>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-[14px] font-medium text-[#c13515]">
            {error}{" "}
            {stale && (
              <button
                type="button"
                onClick={() => router.refresh()}
                className={`cursor-pointer rounded-[6px] font-semibold underline ${FOCUS}`}
              >
                Ricarica
              </button>
            )}
          </p>
        )}

        <WeekGridFrame
          week={week}
          className="mt-8 select-none"
          notes={DAY_NAMES.map((_, day) => {
            const n = countDay(slots, day)
            return n ? hoursLabel(n) : "Nessuna"
          })}
        >
          <div
            role="group"
            aria-label={`Fasce da 30 minuti, ${weekLabel(week).toLowerCase()}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            className={`col-span-5 grid grid-cols-5 ${locked ? "" : "touch-none"}`}
          >
            {DAY_NAMES.map((name, day) => (
              <div
                key={name}
                ref={(el) => {
                  daysRef.current[day] = el
                }}
                className="min-w-0 border-l border-[#ececec] px-1"
              >
                {Array.from({ length: SLOTS }, (_, slot) => {
                  const id = day * SLOTS + slot
                  const on = set.has(id)
                  const prev = slot > 0 && set.has(id - 1)
                  const next = slot < SLOTS - 1 && set.has(id + 1)
                  const top = prev ? "0px" : "8px"
                  const bottom = next ? "0px" : "8px"
                  return (
                    <div
                      key={slot}
                      data-cell={id}
                      role="checkbox"
                      aria-checked={on}
                      aria-disabled={locked}
                      aria-label={`${name} ${dayLabel(addDays(week, day))}, ${slotTime(slot)}`}
                      tabIndex={focusCell === id ? 0 : -1}
                      onFocus={() => setFocusCell(id)}
                      onKeyDown={(e) => onKeyDown(e, id)}
                      style={{
                        height: ROW,
                        ...(on
                          ? {
                              backgroundColor: color,
                              borderTop: `1px solid ${prev ? color : "#ececec"}`,
                              boxShadow: prev ? `0 -2px 0 ${color}` : undefined,
                              borderRadius: `${top} ${top} ${bottom} ${bottom}`,
                            }
                          : {
                              borderTop: slot % 2 === 0 ? "1px solid #ececec" : "1px dashed #f3f3f3",
                              borderRadius: 6,
                            }),
                      }}
                      className={`focus-visible:relative focus-visible:z-[1] focus-visible:outline-2 focus-visible:-outline-offset-2 ${
                        on ? "focus-visible:outline-white" : "focus-visible:outline-[#111111]"
                      } ${
                        locked ? "cursor-default" : `cursor-pointer ${on ? "" : "hover:bg-[#f2f2f2]"}`
                      }`}
                    />
                  )
                })}
              </div>
            ))}
          </div>
        </WeekGridFrame>
        <p className="mt-3 text-right text-[13px] text-[#6a6a6a]">{`Totale: ${hoursLabel(slots.length)} a settimana`}</p>
      </div>
    </div>
  )
}

/** Link personale di prenotazione (lib/booking.ts), da mandare ai prospect. */
function BookingLink({ url }: { url: string | null }) {
  const [copied, setCopied] = useState(false)
  if (!url) {
    return (
      <p className="mt-4 text-[14px] text-[#6a6a6a]">
        Entra nel CRM con Google per avere il tuo link di prenotazione.
      </p>
    )
  }
  // Card «Scopri Timly»: stessa impaginazione della conferma di prenotazione (prenota-client, Gabriele 10/12/2026)
  const short = url.replace(/^https?:\/\//, "")
  return (
    <section className="mt-6 w-full max-w-[600px] rounded-[12px] bg-white shadow-[inset_0_0_0_1px_#e5e5e5]">
      <div className="flex flex-col items-center px-6 pt-10 pb-8 text-center">
        <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full bg-[#111111] text-white">
          <Icon
            size={22}
            stroke={2.4}
            paths={[
              "M9 15l6 -6",
              "M11 6l.463 -.536a5 5 0 0 1 7.071 7.072l-.534 .464",
              "M13 18l-.397 .534a5.068 5.068 0 0 1 -7.127 0a4.972 4.972 0 0 1 0 -7.071l.524 -.463",
            ]}
          />
        </span>
        <h2 className="mt-5 flex items-center gap-2 text-[20px] leading-[25px] font-semibold text-[#111111]">
          Scopri Timly
          <span className="rounded-full bg-[#d9f99d] px-2 py-[3px] text-[11px] leading-none font-semibold tracking-[0.2px] text-[#3f6212]">NEW</span>
        </h2>
        <p className="mt-2 max-w-[440px] text-[14px] leading-5 text-[#6a6a6a]">
          Il nuovo modo di prenotare la demo, direttamente dal CRM. Condividi{" "}
          <strong className="font-semibold text-[#222222]">{short}</strong> con i clienti: scelgono un orario libero e la demo
          finisce nel tuo calendario.
        </p>
      </div>
      <dl className="mx-6 grid grid-cols-[88px_1fr] gap-x-4 gap-y-4 border-t border-[#efefef] py-7 text-[14px] leading-5 sm:mx-10 sm:grid-cols-[120px_1fr]">
        <dt className="font-medium text-[#6a6a6a]">Cosa</dt>
        <dd className="m-0 text-[#111111]">Analisi Strategica Autoscuola</dd>
        <dt className="font-medium text-[#6a6a6a]">Durata</dt>
        <dd className="m-0 text-[#111111]">30, 45 o 60 minuti, la sceglie il cliente</dd>
        <dt className="font-medium text-[#6a6a6a]">Quando</dt>
        <dd className="m-0 text-[#111111]">Negli orari liberi che segni qui sotto</dd>
        <dt className="font-medium text-[#6a6a6a]">Link</dt>
        <dd className="m-0 min-w-0">
          <a href={url} target="_blank" rel="noreferrer" className={`block truncate font-semibold text-[#111111] underline underline-offset-2 ${FOCUS}`}>
            {short}
          </a>
        </dd>
      </dl>
      <div className="flex justify-center border-t border-[#efefef] px-6 py-5">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
              setCopied(true)
              setTimeout(() => setCopied(false), 1800)
            } catch {
              // Appunti non disponibili: resta il link da aprire o tenere premuto
            }
          }}
          className={`flex h-11 cursor-pointer items-center gap-1.5 rounded-full bg-[#111111] px-6 text-[14px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#2b2b2b] active:scale-[0.97] ${FOCUS}`}
        >
          {copied && <Icon paths={PATHS.check} size={15} stroke={2.4} className="animate-in fade-in duration-200" />}
          <span aria-live="polite">{copied ? "Copiato" : "Copia link"}</span>
        </button>
      </div>
    </section>
  )
}
