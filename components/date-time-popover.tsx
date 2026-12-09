"use client"

import { useEffect, useRef, useState } from "react"
import { storedFromWall, wallFromInstant, wallLabel } from "@/lib/rome-time"
import { FOCUS, Icon, PATHS, POPOVER, ROUND_OUTLINE, SOLID_BUTTON } from "@/components/sales-ui"

const MONTHS = [
  "Gennaio",
  "Febbraio",
  "Marzo",
  "Aprile",
  "Maggio",
  "Giugno",
  "Luglio",
  "Agosto",
  "Settembre",
  "Ottobre",
  "Novembre",
  "Dicembre",
]
const WEEKDAYS = ["LUN", "MAR", "MER", "GIO", "VEN", "SAB", "DOM"]
const pad = (n: number) => String(n).padStart(2, "0")
const TIME_FIELD =
  "h-[42px] w-[60px] rounded-[12px] bg-[color:var(--c-ffffff)] text-center text-[15px] text-[color:var(--c-111111)] shadow-[inset_0_0_0_1px_var(--c-dddddd)] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--c-111111)]"

/**
 * Calendario con orario dei mockup. `value` è ora italiana "YYYY-MM-DDTHH:mm".
 * Il genitore deve avere `relative`; si chiude con Esc o toccando fuori dal genitore.
 */
