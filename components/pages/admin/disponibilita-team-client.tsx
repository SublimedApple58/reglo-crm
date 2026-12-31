"use client"

import { useEffect, useState } from "react"
import { addDays, type Availability, contractSlots, DAY_NAMES, extraSlots, type Kind, rangesOf, SLOTS, slotsFor, slotTime, weekLabel } from "@/lib/availability"
import { ArrowText, Dot, FOCUS, type Person, SalesAvatar, shortName } from "@/components/sales-ui"
import { extraStyle, PageTabs, ROW, WeekArrows, WeekGridFrame } from "@/components/week-grid"

// Misure, colori e disposizione del file di design (DisponibilitaTeam.dc.html), 1:1. Sola lettura.
// Con più di due persone nome e orario compaiono in un riquadro disegnato, anche col tocco e da tastiera.

const CHIP = `inline-flex h-10 cursor-pointer items-center gap-2 rounded-full text-[14px] font-semibold transition-colors duration-150 ${FOCUS}`
const chipColors = (on: boolean) =>
  on ? "bg-[#111111] text-white" : "bg-white text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] hover:bg-[#f0f0f0]"

const KIND_TABS: { value: Kind; label: string }[] = [
  { value: "work", label: "Quando lavorano" },
  { value: "booking", label: "Quando prenotano i clienti" },
]

type Hint = { key: string; text: string; x: number; y: number }

