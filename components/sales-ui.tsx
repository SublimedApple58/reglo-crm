"use client"

import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"

// Pezzi comuni alle pagine del nuovo CRM Sales (mockup di Gabriele, dicembre 2026), alle misure dei file.

export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--c-111111)]"
export const FIELD =
  "h-11 w-full rounded-[14px] bg-[color:var(--c-ffffff)] px-4 text-[15px] font-normal text-[color:var(--c-222222)] shadow-[inset_0_0_0_1px_var(--c-dddddd)] outline-none transition-shadow duration-150 placeholder:text-[color:var(--c-9a9a9a)] focus:shadow-[inset_0_0_0_1.5px_var(--c-111111)]"
export const POPOVER = "bg-[color:var(--c-ffffff)] shadow-[inset_0_0_0_1px_var(--c-dddddd),0_16px_40px_-16px_rgba(0,0,0,0.25)]"
export const ROUND_OUTLINE = `flex shrink-0 cursor-pointer items-center justify-center rounded-full bg-[color:var(--c-ffffff)] text-[color:var(--c-222222)] shadow-[inset_0_0_0_1px_var(--c-dddddd)] transition-colors duration-[120ms] hover:bg-[color:var(--c-f0f0f0)] ${FOCUS}`

/** Icone Tabler, tratto 1,9. */
export function Icon({
  paths,
  size = 20,
  stroke = 1.9,
  className = "",
}: {
  paths: string[]
  size?: number
  stroke?: number
  className?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export const PATHS = {
  x: ["M18 6l-12 12", "M6 6l12 12"],
  plus: ["M12 5v14", "M5 12h14"],
  search: ["M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0", "M21 21l-6 -6"],
  down: ["M6 9l6 6l6 -6"],
  left: ["M15 6l-6 6l6 6"],
  right: ["M9 6l6 6l-6 6"],
  phone: [
    "M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2a16 16 0 0 1 -15 -15a2 2 0 0 1 2 -2",
  ],
  building: ["M3 21h18", "M9 8h1", "M9 12h1", "M9 16h1", "M14 8h1", "M14 12h1", "M14 16h1", "M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16"],
  check: ["M5 12l5 5l10 -10"],
  calendar: [
    "M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z",
    "M16 3v4",
    "M8 3v4",
    "M4 11h16",
  ],
  mail: ["M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z", "M3 7l9 6l9 -6"],
  video: [
    "M15 10l4.55 -2.28a1 1 0 0 1 1.45 .9v6.76a1 1 0 0 1 -1.45 .9l-4.55 -2.28z",
    "M3 8a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z",
  ],
  user: ["M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0", "M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"],
  pin: ["M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0", "M17.66 16.66l-4.24 4.24a2 2 0 0 1 -2.83 0l-4.25 -4.24a8 8 0 1 1 11.31 0z"],
  trash: [
    "M4 7l16 0",
    "M10 11l0 6",
    "M14 11l0 6",
    "M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12",
    "M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3",
  ],
  eraser: [
    "M19 20h-10.5l-4.21 -4.3a1 1 0 0 1 0 -1.41l10 -10a1 1 0 0 1 1.41 0l5 5a1 1 0 0 1 0 1.41l-9.2 9.3",
    "M18 13.3l-6.3 -6.3",
  ],
  pencil: ["M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4", "M13.5 6.5l4 4"],
  clock: ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M12 7v5l3 3"],
}

/** «3.992»: in italiano il punto delle migliaia va forzato sui numeri di quattro cifre. */
export function formatCount(value: number) {
  return String(value).replace(/\B(?=(\d{3})+$)/g, ".")
}

export function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’`]/g, "'")
    .toLowerCase()
}

export type Person = { id: string; name: string; color: string; avatar: string | null }

/** Geist non ha la freccia: come nel file, la disegna il font di sistema. */
export function ArrowText({ text }: { text: string }) {
  const [before, ...after] = text.split("→")
  if (after.length === 0) return text
  return (
    <>
      {before}
      <span style={{ fontFamily: "system-ui, sans-serif", lineHeight: 0 }}>→</span>
      {after.join("→")}
    </>
  )
}

/** Nome breve per gli elenchi: «Gabriele», oppure «Gabriele T.» se c'è un omonimo. */
export function shortName(person: Person, all: Person[]) {
  const [first, ...rest] = person.name.split(" ")
  const twin = all.some((p) => p.id !== person.id && p.name.split(" ")[0] === first)
  return twin && rest[0] ? `${first} ${rest[0][0]}.` : first
}

/** Foto del sales; senza foto le iniziali sul suo colore; senza sales un cerchio vuoto. */
export function SalesAvatar({ person, size }: { person: Person | null | undefined; size: number }) {
  const style = { width: size, height: size }
  if (!person) {
    return (
      <span
        aria-hidden="true"
        style={style}
        className="inline-block shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_var(--c-c9c9c9)]"
      />
    )
  }
  if (person.avatar) {
    return (
      <span
        aria-hidden="true"
        style={{ ...style, backgroundImage: `url(${JSON.stringify(person.avatar)})` }}
        className="inline-block shrink-0 rounded-full bg-[color:var(--c-eeeeee)] bg-cover bg-center"
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...style, backgroundColor: person.color, fontSize: Math.max(9, Math.round(size * 0.4)) }}
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
    >
      {person.name
        .split(" ")
        .map((w) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()}
    </span>
  )
}

/** Tre puntini al posto del testo durante un salvataggio: il tasto non cambia larghezza. */
export function Pending({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <span className="relative inline-flex items-center justify-center">
      {show && (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center gap-0.5">
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="h-1.5 w-1.5 animate-pulse rounded-full bg-current"
              style={{ animationDelay: `${delay}ms`, animationDuration: "900ms" }}
            />
          ))}
        </span>
      )}
      <span className={show ? "opacity-0" : ""}>{children}</span>
    </span>
  )
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Finestra: sfondo scuro, raggio 28px, Esc e clic fuori per chiudere, focus trattenuto e poi restituito. */
export function Dialog({
  labelledBy,
  onClose,
  className = "",
  role = "dialog",
  locked = false,
  keepOpen = false,
  overflow = "panel",
  backdrop = "bg-[rgba(17,17,17,0.35)] backdrop-blur-[10px] p-4 sm:p-6",
  children,
}: {
  labelledBy: string
  onClose: () => void
  className?: string
  role?: "dialog" | "alertdialog"
  /** Durante un salvataggio la finestra non si chiude. */
  locked?: boolean
  /** Con modifiche non salvate un clic fuori non chiude. */
  keepOpen?: boolean
  /** "page": scorre lo sfondo, così i calendari possono uscire dalla finestra. */
  overflow?: "panel" | "page"
  /** Colore dello sfondo e distanza dai bordi dello schermo. */
  backdrop?: string
  children: React.ReactNode
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  const lockedRef = useRef(locked)
  const pressedOutside = useRef(false)

  useEffect(() => {
    closeRef.current = onClose
    lockedRef.current = locked
  })

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    if (!panel?.contains(document.activeElement)) panel?.focus({ preventScroll: true })

    function onKeyDown(e: KeyboardEvent) {
      // Un menu aperto dentro la finestra gestisce da sé il suo Esc
      if (e.defaultPrevented) return
      if (e.key === "Escape") {
        if (!lockedRef.current) closeRef.current()
        return
      }
      if (e.key !== "Tab" || !panel) return
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      const current = document.activeElement
      if (e.shiftKey && (current === first || current === panel)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && current === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      previous?.focus?.({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex leading-[normal] text-[color:var(--c-222222)] duration-150 animate-in fade-in ${backdrop} ${
        overflow === "page" ? "overflow-y-auto" : ""
      }`}
      onPointerDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedOutside.current && !locked && !keepOpen) onClose()
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`m-auto max-w-full rounded-[28px] bg-[color:var(--c-ffffff)] p-5 outline-none sm:p-7 ${
          overflow === "page" ? "" : "max-h-full overflow-y-auto"
        } ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body
  )
}

export function CloseButton({ onClick, disabled = false }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label="Chiudi"
      className={`relative h-9 w-9 after:absolute after:-inset-1 ${ROUND_OUTLINE}`}
    >
      <Icon paths={PATHS.x} size={16} stroke={2} />
    </button>
  )
}

export type SelectOption = {
  value: string
  label: string
  /** Pallino o foto a sinistra del testo. */
  leading?: React.ReactNode
  muted?: boolean
}

/** Menu a tendina disegnato (mai select native): frecce, Inizio/Fine, lettere, Invio ed Esc. */
export function SelectMenu({
  label,
  value,
  options,
  onChange,
  side = "down",
  columns = 1,
  disabled = false,
  check = false,
  anchored = true,
  buttonClass = "h-11 w-full gap-2.5 rounded-[14px] pr-3.5 pl-4 text-[15px] font-medium",
  panelClass = "inset-x-0 gap-0.5",
  optionClass = "px-3",
  buttonLeading,
}: {
  /** Nome letto dai lettori di schermo. */
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  side?: "up" | "down"
  columns?: 1 | 2
  disabled?: boolean
  /** Spunta sulla voce scelta. */
  check?: boolean
  /** Con false l'elenco si allinea al contenitore «relative» che comprende anche l'etichetta. */
  anchored?: boolean
  buttonClass?: string
  panelClass?: string
  optionClass?: string
  /** Pallino o foto sul tasto, se diverso da quello nell'elenco. */
  buttonLeading?: React.ReactNode
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const typed = useRef({ text: "", at: 0 })
  const current = options.find((o) => o.value === value)

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [open])

  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [open, active])

  function show() {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }

  function pick(option: SelectOption | undefined) {
    if (!option) return
    setOpen(false)
    buttonRef.current?.focus({ preventScroll: true })
    if (option.value !== value) onChange(option.value)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const last = options.length - 1
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault()
        show()
      }
      return
    }
    const moves: Record<string, number> = {
      ArrowDown: active + columns,
      ArrowUp: active - columns,
      Home: 0,
      End: last,
      ...(columns === 2 ? { ArrowRight: active + 1, ArrowLeft: active - 1 } : {}),
    }
    if (e.key in moves) {
      e.preventDefault()
      setActive(Math.min(last, Math.max(0, moves[e.key])))
    } else if (e.key === "Enter" || (e.key === " " && !typed.current.text)) {
      e.preventDefault()
      pick(options[active])
    } else if (e.key === "Escape") {
      e.preventDefault()
      e.nativeEvent.stopImmediatePropagation()
      setOpen(false)
    } else if (e.key === "Tab") {
      setOpen(false)
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      const now = e.timeStamp
      const text = (now - typed.current.at > 700 ? "" : typed.current.text) + normalizeText(e.key)
      typed.current = { text, at: now }
      const found = options.findIndex((o) => normalizeText(o.label).startsWith(text))
      if (found >= 0) setActive(found)
    }
    if (e.key.length !== 1) typed.current = { text: "", at: 0 }
  }

  return (
    <div ref={rootRef} className={anchored ? "relative" : ""}>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className={`flex cursor-pointer items-center bg-[color:var(--c-ffffff)] text-left text-[color:var(--c-222222)] disabled:cursor-default ${buttonClass} ${FOCUS} ${
          open ? "shadow-[inset_0_0_0_1.5px_var(--c-111111)]" : "shadow-[inset_0_0_0_1px_var(--c-dddddd)]"
        }`}
      >
        {buttonLeading ?? current?.leading}
        <span className={`min-w-0 flex-1 truncate ${current?.muted ? "text-[color:var(--c-8a8a8a)]" : ""}`}>{current?.label}</span>
        <Icon paths={PATHS.down} size={16} className="text-[color:var(--c-6a6a6a)]" />
      </button>
      {open && (
        <div
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className={`absolute z-30 grid max-h-[320px] overflow-y-auto rounded-[20px] p-1.5 duration-100 animate-in fade-in ${POPOVER} ${
            side === "up" ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"
          } ${panelClass} ${columns === 2 ? "grid-cols-2" : "grid-cols-1"}`}
        >
          {options.map((option, index) => {
            const selected = option.value === value
            return (
              <div
                key={option.value}
                id={`${id}-${index}`}
                data-index={index}
                role="option"
                aria-selected={selected}
                onPointerMove={() => setActive(index)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(option)}
                className={`flex h-10 min-w-0 cursor-pointer items-center gap-2.5 rounded-[12px] text-left text-[14px] ${optionClass} ${
                  option.muted ? "text-[color:var(--c-6a6a6a)]" : "text-[color:var(--c-222222)]"
                } ${selected ? "bg-[color:var(--c-f0f0f0)] font-semibold" : index === active ? "bg-[color:var(--c-f0f0f0)] font-medium" : "font-medium"}`}
              >
                {option.leading}
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {check && selected && <Icon paths={PATHS.check} size={16} stroke={2.2} className="text-[color:var(--c-111111)]" />}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block shrink-0 rounded-full"
      style={{ width: size, height: size, backgroundColor: color }}
    />
  )
}

export const SOLID_BUTTON = `flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[color:var(--c-111111)] font-semibold whitespace-nowrap text-[color:var(--c-on-ink)] transition-colors duration-150 enabled:hover:bg-[color:var(--c-2b2b2b)] disabled:cursor-default ${FOCUS}`
export const OUTLINE_BUTTON = `flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[color:var(--c-ffffff)] font-semibold whitespace-nowrap text-[color:var(--c-222222)] shadow-[inset_0_0_0_1px_var(--c-dddddd)] transition-colors duration-150 enabled:hover:bg-[color:var(--c-f0f0f0)] disabled:cursor-default ${FOCUS}`

/** Interruttore 44×26 dei mockup (solo la parte grafica). */
export function SwitchTrack({ on, color = "#111111" }: { on: boolean; color?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ background: on ? color : "var(--c-d4d4d4)" }}
      className="flex h-[26px] w-11 shrink-0 rounded-full p-[3px] transition-colors duration-200"
    >
      <span
        className={`h-5 w-5 rounded-full bg-white transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${on ? "translate-x-[18px]" : ""}`}
      />
    </span>
  )
}

/** Selettore a segmenti: si clicca, si trascina e si usa con le frecce. */
export function SegmentedTabs<T extends string>({
  label,
  value,
  options,
  onChange,
  className = "",
  textClass = "text-[14px]",
  disabled = false,
  iconOnly = false,
}: {
  label: string
  value: T
  options: { value: T; label: string; icon?: React.ReactNode }[]
  onChange: (value: T) => void
  className?: string
  textClass?: string
  disabled?: boolean
  /** Solo icone (44px), il nome resta per lettori di schermo e tooltip. */
  iconOnly?: boolean
}) {
  const count = options.length
  const index = Math.max(0, options.findIndex((o) => o.value === value))
  const [drag, setDrag] = useState<number | null>(null)
  const start = useRef<{ x: number; moved: boolean } | null>(null)
  const justDragged = useRef(false)
  const listRef = useRef<HTMLDivElement>(null)

  // Posizione del cursore, da 0 a (count - 1) / count
  function ratioAt(el: HTMLElement, x: number) {
    const rect = el.getBoundingClientRect()
    const inner = rect.width - 8
    return Math.min(Math.max(x - rect.left - 4 - inner / count / 2, 0), inner - inner / count) / inner
  }
  const nearest = (ratio: number) => Math.min(Math.max(Math.round(ratio * count), 0), count - 1)

  function end(e: React.PointerEvent<HTMLDivElement>, commit: boolean) {
    const moved = start.current?.moved
    start.current = null
    if (!moved) return
    justDragged.current = true
    setTimeout(() => (justDragged.current = false), 0)
    setDrag(null)
    if (commit) onChange(options[nearest(ratioAt(e.currentTarget, e.clientX))].value)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: count - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    const target = Math.min(count - 1, Math.max(0, next))
    onChange(options[target].value)
    listRef.current?.querySelectorAll<HTMLElement>("[role=tab]")[target]?.focus()
  }

  const ratio = drag ?? index / count
  const live = drag === null ? index : nearest(drag)

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        if (e.button === 0 && !disabled) start.current = { x: e.clientX, moved: false }
      }}
      onPointerMove={(e) => {
        if (!start.current) return
        if (!start.current.moved) {
          if (Math.abs(e.clientX - start.current.x) < 4) return
          start.current.moved = true
          e.currentTarget.setPointerCapture(e.pointerId)
        }
        setDrag(ratioAt(e.currentTarget, e.clientX))
      }}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      className={`relative grid max-w-full touch-none rounded-full bg-[color:var(--c-f5f5f5)] p-1 select-none ${
        disabled ? "cursor-default opacity-50" : drag === null ? "cursor-grab" : "cursor-grabbing"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 rounded-full bg-[color:var(--c-ffffff)] shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
        style={{
          left: `calc(4px + (100% - 8px) * ${ratio})`,
          width: `calc((100% - 8px) / ${count})`,
          transition: drag === null ? "left 350ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
        }}
      />
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={i === index}
          disabled={disabled}
          tabIndex={i === index ? 0 : -1}
          aria-label={iconOnly ? o.label : undefined}
          title={iconOnly ? o.label : undefined}
          onClick={() => {
            if (!justDragged.current) onChange(o.value)
          }}
          className={`relative z-[1] inline-flex ${iconOnly ? "h-11 w-11" : "h-9"} cursor-[inherit] items-center justify-center gap-[7px] rounded-full whitespace-nowrap transition-colors duration-200 ${textClass} ${
            i === live ? "font-semibold text-[color:var(--c-111111)]" : "font-medium text-[color:var(--c-8a8a8a)]"
          } ${FOCUS}`}
        >
          {o.icon}
          {!iconOnly && o.label}
        </button>
      ))}
    </div>
  )
}
