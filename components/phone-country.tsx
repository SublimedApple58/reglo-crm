"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import * as Flags from "country-flag-icons/react/3x2"
import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js/min"
import { FOCUS, Icon, PATHS } from "@/components/sales-ui"

// Prefisso del telefono nel modulo di prenotazione (Gabriele, 10/12/2026): tutte le bandiere, nomi in
// italiano, si scrive per cercare (nome, sigla o prefisso). Caricato solo quando serve (next/dynamic).
// Menu con lo stesso raggio e lo stesso bordo dei campi del modulo.

export type Country = { code: string; dial: string }

const names = new Intl.DisplayNames(["it"], { type: "region" })
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

const COUNTRIES = getCountries()
  .map((code) => ({ code, dial: getCountryCallingCode(code as CountryCode) as string, name: names.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name, "it"))
// Le più vicine in cima
const TOP = ["IT", "SM", "VA", "CH"]
const ORDERED = [...TOP.map((c) => COUNTRIES.find((x) => x.code === c)!), ...COUNTRIES.filter((c) => !TOP.includes(c.code))]

export function Flag({ code, className = "" }: { code: string; className?: string }) {
  const F = (Flags as Record<string, React.ComponentType<{ title?: string; className?: string }>>)[code]
  return F ? <F className={`h-[14px] w-[21px] rounded-[2px] ${className}`} /> : <span className="h-[14px] w-[21px]" />
}

export default function PhoneCountry({ value, onChange }: { value: Country; onChange: (c: Country) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const shown = useMemo(() => {
    const q = plain(query.trim()).replace(/^\+/, "")
    if (!q) return ORDERED
    return ORDERED.filter((c) => plain(c.name).includes(q) || c.code.toLowerCase() === q || c.dial.startsWith(q))
  }, [query])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [open])

  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active])

  function choose(c: Country) {
    onChange({ code: c.code, dial: c.dial })
    setOpen(false)
    setQuery("")
  }

  return (
    <div ref={ref} className="static">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Prefisso: ${names.of(value.code) ?? value.code} +${value.dial}`}
        onClick={() => {
          setOpen((v) => !v)
          setActive(0)
        }}
        className={`flex h-full w-[64px] shrink-0 cursor-pointer items-center justify-center gap-1.5 border-r border-[#e1e1e1] transition-colors duration-150 hover:bg-[#f7f7f7] ${FOCUS}`}
      >
        <Flag code={value.code} />
        <Icon paths={PATHS.down} size={14} className="text-[#8a8a8a]" />
      </button>
      {open && (
        <div className="animate-in fade-in absolute top-[calc(100%+4px)] left-0 z-30 w-full overflow-hidden rounded-[10px] bg-white shadow-[0_0_0_1px_#e1e1e1,0_12px_32px_-12px_rgba(0,0,0,0.18)] duration-150">
          <div className="border-b border-[#efefef] p-1.5">
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault()
                  setActive((i) => Math.min(i + 1, shown.length - 1))
                } else if (e.key === "ArrowUp") {
                  e.preventDefault()
                  setActive((i) => Math.max(i - 1, 0))
                } else if (e.key === "Enter") {
                  e.preventDefault()
                  if (shown[active]) choose(shown[active])
                } else if (e.key === "Escape") setOpen(false)
              }}
              placeholder="Cerca paese o prefisso"
              aria-label="Cerca paese o prefisso"
              className="h-8 w-full rounded-[6px] bg-[#f5f5f5] px-2.5 text-[15px] text-[#111111] outline-none placeholder:text-[#8a8a8a]"
            />
          </div>
          <ul ref={listRef} role="listbox" className="max-h-[232px] overflow-y-auto p-1">
            {shown.length === 0 && <li className="px-3 py-2 text-[14px] text-[#6a6a6a]">Nessun paese trovato</li>}
            {shown.map((c, i) => (
              <li
                key={c.code}
                data-i={i}
                role="option"
                aria-selected={c.code === value.code}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(c)
                }}
                className={`flex h-9 cursor-pointer items-center gap-2.5 rounded-[6px] px-2.5 text-[15px] text-[#111111] ${i === active ? "bg-[#f3f3f3]" : ""}`}
              >
                <Flag code={c.code} />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                <span className="text-[#8a8a8a] tabular-nums">+{c.dial}</span>
                {c.code === value.code && <Icon paths={PATHS.check} size={15} stroke={2.2} />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
