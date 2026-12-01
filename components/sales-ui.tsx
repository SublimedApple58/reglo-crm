"use client"

import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"

// Pezzi comuni alle pagine del nuovo CRM Sales (mockup di Gabriele, dicembre 2026), alle misure dei file.

export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
export const FIELD =
  "h-11 w-full rounded-[14px] bg-white px-4 text-[15px] font-normal text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] outline-none transition-shadow duration-150 placeholder:text-[#9a9a9a] focus:shadow-[inset_0_0_0_1.5px_#111111]"
export const POPOVER = "bg-white shadow-[inset_0_0_0_1px_#dddddd,0_16px_40px_-16px_rgba(0,0,0,0.25)]"
export const ROUND_OUTLINE = `flex shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-colors duration-[120ms] hover:bg-[#f0f0f0] ${FOCUS}`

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

/** Foto del sales; senza foto le iniziali sul suo colore; senza sales un cerchio vuoto. */
export function SalesAvatar({ person, size }: { person: Person | null | undefined; size: number }) {
  const style = { width: size, height: size }
  if (!person) {
    return (
      <span
        aria-hidden="true"
        style={style}
        className="inline-block shrink-0 rounded-full shadow-[inset_0_0_0_1.5px_#c9c9c9]"
      />
    )
  }
  if (person.avatar) {
    return (
      <span
        aria-hidden="true"
        style={{ ...style, backgroundImage: `url(${JSON.stringify(person.avatar)})` }}
        className="inline-block shrink-0 rounded-full bg-[#eeeeee] bg-cover bg-center"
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
  children,
}: {
  labelledBy: string
  onClose: () => void
  className?: string
  role?: "dialog" | "alertdialog"
  /** Durante un salvataggio la finestra non si chiude. */
  locked?: boolean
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(17,17,17,0.35)] p-4 leading-[normal] text-[#222222] duration-150 animate-in fade-in sm:p-6"
      onPointerDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedOutside.current && !locked) onClose()
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`max-h-full max-w-full overflow-y-auto rounded-[28px] bg-white p-5 outline-none sm:p-7 ${className}`}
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
        className={`flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-[14px] bg-white pr-3.5 pl-4 text-left text-[15px] font-medium text-[#222222] disabled:cursor-default ${FOCUS} ${
          open ? "shadow-[inset_0_0_0_1.5px_#111111]" : "shadow-[inset_0_0_0_1px_#dddddd]"
        }`}
      >
        {current?.leading}
        <span className={`min-w-0 flex-1 truncate ${current?.muted ? "text-[#8a8a8a]" : ""}`}>{current?.label}</span>
        <Icon paths={PATHS.down} size={16} className="text-[#6a6a6a]" />
      </button>
      {open && (
        <div
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className={`absolute inset-x-0 z-10 grid max-h-[320px] gap-0.5 overflow-y-auto rounded-[20px] p-1.5 duration-100 animate-in fade-in ${POPOVER} ${
            side === "up" ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"
          } ${columns === 2 ? "grid-cols-2" : "grid-cols-1"}`}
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
                className={`flex h-10 min-w-0 cursor-pointer items-center gap-2.5 rounded-[12px] px-3 text-left text-[14px] ${
                  option.muted ? "text-[#6a6a6a]" : "text-[#222222]"
                } ${selected ? "bg-[#f0f0f0] font-semibold" : index === active ? "bg-[#f0f0f0] font-medium" : "font-medium"}`}
              >
                {option.leading}
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {check && selected && <Icon paths={["M5 12l5 5l10 -10"]} size={16} />}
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