export function DisponibilitaTeamClient({
  team,
  current,
}: {
  team: { person: Person; availability: Record<Kind, Availability>; contract: { from: string; slots: number[] } | null }[]
  current: string
}) {
  const [week, setWeek] = useState(current)
  const [kind, setKind] = useState<Kind>("work")
  const [selected, setSelected] = useState<string[]>([])
  const [hint, setHint] = useState<Hint | null>(null)

  const people = team.map((t) => t.person)
  const shown = team.filter((t) => selected.length === 0 || selected.includes(t.person.id))
  const lanes = Math.max(shown.length, 1)
  const compact = lanes > 2
  // In «Quando lavorano» le ore da contratto ci sono sempre; il resto è straordinario
  const weekly = shown.map((t) => {
    const fixed = kind === "work" ? contractSlots(t.contract, week) : []
    const extra = extraSlots(slotsFor(t.availability[kind], week), fixed)
    return { person: t.person, fixed, extra, slots: [...fixed, ...extra] }
  })

  useEffect(() => {
    if (!hint) return
    const hide = () => setHint(null)
    const onKeyDown = (e: KeyboardEvent) => e.key === "Escape" && hide()
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest("[data-block]")) hide()
    }
    window.addEventListener("scroll", hide, true)
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("pointerdown", onPointerDown)
    return () => {
      window.removeEventListener("scroll", hide, true)
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("pointerdown", onPointerDown)
    }
  }, [hint])

  function showHint(el: HTMLElement, key: string, text: string) {
    const rect = el.getBoundingClientRect()
    const x = Math.min(Math.max(rect.left + rect.width / 2, 130), window.innerWidth - 130)
    setHint({ key, text, x, y: Math.max(rect.top, 48) })
  }

  function move(weeks: number) {
    setHint(null)
    setWeek((w) => addDays(w, weeks * 7))
  }

  return (
    <div className="min-h-full bg-white leading-[normal] text-[#222222]">
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-12 sm:px-7">
        <h1 className="text-[28px] leading-11 font-bold tracking-[-0.3px] text-[#111111]">Disponibilità del team</h1>
        <div className="mt-4">
          <PageTabs
            label="Quale disponibilità"
            value={kind}
            options={KIND_TABS}
            onChange={(k) => {
              setHint(null)
              setKind(k)
            }}
          />
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <WeekArrows onMove={move} />
          <h2 aria-live="polite" className="ml-2 text-[18px] font-semibold text-[#111111]">
            {weekLabel(week)}
          </h2>
          <div className="flex-1" />
          <div role="group" aria-label="Sales da vedere" className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={selected.length === 0}
              onClick={() => setSelected([])}
              className={`${CHIP} px-3.5 ${chipColors(selected.length === 0)}`}
            >
              Tutti
            </button>
            {people.map((p) => {
              const on = selected.includes(p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={p.name}
                  onClick={() => setSelected(on ? selected.filter((id) => id !== p.id) : [...selected, p.id])}
                  className={`${CHIP} pr-3.5 pl-[5px] ${chipColors(on)}`}
                >
                  <SalesAvatar person={p} size={30} />
                  {shortName(p, people)}
                  <span className={`flex rounded-full ${on ? "shadow-[0_0_0_1.5px_#ffffff]" : ""}`}>
                    <Dot color={p.color} />
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <WeekGridFrame
          week={week}
          className="mt-6"
          notes={DAY_NAMES.map((_, day) => {
            const n = weekly.filter((w) => rangesOf(w.slots, day).length > 0).length
            return n === 0 ? "Nessuno" : `${n} sales`
          })}
        >
          {DAY_NAMES.map((name, day) => (
            <div
              key={name}
              style={{
                height: SLOTS * ROW,
                backgroundImage:
                  "repeating-linear-gradient(to bottom, #ececec 0, #ececec 1px, transparent 1px, transparent 48px)",
              }}
              className="relative min-w-0 border-l border-[#ececec]"
            >
              {weekly.flatMap(({ person, fixed, extra }, lane) =>
                [
                  ...rangesOf(fixed, day).map((range) => ({ range, over: false })),
                  ...rangesOf(extra, day).map((range) => ({ range, over: fixed.length > 0 })),
                ].map(({ range: [from, to], over }) => {
                  const height = (to - from) * ROW
                  const time = `${slotTime(from)} → ${slotTime(to)}`
                  const key = `${person.id}-${day}-${from}`
                  const text = `${person.name}, ${time}${over ? ", straordinario" : ""}`
                  return (
                    <div
                      key={key}
                      data-block
                      role="img"
                      aria-label={`${name}: ${text}`}
                      tabIndex={compact ? 0 : undefined}
                      onPointerEnter={(e) => compact && e.pointerType === "mouse" && showHint(e.currentTarget, key, text)}
                      onPointerLeave={(e) => e.pointerType === "mouse" && setHint(null)}
                      onClick={(e) => compact && showHint(e.currentTarget, key, text)}
                      onFocus={(e) => {
                        if (compact && e.currentTarget.matches(":focus-visible")) showHint(e.currentTarget, key, text)
                      }}
                      onBlur={() => setHint((h) => (h?.key === key ? null : h))}
                      style={{
                        top: from * ROW + 2,
                        height: height - 4,
                        left: `calc(4px + (100% - 8px) * ${lane / lanes})`,
                        width: `calc((100% - 8px) / ${lanes} - 3px)`,
                        ...(over
                          ? { ...extraStyle(person.color), boxShadow: `inset 0 0 0 1.5px ${person.color}` }
                          : { backgroundColor: person.color }),
                      }}
                      className={`absolute flex flex-col gap-0.5 overflow-hidden rounded-[10px] ${over ? "text-[#111111]" : "text-white"} ${
                        compact ? "max-sm:rounded-[4px]" : "px-2 py-1.5 max-sm:px-1"
                      } ${FOCUS}`}
                    >
                      {!compact && (
                        <>
                          <span className="truncate text-[12px] font-semibold">{over ? "Straordinario" : shortName(person, people)}</span>
                          {height >= 44 && <span className="truncate text-[11px] font-medium opacity-85"><ArrowText text={time} /></span>}
                        </>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          ))}
        </WeekGridFrame>
      </div>

      {hint && (
        <div
          role="tooltip"
          style={{ left: hint.x, top: hint.y - 8 }}
          className="pointer-events-none fixed z-50 w-max max-w-[244px] -translate-x-1/2 -translate-y-full rounded-[10px] bg-[#111111] px-3 py-2 text-center text-[13px] leading-[1.35] font-medium text-white duration-100 animate-in fade-in"
        >
          <ArrowText text={hint.text} />
        </div>
      )}
    </div>
  )
}