export function DateTimePopover({
  value,
  onConfirm,
  onClose,
  side = "left",
  dateOnly = false,
}: {
  value: string
  onConfirm: (value: string) => void
  onClose: () => void
  side?: "left" | "right"
  dateOnly?: boolean
}) {
  const [date, setDate] = useState(value.slice(0, 10))
  const [hours, setHours] = useState(value.slice(11, 13))
  const [minutes, setMinutes] = useState(value.slice(14, 16))
  const [view, setView] = useState({ year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) - 1 })
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const panel = ref.current
    const opener = document.activeElement as HTMLElement | null
    panel?.scrollIntoView({ block: "nearest", behavior: "smooth" })
    panel?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus({ preventScroll: true })
    function onPointerDown(e: PointerEvent) {
      if (!panel?.parentElement?.contains(e.target as Node)) closeRef.current()
    }
    // In cattura: Esc chiude il calendario e non la finestra che lo contiene
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return
      e.preventDefault()
      e.stopImmediatePropagation()
      closeRef.current()
      opener?.focus({ preventScroll: true })
    }
    document.addEventListener("pointerdown", onPointerDown)
    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("keydown", onKeyDown, true)
    }
  }, [])

  const today = wallFromInstant(new Date()).slice(0, 10)
  const lead = (new Date(Date.UTC(view.year, view.month, 1)).getUTCDay() + 6) % 7
  const count = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate()

  function shiftMonth(by: number) {
    const d = new Date(Date.UTC(view.year, view.month + by, 1))
    setView({ year: d.getUTCFullYear(), month: d.getUTCMonth() })
  }

  function clamp(text: string, max: number) {
    const n = text.replace(/\D/g, "").slice(0, 2)
    return n === "" ? "" : n.length === 2 ? pad(Math.min(Number(n), max)) : n
  }

  function confirm() {
    onConfirm(dateOnly ? date : `${date}T${pad(Number(hours || 0))}:${pad(Number(minutes || 0))}`)
  }

  function onDayKey(e: React.KeyboardEvent, day: string) {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!by) return
    e.preventDefault()
    const next = new Date(storedFromWall(`${day}T00:00`).getTime() + by * 86_400_000)
    const iso = next.toISOString().slice(0, 10)
    setDate(iso)
    setView({ year: next.getUTCFullYear(), month: next.getUTCMonth() })
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-day="${iso}"]`)?.focus())
  }

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={dateOnly ? "Scegli la data" : "Scegli data e orario"}
      className={`absolute top-[calc(100%+10px)] z-[60] w-[320px] max-w-[calc(100vw-48px)] scroll-m-4 rounded-[28px] p-4 text-[color:var(--c-222222)] duration-150 animate-in fade-in ${POPOVER} ${
        side === "right" ? "right-0" : "left-0"
      }`}
    >
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => shiftMonth(-1)} aria-label="Mese precedente" className={`h-9 w-9 ${ROUND_OUTLINE}`}>
          <Icon paths={PATHS.left} size={16} />
        </button>
        <span aria-live="polite" className="text-[15px] font-semibold text-[color:var(--c-111111)]">
          {`${MONTHS[view.month]} ${view.year}`}
        </span>
        <button type="button" onClick={() => shiftMonth(1)} aria-label="Mese successivo" className={`h-9 w-9 ${ROUND_OUTLINE}`}>
          <Icon paths={PATHS.right} size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((d, i) => (
          <span
            key={d}
            className={`h-7 text-[11px] leading-7 font-semibold tracking-[0.4px] ${i === 6 ? "text-[color:var(--c-c13515)]" : "text-[color:var(--c-8a8a8a)]"}`}
          >
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`vuoto-${i}`} className="h-[38px]" />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const day = `${view.year}-${pad(view.month + 1)}-${pad(i + 1)}`
          const selected = day === date
          const sunday = (lead + i) % 7 === 6
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              aria-label={`${i + 1} ${MONTHS[view.month]}`}
              aria-pressed={selected}
              onClick={() => setDate(day)}
              onKeyDown={(e) => onDayKey(e, day)}
              className={`mx-auto h-[38px] w-full max-w-[38px] cursor-pointer rounded-full text-[14px] transition-colors duration-100 ${FOCUS} ${
                selected
                  ? "bg-[color:var(--c-111111)] font-semibold text-[color:var(--c-on-ink)]"
                  : day === today
                    ? "font-semibold text-[color:var(--c-111111)] shadow-[inset_0_0_0_1px_var(--c-111111)] hover:bg-[color:var(--c-f0f0f0)]"
                    : `font-medium hover:bg-[color:var(--c-f0f0f0)] ${day < today ? "text-[color:var(--c-c4c4c4)]" : sunday ? "text-[color:var(--c-c13515)]" : "text-[color:var(--c-222222)]"}`
              }`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      {!dateOnly && (
        <>
          <div className="my-3 h-px bg-[color:var(--c-efefef)]" />
          <div className="flex items-center gap-2">
            <span className="flex flex-1 items-center gap-2 text-[14px] text-[color:var(--c-6a6a6a)]">
              <Icon paths={PATHS.clock} size={18} />
              Orario
            </span>
            {(
              [
                ["Ore", hours, setHours, 23],
                ["Minuti", minutes, setMinutes, 59],
              ] as const
            ).map(([name, text, set, max], i) => (
              <span key={name} className="contents">
                {i === 1 && <span className="font-semibold">:</span>}
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  aria-label={name}
                  value={text}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => set(clamp(e.target.value, max))}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return
                    e.preventDefault()
                    confirm()
                  }}
                  className={TIME_FIELD}
                />
              </span>
            ))}
          </div>
        </>
      )}
      <button type="button" onClick={confirm} className={`mt-3.5 h-11 w-full px-5 text-[14px] ${SOLID_BUTTON}`}>
        Conferma
      </button>
    </div>
  )
}

/** Campo che apre il calendario. */
export function DateTimeField({
  label,
  value,
  onChange,
  side,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  side?: "left" | "right"
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative flex min-w-0 flex-col gap-2">
      <span className="text-[14px] font-semibold text-[color:var(--c-222222)]">{label}</span>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${wallLabel(value)}`}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-11 cursor-pointer items-center gap-2 rounded-[14px] bg-[color:var(--c-ffffff)] px-[18px] text-[15px] font-medium whitespace-nowrap text-[color:var(--c-222222)] transition-shadow duration-150 ${
          open ? "shadow-[inset_0_0_0_1.5px_var(--c-111111)]" : "shadow-[inset_0_0_0_1px_var(--c-dddddd)]"
        } ${FOCUS}`}
      >
        <Icon paths={PATHS.calendar} size={18} className="text-[color:var(--c-6a6a6a)]" />
        <span className="truncate">{wallLabel(value)}</span>
      </button>
      {open && (
        <DateTimePopover
          value={value}
          side={side}
          onClose={() => setOpen(false)}
          onConfirm={(v) => {
            setOpen(false)
            onChange(v)
          }}
        />
      )}
    </div>
  )
}
