"use client"

import { useCallback, useRef, useState, useTransition } from "react"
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
  type Kind,
  KINDS,
  MIN_WEEK_HOURS,
  missingSlots,
  type Scope,
  scopeHint,
  scopeOf,
  shortWeek,
  SLOTS,
  slotsFor,
  slotTime,
  splitOvertime,
  SUGGESTED_SLOTS,
  toSave,
  weekLabel,
  withScope,
  withSlots,
  withStart,
} from "@/lib/availability"
import { FOCUS, Icon, OUTLINE_BUTTON, PATHS, Pending, SegmentedTabs } from "@/components/sales-ui"
import { extraStyle, PageTabs, ROW, WeekArrows, WeekGridFrame } from "@/components/week-grid"

// Misure, colori e disposizione del file di design (Disponibilita.dc.html), 1:1.
// Due disponibilità (Gabriele, 30/12/2026): quando si lavora e quando i clienti possono prenotare dal link.
/** Millisecondi da tenere premuto col dito prima di disegnare. */
const HOLD = 250

// In «Quando lavoro» servono almeno 24 ore a settimana per salvare; quelle oltre sono straordinario (Gabriele,
// 31/12/2026).
// Differenza voluta: le settimane passate si vedono ma non si modificano.

type Tool = "erase" | "draw"

