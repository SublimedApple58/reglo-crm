"use client"

import { useRef, useState } from "react"

// Griglie Settimana e Mese del Calendario. Misure, colori e disposizione sono quelli del file
// di design (calendario-calcolatore.dc.html), 1:1. Orari nel fuso del browser.
// Differenze volute: la giornata va dalle 7 alle 21 (nel file fino alle 16), così si vedono
// tutti gli appuntamenti; i giorni restano fissi in alto mentre si scorre.
const DAY_START = 7
const DAY_END = 21
const HOUR = 64
const SNAP = 15
const RED = "#c13515"
const NOW = "#e5362b"
const DAY_NAMES = ["LUN", "MAR", "MER", "GIO", "VEN", "SAB", "DOM"]
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]
const MONTHS_LONG = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"]
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"

export const DRAFT_ID = "__draft__"
export const OWN_COLOR = "#5b4bd6"
export const VIEWS = ["Settimana", "Mese"] as const

export type CalItem = {
  id: string
  title: string
  start: Date
  end: Date
  allDay: boolean
  /** own: senza link Meet; meet: con link Meet; colleague: calendario di un collega */
  tone: "own" | "meet" | "draft" | "colleague" | "auto"
  color?: string
  /** Si può spostare e allungare */
  editable?: boolean
  clickable?: boolean
}

type GridProps = {
  days: Date[]
  now: Date
  items: CalItem[]
  selectable: boolean
  onSelect: (start: Date, end: Date) => void
  onItemClick: (id: string, el: HTMLElement) => void
  onItemChange: (id: string, start: Date, end: Date) => void
  onItemChangeEnd: () => void
}

// ── Date ─────────────────────────────────────────────────────────────
export function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

function mondayOf(date: Date) {
  return addDays(date, -((date.getDay() + 6) % 7))
}

function dayKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

function minutesOf(date: Date) {
  return date.getHours() * 60 + date.getMinutes()
}

function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60_000)
}

/** «9:00», come nel file */
function clock(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`
}

/** Google dà i giorni interi come «YYYY-MM-DD»: vanno letti nel fuso locale, non in UTC */
export function parseEventDate(value: string) {
  if (value.length > 10) return new Date(value)
  const [year, month, day] = value.split("-").map(Number)
  return new Date(year, month - 1, day)
}

/** Giorni mostrati: lunedì–domenica, oppure le settimane intere che coprono il mese */
export function visibleDays(view: number, anchor: Date) {
  const first = mondayOf(view === 0 ? anchor : new Date(anchor.getFullYear(), anchor.getMonth(), 1))
  const last = view === 0 ? first : mondayOf(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0))
  const days: Date[] = []
  for (let day = first; day < addDays(last, 7); day = addDays(day, 1)) days.push(day)
  return days
}

export function shiftAnchor(view: number, anchor: Date, delta: number) {
  if (view === 0) return addDays(anchor, delta * 7)
  const month = new Date(anchor.getFullYear(), anchor.getMonth() + delta, 1)
  const today = new Date()
  // Tornando al mese corrente, la vista Settimana riparte da oggi
  return month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth() ? today : month
}

export function rangeLabel(view: number, anchor: Date) {
  if (view === 1) return `${MONTHS_LONG[anchor.getMonth()]} ${anchor.getFullYear()}`
  const first = mondayOf(anchor)
  const last = addDays(first, 6)
  const short = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`
  const firstYear = first.getFullYear() === last.getFullYear() ? "" : ` ${first.getFullYear()}`
  return `${short(first)}${firstYear}, ${short(last)} ${last.getFullYear()}`
}

// ── Eventi ───────────────────────────────────────────────────────────
function itemEnd(item: CalItem) {
  // Gli eventi senza durata occupano almeno un quarto d'ora
  return item.end > item.start ? item.end : addMinutes(item.start, SNAP)
}

function overlapsDay(item: CalItem, day: Date) {
  return item.start < addDays(day, 1) && itemEnd(item) > day
}

