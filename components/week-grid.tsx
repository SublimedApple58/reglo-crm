import { addDays, DAY_NAMES, FIRST_HOUR, SLOTS } from "@/lib/availability"
import { FOCUS, Icon, PATHS, ROUND_OUTLINE } from "@/components/sales-ui"

// Pezzi comuni a Disponibilità e Disponibilità team, alle misure dei file di design.

/** Altezza di una fascia da 30 minuti. */
export const ROW = 24
/** Larghezza della colonna delle ore. */
export const HOURS_WIDTH = 64

/** Ore in più rispetto al contratto: stesso colore della persona, ma chiaro e con il bordo. */
export const extraStyle = (color: string): React.CSSProperties => ({
  backgroundColor: `color-mix(in srgb, ${color} 14%, #ffffff)`,
})

/**
 * Le due disponibilità come schede della pagina: scritte con la riga sotto, appena sotto il titolo. Così non si
 * confondono con i comandi della griglia, che sono capsule (Gabriele, 31/12/2026).
 */
export function PageTabs<T extends string>({
  label,
  value,
  options,
  disabled = false,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  disabled?: boolean
  onChange: (value: T) => void
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={(e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
        const target = options.findIndex((o) => o.value === value) + (step ?? 0)
        if (!step || disabled || !options[target]) return
        e.preventDefault()
        onChange(options[target].value)
        e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[target]?.focus()
      }}
      className="flex gap-7 border-b border-[#e3e3e3] max-sm:gap-5"
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`relative h-12 cursor-pointer rounded-[6px] text-[16px] font-semibold whitespace-nowrap transition-colors duration-200 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-[#111111] after:transition-transform after:duration-200 after:ease-out disabled:cursor-default max-sm:text-[14px] ${
              on ? "text-[#111111] after:scale-x-100" : "text-[#6a6a6a] after:scale-x-0 hover:text-[#111111]"
            } ${FOCUS}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function WeekArrows({ onMove }: { onMove: (weeks: number) => void }) {
  return (
    <>
      <button
        type="button"
        onClick={() => onMove(-1)}
        aria-label="Settimana precedente"
        className={`relative h-10 w-10 after:absolute after:-inset-0.5 ${ROUND_OUTLINE}`}
      >
        <Icon paths={PATHS.left} size={18} />
      </button>
      <button
        type="button"
        onClick={() => onMove(1)}
        aria-label="Settimana successiva"
        className={`relative h-10 w-10 after:absolute after:-inset-0.5 ${ROUND_OUTLINE}`}
      >
        <Icon paths={PATHS.right} size={18} />
      </button>
    </>
  )
}

export function WeekGridFrame({
  week,
  notes,
  className = "",
  children,
}: {
  week: string
  /** Testo sotto ogni giorno. */
  notes: string[]
  className?: string
  /** Le cinque colonne dei giorni. */
  children: React.ReactNode
}) {
  return (
    <div className={`overflow-hidden rounded-[20px] border border-[#e3e3e3] ${className}`}>
      <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] border-b border-[#e3e3e3] bg-[#fafafa] max-sm:grid-cols-[48px_repeat(5,minmax(0,1fr))]">
        <span />
        {DAY_NAMES.map((name, day) => (
          <div key={name} className="border-l border-[#ececec] px-2 py-3 text-center max-sm:px-0.5">
            <div className="text-[12px] font-semibold tracking-[0.4px] text-[#6a6a6a]">{name}</div>
            <div className="mt-0.5 text-[16px] font-semibold text-[#111111]">
              {Number(addDays(week, day).slice(8, 10))}
            </div>
            <div className="mt-0.5 text-[12px] text-[#8a8a8a]">{notes[day]}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-[64px_repeat(5,minmax(0,1fr))] max-sm:grid-cols-[48px_repeat(5,minmax(0,1fr))]">
        <div>
          {Array.from({ length: SLOTS / 2 }, (_, i) => (
            <div key={i} className="h-12 pt-1 pr-2.5 text-right text-[12px] text-[#8a8a8a] max-sm:pr-1.5">
              {`${FIRST_HOUR + i}:00`}
            </div>
          ))}
        </div>
        {children}
      </div>
    </div>
  )
}