const KIND_TABS: { value: Kind; label: string }[] = [
  { value: "work", label: "Quando lavoro" },
  { value: "booking", label: "Quando prenotano i clienti" },
]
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
  saved: Record<Kind, Availability>
  color: string
  /** Lunedì di questa settimana, secondo il server. */
  current: string
  /** Link pubblico di prenotazione; null senza Google collegato. */
  bookingUrl: string | null
}) {
  const router = useRouter()
  const [week, setWeek] = useState(current)
  const [tool, setTool] = useState<Tool>("draw")
  const [kind, setKind] = useState<Kind>("work")
  const [baselines, setBaselines] = useState(() => ({
    work: withStart(saved.work, current),
    booking: withStart(saved.booking, current),
  }))
  // Le due bozze restano entrambe: cambiando scheda non si perde niente e «Salva» le salva insieme
  const [drafts, setDrafts] = useState(baselines)
  const draft = drafts[kind]
  const setDraft = (change: (prev: Availability) => Availability) =>
    setDrafts((prev) => ({ ...prev, [kind]: change(prev[kind]) }))
  const [error, setError] = useState("")
  const [stale, setStale] = useState(false)
  const [focusCell, setFocusCell] = useState(0)
  const [isPending, startTransition] = useTransition()
  const daysRef = useRef<(HTMLDivElement | null)[]>([])
  const painting = useRef<{ pointer: number; last: Cell; add: boolean } | null>(null)
  /** Dito appoggiato: si disegna solo tenendo premuto (HOLD), strisciando la pagina scorre (Gabriele, 1/1/2027). */
  const holding = useRef<{ pointer: number; x: number; y: number; cell: Cell; timer: number } | null>(null)
  const gridRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    // Mentre si disegna la pagina sta ferma: serve un ascoltatore non passivo, React non lo permette
    const stop = (e: TouchEvent) => {
      if (painting.current && e.cancelable) e.preventDefault()
    }
    el.addEventListener("touchmove", stop, { passive: false })
    return () => el.removeEventListener("touchmove", stop)
  }, [])

  const slots = slotsFor(draft, week)
  const extra = kind === "work" ? splitOvertime(slots).extra : []
  const over = new Set(extra)
  const set = new Set(slots)
  const past = week < current
  const locked = past || isPending
  // Blocchi grigi consigliati finché non si arriva al minimo: ci si può disegnare sopra
  const hints = new Set(kind === "work" && !past && missingSlots(slots) > 0 ? SUGGESTED_SLOTS.filter((s) => !set.has(s)) : [])
  const changed = KINDS.filter((k) => !isSame(drafts[k], baselines[k], current))
  const clean = changed.length === 0
  // Settimana di lavoro cambiata e sotto al minimo: finché c'è non si salva
  const short = shortWeek(drafts.work, baselines.work, current)
  const shortHere = short !== null && kind === "work" && week === short.week && missingSlots(slots) > 0
  const blocked = clean || stale || short !== null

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
    if (locked || e.button !== 0 || painting.current || holding.current) return
    const cell = cellAt(e.clientX, e.clientY)
    if (!cell) return
    const grid = e.currentTarget
    const pointer = e.pointerId
    if (e.pointerType === "touch") {
      const timer = window.setTimeout(() => {
        holding.current = null
        startPainting(grid, pointer, cell)
      }, HOLD)
      holding.current = { pointer, x: e.clientX, y: e.clientY, cell, timer }
      return
    }
    e.preventDefault()
    startPainting(grid, pointer, cell)
  }

  function startPainting(grid: HTMLDivElement, pointer: number, cell: Cell) {
    grid.setPointerCapture(pointer)
    painting.current = { pointer, last: cell, add: tool === "draw" }
    setFocusCell(cell.day * SLOTS + cell.slot)
    paint([cell], tool === "draw")
  }

  function stopHolding() {
    if (holding.current) window.clearTimeout(holding.current.timer)
    holding.current = null
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const h = holding.current
    if (h?.pointer === e.pointerId && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) stopHolding()
    const p = painting.current
    if (!p || p.pointer !== e.pointerId) return
    const cell = cellAt(e.clientX, e.clientY)
    if (!cell || (cell.day === p.last.day && cell.slot === p.last.slot)) return
    paint(cellsBetween(p.last, cell), p.add)
    p.last = cell
  }

  function onPointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    const h = holding.current
    if (h?.pointer === e.pointerId) {
      stopHolding()
      // Tocco breve: una casella sola
      if (e.type === "pointerup") {
        setFocusCell(h.cell.day * SLOTS + h.cell.slot)
        paint([h.cell], tool === "draw")
      }
    }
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
    if (blocked || isPending) return
    setError("")
    const sent = drafts
    startTransition(async () => {
      try {
        const result = await saveMyAvailability(
          Object.fromEntries(changed.map((k) => [k, toSave(sent[k], current)])),
          current
        )
        if (result === "ok") {
          setBaselines(sent)
        } else if (result === "new-week") {
          setStale(true)
          setError("Nel frattempo è iniziata una nuova settimana: ricarica la pagina e segna di nuovo le modifiche.")
        } else if (result === "short") {
          setError(`Servono almeno ${MIN_WEEK_HOURS} ore di lavoro a settimana. Ricarica la pagina e riprova.`)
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
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Disponibilità</h1>
          <div className="flex items-center gap-2">
            {kind === "booking" && <BookingLink url={bookingUrl} />}
            <button
              type="button"
              onClick={save}
              disabled={blocked || isPending}
              aria-busy={isPending}
              className={`h-11 rounded-full px-[22px] text-[14px] font-semibold text-white transition-colors duration-150 ${
                blocked ? "cursor-default bg-[#d4d4d4]" : "cursor-pointer bg-[#111111] enabled:hover:bg-[#2b2b2b]"
              } ${FOCUS}`}
            >
              <Pending show={isPending}>Salva</Pending>
            </button>
          </div>
        </div>
        <div className="mt-4">
          <PageTabs label="Quale disponibilità" value={kind} options={KIND_TABS} disabled={isPending} onChange={setKind} />
        </div>
        {(past || kind === "work" || short) && (
          <p aria-live="polite" className="mt-4 text-[15px] text-[#6a6a6a]">
            {short && !shortHere ? (
              <>
                {`Per salvare mancano ${hoursLabel(short.missing)} di lavoro nella ${weekLabel(short.week).toLowerCase()}. `}
                <button
                  type="button"
                  onClick={() => {
                    setKind("work")
                    setWeek(short.week)
                  }}
                  className={`cursor-pointer rounded-[6px] font-semibold text-[#111111] underline ${FOCUS}`}
                >
                  Vai alla settimana
                </button>
              </>
            ) : past ? (
              "Questa settimana è passata: la puoi vedere ma non modificare."
            ) : missingSlots(slots) > 0 ? (
              <>
                {`Servono almeno ${MIN_WEEK_HOURS} ore a settimana: `}
                <span className="font-semibold text-[#111111]">{`ne mancano ${hoursLabel(missingSlots(slots)).split(" ")[0]}`}</span>. In grigio gli orari consigliati.
              </>
            ) : (
              `Le ore oltre le ${MIN_WEEK_HOURS} a settimana sono straordinario.`
            )}
          </p>
        )}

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

        {!locked && (
          <p className="mt-4 hidden text-[13px] text-[#6a6a6a] [@media(any-pointer:coarse)]:block">
            {`Col dito: tieni premuto e trascina per ${tool === "draw" ? "disegnare" : "cancellare"}.`}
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
            ref={gridRef}
            role="group"
            aria-label={`${KIND_TABS.find((k) => k.value === kind)?.label}, fasce da 30 minuti, ${weekLabel(week).toLowerCase()}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onContextMenu={(e) => (e.nativeEvent as PointerEvent).pointerType === "touch" && e.preventDefault()}
            className={`col-span-5 grid grid-cols-5 ${locked ? "" : "touch-pan-y [-webkit-touch-callout:none]"}`}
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
                  const isExtra = over.has(id)
                  // Ore normali e straordinario restano due blocchi anche quando si toccano
                  const joins = (other: number) => set.has(other) && over.has(other) === isExtra
                  const prev = slot > 0 && joins(id - 1)
                  const next = slot < SLOTS - 1 && joins(id + 1)
                  const isHint = hints.has(id)
                  const hintPrev = slot > 0 && hints.has(id - 1)
                  const hintNext = slot < SLOTS - 1 && hints.has(id + 1)
                  const top = prev ? "0px" : "8px"
                  const bottom = next ? "0px" : "8px"
                  return (
                    <div
                      key={slot}
                      data-cell={id}
                      role="checkbox"
                      aria-checked={on}
                      aria-disabled={locked}
                      aria-label={`${name} ${dayLabel(addDays(week, day))}, ${slotTime(slot)}${isExtra ? ", straordinario" : isHint ? ", consigliato" : ""}`}
                      tabIndex={focusCell === id ? 0 : -1}
                      onFocus={() => setFocusCell(id)}
                      onKeyDown={(e) => onKeyDown(e, id)}
                      style={{
                        height: ROW,
                        ...(isExtra
                          ? {
                              ...extraStyle(color),
                              border: `solid ${color}`,
                              borderWidth: `${prev ? 0 : 1.5}px 1.5px ${next ? 0 : 1.5}px`,
                              borderRadius: `${top} ${top} ${bottom} ${bottom}`,
                            }
                          : on
                          ? {
                              backgroundColor: color,
                              borderTop: `1px solid ${prev ? color : "#ececec"}`,
                              boxShadow: prev ? `0 -2px 0 ${color}` : undefined,
                              borderRadius: `${top} ${top} ${bottom} ${bottom}`,
                            }
                          : isHint
                          ? {
                              borderRadius: `${hintPrev ? 0 : 8}px ${hintPrev ? 0 : 8}px ${hintNext ? 0 : 8}px ${hintNext ? 0 : 8}px`,
                            }
                          : {
                              borderTop: slot % 2 === 0 ? "1px solid #ececec" : "1px dashed #f3f3f3",
                              borderRadius: 6,
                            }),
                      }}
                      className={`focus-visible:relative focus-visible:z-[1] focus-visible:outline-2 focus-visible:-outline-offset-2 ${
                        on && !isExtra ? "focus-visible:outline-white" : "focus-visible:outline-[#111111]"
                      } ${
                        locked ? "cursor-default" : `cursor-pointer ${on ? "" : isHint ? "hover:bg-[#dedede]" : "hover:bg-[#f2f2f2]"}`
                      } ${isHint ? "bg-[#ebebeb]" : ""}`}
                    >
                      {isExtra && !prev && (
                        <span className="pointer-events-none block truncate px-2 pt-1 text-[12px] leading-4 font-semibold text-[#111111] max-sm:hidden">
                          Straordinario
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </WeekGridFrame>
        <p aria-live="polite" className="mt-3 text-right text-[13px] text-[#6a6a6a]">
          {extra.length > 0
            ? `Totale: ${hoursLabel(slots.length)} a settimana, di cui ${hoursLabel(extra.length)} di straordinario`
            : `Totale: ${hoursLabel(slots.length)} a settimana`}
        </p>
      </div>
    </div>
  )
}

/** Link di prenotazione (lib/booking.ts), da mandare ai clienti. */
function BookingLink({ url }: { url: string | null }) {
  const [copied, setCopied] = useState(false)
  if (!url) {
    return <p className="text-[14px] text-[#6a6a6a]">Entra nel CRM con Google per avere il tuo link di prenotazione.</p>
  }
  return (
    <button
      type="button"
      title={url}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url)
          setCopied(true)
          setTimeout(() => setCopied(false), 1800)
        } catch {
          // Appunti non disponibili: il link resta nel titolo del bottone
        }
      }}
      className={`h-11 px-5 text-[14px] ${OUTLINE_BUTTON}`}
    >
      {copied && <Icon paths={PATHS.check} size={15} stroke={2.4} className="animate-in fade-in duration-200" />}
      <span aria-live="polite">{copied ? "Copiato" : "Copia link per i clienti"}</span>
    </button>
  )
}