function toneStyle(item: CalItem): React.CSSProperties {
  if (item.tone === "own") return { background: "#ebe8fc", color: "#2d2380" }
  // Follow up automatico 24 ore prima di una Demo o Post demo (Calendario.dc.html, auto)
  if (item.tone === "auto") return { background: "#e3f5ea", color: "#1f7a45" }
  if (item.tone === "meet") return { background: "#111111", color: "#ffffff" }
  if (item.tone === "draft") return { background: "#f5f5f5", color: "#111111", outline: "2px dashed #111111", outlineOffset: -2 }
  // Stessa ricetta del viola del file: fondo tenue e testo scuro della tinta del collega
  return {
    background: `color-mix(in srgb, ${item.color} 12%, white)`,
    color: `color-mix(in srgb, ${item.color} 55%, black)`,
  }
}

type Segment = { item: CalItem; from: number; to: number; lane: number; lanes: number }

/** Eventi del giorno; quelli che si sovrappongono si dividono la colonna in parti uguali */
function daySegments(items: CalItem[], day: Date) {
  const dayEnd = addDays(day, 1)
  const segments: Segment[] = items
    .filter((item) => !item.allDay && overlapsDay(item, day))
    .map((item) => {
      const end = itemEnd(item)
      return {
        item,
        from: Math.max(item.start <= day ? 0 : minutesOf(item.start), DAY_START * 60),
        to: Math.min(end >= dayEnd ? 24 * 60 : minutesOf(end), DAY_END * 60),
        lane: 0,
        lanes: 1,
      }
    })
    .filter((s) => s.to > s.from)
    .sort((a, b) => a.from - b.from || b.to - a.to)

  let cluster: Segment[] = []
  let laneEnds: number[] = []
  const close = () => {
    for (const s of cluster) s.lanes = laneEnds.length
    cluster = []
    laneEnds = []
  }
  for (const s of segments) {
    if (laneEnds.every((end) => end <= s.from)) close()
    const free = laneEnds.findIndex((end) => end <= s.from)
    s.lane = free === -1 ? laneEnds.length : free
    laneEnds[s.lane] = s.to
    cluster.push(s)
  }
  close()
  return segments
}

/** Segue il puntatore anche se l'evento cambia colonna e viene ricreato */
function trackPointer(onMove: (e: PointerEvent) => void, onEnd: (cancelled: boolean) => void) {
  function finish(e: PointerEvent) {
    window.removeEventListener("pointermove", onMove)
    window.removeEventListener("pointerup", finish)
    window.removeEventListener("pointercancel", finish)
    onEnd(e.type === "pointercancel")
  }
  window.addEventListener("pointermove", onMove)
  window.addEventListener("pointerup", finish)
  window.addEventListener("pointercancel", finish)
}

function activateOnKey(e: React.KeyboardEvent<HTMLElement>, action: (el: HTMLElement) => void) {
  if (e.key !== "Enter" && e.key !== " ") return
  e.preventDefault()
  action(e.currentTarget)
}

// ── Settimana ────────────────────────────────────────────────────────
export function WeekGrid({ days, now, items, selectable, onSelect, onItemClick, onItemChange, onItemChangeEnd }: GridProps) {
  const columnsRef = useRef<(HTMLDivElement | null)[]>([])
  // Deciso quando il dito tocca: se quel tocco chiude un modulo aperto, non ne apre un altro
  const tapRef = useRef(false)
  const [selection, setSelection] = useState<{ start: Date; end: Date } | null>(null)

  const nowMinutes = minutesOf(now)
  const showNow = days.some((d) => dayKey(d) === dayKey(now)) && nowMinutes >= DAY_START * 60 && nowMinutes <= DAY_END * 60
  const nowTop = ((nowMinutes - DAY_START * 60) / 60) * HOUR

  /** Giorno e quarto d'ora sotto il puntatore */
  function slotAt(clientX: number, clientY: number) {
    const rects = columnsRef.current.map((el) => el!.getBoundingClientRect())
    const found = rects.findIndex((r) => clientX < r.right)
    const column = found === -1 ? rects.length - 1 : found
    const raw = DAY_START * 60 + ((clientY - rects[column].top) / HOUR) * 60
    const minutes = Math.min(Math.max(Math.floor(raw / SNAP) * SNAP, DAY_START * 60), DAY_END * 60 - SNAP)
    const day = days[column]
    return { column, minutes, date: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes) }
  }

  function startSelection(e: React.PointerEvent) {
    const touch = e.pointerType === "touch"
    tapRef.current = touch && selectable
    if (touch || e.button !== 0 || !selectable) return
    if ((e.target as HTMLElement).closest("[data-event-id]")) return
    const origin = slotAt(e.clientX, e.clientY).date
    let range = { start: origin, end: addMinutes(origin, SNAP) }
    setSelection(range)
    trackPointer(
      (ev) => {
        const current = slotAt(ev.clientX, ev.clientY).date
        range =
          current < origin
            ? { start: current, end: addMinutes(origin, SNAP) }
            : { start: origin, end: addMinutes(current, SNAP) }
        setSelection(range)
      },
      (cancelled) => {
        setSelection(null)
        if (!cancelled) onSelect(range.start, range.end)
      }
    )
  }

  function startChange(e: React.PointerEvent, item: CalItem, resize: boolean) {
    if (e.button !== 0) return
    e.stopPropagation()
    const origin = slotAt(e.clientX, e.clientY)
    const duration = itemEnd(item).getTime() - item.start.getTime()
    let changed = false
    trackPointer(
      (ev) => {
        const current = slotAt(ev.clientX, ev.clientY)
        if (!changed && current.column === origin.column && current.minutes === origin.minutes) return
        changed = true
        if (resize) {
          const min = addMinutes(item.start, SNAP)
          const end = addMinutes(current.date, SNAP)
          onItemChange(item.id, item.start, end > min ? end : min)
          return
        }
        const s = item.start
        const start = new Date(
          s.getFullYear(),
          s.getMonth(),
          s.getDate() + current.column - origin.column,
          s.getHours(),
          s.getMinutes() + current.minutes - origin.minutes
        )
        onItemChange(item.id, start, new Date(start.getTime() + duration))
      },
      () => {
        if (changed) onItemChangeEnd()
      }
    )
  }

  return (
    <div className="min-w-0 flex-1 overflow-auto">
      <div className="flex min-w-[760px]">
        <div className="relative w-14 shrink-0">
          {/* 45px e non 52: la prima etichetta sporge di 7px sopra la griglia */}
          <div className="sticky top-0 z-[6] mb-[7px] h-[45px] bg-white" />
          {showNow && (
            <span
              className="absolute right-1 z-[2] rounded-[6px] px-[5px] py-0.5 text-[11px] leading-[14px] font-semibold text-white"
              style={{ top: 52 + nowTop - 9, background: NOW }}
            >
              {String(now.getHours()).padStart(2, "0")}:{String(now.getMinutes()).padStart(2, "0")}
            </span>
          )}
          {Array.from({ length: DAY_END - DAY_START }, (_, i) => (
            <div
              key={i}
              className="pr-2.5 text-right text-[12px] text-[#6a6a6a]"
              style={{ height: HOUR, transform: "translateY(-7px)" }}
            >
              {DAY_START + i}:00
            </div>
          ))}
        </div>

        {days.map((day, column) => {
          const sunday = column === 6
          const today = dayKey(day) === dayKey(now)
          // Dall'orario a sinistra fino a oggi una linea sottile li unisce (Gabriele)
          const beforeToday = days.slice(column + 1).some((d) => dayKey(d) === dayKey(now))
          return (
            <div key={dayKey(day)} className="min-w-24 flex-1 border-l border-[#efefef]">
              <div className="sticky top-0 z-[5] flex h-[53px] flex-col items-center justify-center gap-0.5 border-b border-[#efefef] bg-white">
                <span className="text-[12px] font-semibold tracking-[0.4px]" style={{ color: sunday ? RED : "#6a6a6a" }}>
                  {DAY_NAMES[column]}
                </span>
                <span
                  aria-current={today ? "date" : undefined}
                  className={`flex h-7 items-center font-semibold ${today ? "w-7 justify-center rounded-full text-[14px] text-white" : "text-[16px]"}`}
                  style={today ? { background: sunday ? RED : "#111111" } : { color: sunday ? RED : "#222222" }}
                >
                  {day.getDate()}
                </span>
              </div>
              <div
                ref={(el) => {
                  columnsRef.current[column] = el
                }}
                onPointerDown={startSelection}
                onClick={(e) => {
                  // Con il dito si scorre: per creare basta un tocco
                  if (!tapRef.current || (e.target as HTMLElement).closest("[data-event-id]")) return
                  const { date } = slotAt(e.clientX, e.clientY)
                  onSelect(date, addMinutes(date, SNAP))
                }}
                className="relative select-none"
                style={{
                  height: (DAY_END - DAY_START) * HOUR,
                  backgroundImage:
                    "repeating-linear-gradient(to bottom, transparent 0, transparent 63px, #efefef 63px, #efefef 64px)",
                }}
              >
                {beforeToday && showNow && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 z-[3] h-px opacity-40"
                    style={{ top: nowTop + 0.5, background: NOW }}
                  />
                )}
                {today && showNow && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 z-[3] h-0.5"
                    style={{ top: nowTop, background: NOW }}
                  >
                    <span className="absolute -top-1 -left-[5px] h-2.5 w-2.5 rounded-full" style={{ background: NOW }} />
                  </div>
                )}
                {selection &&
                  daySegments([{ id: "selezione", title: "", allDay: false, tone: "draft", ...selection }], day).map((s) => (
                    <div
                      key="selezione"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-[3px] z-[2] rounded-[10px] bg-[#111111]/8"
                      style={{ top: ((s.from - DAY_START * 60) / 60) * HOUR, height: ((s.to - s.from) / 60) * HOUR }}
                    />
                  ))}
                {daySegments(items, day).map(({ item, from, to, lane, lanes }) => {
                  const height = ((to - from) / 60) * HOUR - 4
                  const time = `${clock(minutesOf(item.start))}, ${clock(minutesOf(itemEnd(item)))}`
                  // Sotto i 20px (un quarto d'ora) con i margini del file il testo sparirebbe
                  const tiny = height < 20
                  return (
                    <div
                      key={item.id}
                      data-event-id={item.id}
                      title={`${item.title}, ${time}`}
                      role={item.clickable ? "button" : undefined}
                      tabIndex={item.clickable ? 0 : undefined}
                      onClick={item.clickable ? (e) => onItemClick(item.id, e.currentTarget) : undefined}
                      onKeyDown={item.clickable ? (e) => activateOnKey(e, (el) => onItemClick(item.id, el)) : undefined}
                      onPointerDown={item.editable ? (e) => startChange(e, item, false) : undefined}
                      className={`absolute overflow-hidden rounded-[10px] ${tiny ? "px-2" : "px-2 py-1.5"} ${FOCUS} ${item.editable ? "z-[1] cursor-move touch-none" : ""} ${item.clickable ? "cursor-pointer transition-[filter] duration-150 hover:brightness-95" : ""}`}
                      style={{
                        ...toneStyle(item),
                        top: ((from - DAY_START * 60) / 60) * HOUR + 2,
                        height,
                        left: `calc(${(lane * 100) / lanes}% + 3px)`,
                        width: `calc(${100 / lanes}% - 6px)`,
                      }}
                    >
                      <div
                        className={`text-[12px] font-semibold ${tiny ? "truncate" : ""}`}
                        style={{ lineHeight: tiny ? `${height}px` : 1.25 }}
                      >
                        {item.title}
                      </div>
                      {!tiny && <div className="mt-0.5 text-[11px] font-medium opacity-75">{time}</div>}
                      {item.editable && (
                        <div
                          onPointerDown={(e) => startChange(e, item, true)}
                          className="absolute inset-x-0 bottom-0 flex h-2 cursor-ns-resize touch-none items-center justify-center"
                        >
                          <span className="h-[3px] w-5 rounded-full bg-[#111111]/50" />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Mese ─────────────────────────────────────────────────────────────
const MAX_PER_DAY = 3

export function MonthGrid({
  days,
  month,
  now,
  items,
  selectable,
  onSelect,
  onItemClick,
  onItemChange,
  onItemChangeEnd,
}: GridProps & { month: number }) {
  // Deciso quando il dito tocca: se quel tocco chiude un modulo aperto, non ne apre un altro
  const tapRef = useRef(false)
  const [selection, setSelection] = useState<{ from: number; to: number } | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  /** Indice del giorno sotto il puntatore, -1 se è fuori dalla griglia */
  function dayAt(clientX: number, clientY: number) {
    const cell = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>("[data-day]")
    return cell ? Number(cell.dataset.day) : -1
  }

  function startSelection(e: React.PointerEvent, origin: number) {
    const touch = e.pointerType === "touch"
    tapRef.current = touch && selectable
    if (touch || e.button !== 0 || !selectable) return
    if ((e.target as HTMLElement).closest("[data-event-id], button")) return
    let range = { from: origin, to: origin }
    setSelection(range)
    trackPointer(
      (ev) => {
        const current = dayAt(ev.clientX, ev.clientY)
        if (current === -1) return
        range = { from: Math.min(origin, current), to: Math.max(origin, current) }
        setSelection(range)
      },
      (cancelled) => {
        setSelection(null)
        if (!cancelled) onSelect(days[range.from], addDays(days[range.to], 1))
      }
    )
  }

  function startMove(e: React.PointerEvent, item: CalItem, origin: number) {
    if (e.button !== 0) return
    e.stopPropagation()
    const duration = itemEnd(item).getTime() - item.start.getTime()
    let last = origin
    trackPointer(
      (ev) => {
        const current = dayAt(ev.clientX, ev.clientY)
        if (current === -1 || current === last) return
        last = current
        const s = item.start
        const start = new Date(s.getFullYear(), s.getMonth(), s.getDate() + current - origin, s.getHours(), s.getMinutes())
        onItemChange(item.id, start, new Date(start.getTime() + duration))
      },
      () => {
        if (last !== origin) onItemChangeEnd()
      }
    )
  }

  return (
    <div className="min-w-0 flex-1 overflow-auto pb-4">
      <div className="grid min-w-[700px] grid-cols-7">
        {DAY_NAMES.map((name, i) => (
          <div
            key={name}
            className="sticky top-0 z-[2] border-b border-[#efefef] bg-white px-2.5 pt-3 pb-2 text-[12px] font-semibold tracking-[0.4px]"
            style={{ color: i === 6 ? RED : "#6a6a6a" }}
          >
            {name}
          </div>
        ))}
        {days.map((day, index) => {
          const key = dayKey(day)
          const sunday = index % 7 === 6
          const today = key === dayKey(now)
          const inMonth = day.getMonth() === month
          const selected = selection !== null && index >= selection.from && index <= selection.to
          const list = items
            .filter((item) => overlapsDay(item, day))
            // La bozza e l'evento in modifica sempre in vista, poi i giorni interi, poi per ora
            .sort(
              (a, b) =>
                Number(b.editable ?? false) - Number(a.editable ?? false) ||
                Number(b.allDay) - Number(a.allDay) ||
                a.start.getTime() - b.start.getTime()
            )
          const isExpanded = expanded.has(key)
          const shown = isExpanded ? list : list.slice(0, MAX_PER_DAY)
          const more = list.length - MAX_PER_DAY
          return (
            <div
              key={key}
              data-day={index}
              onPointerDown={(e) => startSelection(e, index)}
              onClick={(e) => {
                if (!tapRef.current || (e.target as HTMLElement).closest("[data-event-id], button")) return
                onSelect(day, addDays(day, 1))
              }}
              className={`flex min-h-28 min-w-0 flex-col gap-1 border-b border-[#efefef] px-1.5 py-2 select-none ${index % 7 === 0 ? "" : "border-l"}`}
              style={{ background: selected ? "#f0f0f0" : inMonth ? "#ffffff" : "#fafafa" }}
            >
              <span
                aria-current={today ? "date" : undefined}
                className="mb-0.5 flex h-[26px] min-w-[26px] items-center justify-center self-start rounded-full px-1 text-[13px] font-semibold"
                style={
                  today
                    ? { background: sunday ? RED : "#111111", color: "#ffffff" }
                    : { color: sunday ? RED : inMonth ? "#222222" : "#b5b5b5" }
                }
              >
                {day.getDate()}
              </span>
              {shown.map((item) => {
                const startsHere = !item.allDay && dayKey(item.start) === key
                const label = startsHere ? `${clock(minutesOf(item.start))} ${item.title}` : item.title
                return (
                  <div
                    key={item.id}
                    data-event-id={item.id}
                    title={label}
                    role={item.clickable ? "button" : undefined}
                    tabIndex={item.clickable ? 0 : undefined}
                    onClick={item.clickable ? (e) => onItemClick(item.id, e.currentTarget) : undefined}
                    onKeyDown={item.clickable ? (e) => activateOnKey(e, (el) => onItemClick(item.id, el)) : undefined}
                    onPointerDown={item.editable ? (e) => startMove(e, item, index) : undefined}
                    className={`truncate rounded-[6px] px-1.5 py-[3px] text-[12px] leading-[1.3] font-medium ${FOCUS} ${item.editable ? "cursor-move touch-none" : ""} ${item.clickable ? "cursor-pointer transition-[filter] duration-150 hover:brightness-95" : ""}`}
                    style={toneStyle(item)}
                  >
                    {label}
                  </div>
                )
              })}
              {more > 0 && (
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpanded((prev) => {
                      const next = new Set(prev)
                      if (!next.delete(key)) next.add(key)
                      return next
                    })
                  }
                  className={`cursor-pointer rounded-[6px] px-1.5 text-left text-[12px] font-medium text-[#6a6a6a] transition-colors duration-150 hover:text-[#111111] ${FOCUS}`}
                >
                  {isExpanded ? "Mostra meno" : more === 1 ? "+1 altro" : `+${more} altri`}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Selettore Settimana / Mese: si tocca o si trascina ───────────────
export function CalendarViewTabs({ view, onChange }: { view: number; onChange: (view: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null)
  const start = useRef<{ x: number; moved: boolean } | null>(null)
  const count = VIEWS.length
  const clamp = (i: number) => Math.min(Math.max(i, 0), count - 1)

  // Posizione del cursore come frazione della larghezza utile (4px di margine per lato)
  function fraction(el: HTMLElement, clientX: number) {
    const rect = el.getBoundingClientRect()
    const inner = rect.width - 8
    return Math.min(Math.max(clientX - rect.left - 4 - inner / count / 2, 0), inner - inner / count) / inner
  }

  const live = drag === null ? view : clamp(Math.round(drag * count))

  return (
    <div
      role="tablist"
      aria-label="Vista"
      onPointerDown={(e) => {
        start.current = { x: e.clientX, moved: false }
      }}
      onPointerMove={(e) => {
        const s = start.current
        if (!s) return
        if (!s.moved) {
          if (Math.abs(e.clientX - s.x) < 4) return
          // Rilasciato fuori dal selettore prima di iniziare a trascinare
          if (e.buttons === 0) {
            start.current = null
            return
          }
          e.currentTarget.setPointerCapture(e.pointerId)
          s.moved = true
        }
        setDrag(fraction(e.currentTarget, e.clientX))
      }}
      onPointerUp={(e) => {
        const moved = start.current?.moved
        start.current = null
        if (!moved) return
        onChange(clamp(Math.round(fraction(e.currentTarget, e.clientX) * count)))
        setDrag(null)
      }}
      onPointerCancel={() => {
        start.current = null
        setDrag(null)
      }}
      onKeyDown={(e) => {
        const next = e.key === "ArrowRight" ? view + 1 : e.key === "ArrowLeft" ? view - 1 : null
        if (next === null) return
        e.preventDefault()
        onChange(clamp(next))
        e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[clamp(next)]?.focus()
      }}
      className={`relative grid w-[248px] touch-none grid-cols-2 rounded-full bg-[#f5f5f5] p-1 select-none ${drag === null ? "cursor-grab" : "cursor-grabbing"}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 bottom-1 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
        style={{
          left: `calc(4px + (100% - 8px) * ${drag ?? view / count})`,
          width: `calc((100% - 8px) / ${count})`,
          transition: drag === null ? "left 350ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
        }}
      />
      {VIEWS.map((label, i) => (
        <button
          key={label}
          type="button"
          role="tab"
          aria-selected={i === view}
          tabIndex={i === view ? 0 : -1}
          onClick={() => onChange(i)}
          className={`relative z-[1] h-9 cursor-[inherit] rounded-full text-[14px] transition-colors duration-200 ${FOCUS} ${i === live ? "font-semibold text-[#111111]" : "font-medium text-[#8a8a8a] hover:text-[#222222]"}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
