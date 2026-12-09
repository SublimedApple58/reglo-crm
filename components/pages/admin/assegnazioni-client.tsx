"use client"

import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { getRegionAutoscuole, returnToTerritory, setRegionOwner } from "@/lib/actions/autoscuole"
import { getStage, REGIONI_PROVINCE } from "@/lib/constants"
import { REGION_PATHS, REGION_VIEWBOX } from "@/lib/region-paths"
import { formatCity } from "@/lib/utils"
import { COUNTS_EVENT } from "@/components/layout/app-sidebar"
import {
  Dialog,
  Dot,
  FOCUS,
  formatCount,
  Icon,
  normalizeText,
  OUTLINE_BUTTON,
  PATHS,
  Pending,
  type Person,
  ROUND_OUTLINE,
  SalesAvatar,
  shortName,
  SOLID_BUTTON,
} from "@/components/sales-ui"
import { Skeleton } from "@/components/ui/skeleton"
import freeAvatar from "./da-assegnare.jpg"

// Misure, colori e disposizione del file di design (Assegnazioni.dc.html), 1:1.
// In più: la conferma prima di cambiare il sales di una regione, perché sposta tutte le sue autoscuole.

const REGIONS = Object.keys(REGIONI_PROVINCE)
const CARD = "rounded-[20px] shadow-[inset_0_0_0_1px_#e3e3e3]"
const regionsLabel = (n: number) => (n === 1 ? "1 regione" : `${n} regioni`)
const schoolsLabel = (n: number) => `${formatCount(n)} ${n === 1 ? "autoscuola" : "autoscuole"}`

/** «a Daniel», «ad Aurora». */
const toName = (name: string) => `${/^a/i.test(name) ? "ad" : "a"} ${name}`

/** Tinta della mappa: un po' più piena per i colori chiari, come nel file. */
function tint(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const light = (r * 0.299 + g * 0.587 + b * 0.114) / 255 > 0.5
  return `rgba(${r}, ${g}, ${b}, ${light ? 0.18 : 0.16})`
}

type Change = { region: string; to: string | null }
type School = Awaited<ReturnType<typeof getRegionAutoscuole>>[number]

export type AssignmentCount = { province: string; assignedTo: string | null; count: number }

export function AssegnazioniClient({
  counts,
  owners,
  cards,
  people,
  outOfTerritory,
}: {
  outOfTerritory: OutOfTerritoryRow[]
  counts: AssignmentCount[]
  /** Regione → id del sales. */
  owners: Record<string, string>
  /** Sales con una casella. */
  cards: Person[]
  /** Tutti i sales, per nomi e foto. */
  people: Person[]
}) {
  const searchParams = useSearchParams()
  const [region, setRegionState] = useState<string | null>(() => {
    const value = searchParams.get("regione")
    return value && REGIONI_PROVINCE[value] ? value : null
  })
  const [hover, setHover] = useState<string | null>(null)
  const [openSales, setOpenSales] = useState<string | null>(null)

  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])
  const stats = useMemo(() => {
    const regionOf = new Map(REGIONS.flatMap((r) => REGIONI_PROVINCE[r].map((p) => [p, r] as const)))
    const bySales = new Map<string, number>()
    const byRegion = new Map<string, Map<string, number>>(REGIONS.map((r) => [r, new Map()]))
    let total = 0
    for (const { province, assignedTo, count } of counts) {
      const key = assignedTo ?? ""
      total += count
      bySales.set(key, (bySales.get(key) ?? 0) + count)
      const row = byRegion.get(regionOf.get(province) ?? "")
      row?.set(key, (row.get(key) ?? 0) + count)
    }
    const regionTotal = new Map([...byRegion].map(([r, row]) => [r, [...row.values()].reduce((a, b) => a + b, 0)]))
    return { total, bySales, byRegion, regionTotal }
  }, [counts])

  const ownerOf = (r: string) => (owners[r] ? peopleById.get(owners[r]) : undefined)
  const regionsOf = (id: string) => REGIONS.filter((r) => owners[r] === id)
  const freeRegions = REGIONS.filter((r) => !ownerOf(r)).length

  // La regione aperta resta nell'indirizzo: tornando da una scheda si ritrova l'elenco
  function setRegion(next: string | null) {
    setRegionState(next)
    setHover(null)
    window.history.replaceState(null, "", next ? `?regione=${encodeURIComponent(next)}` : window.location.pathname)
  }

  const highlighted = hover ?? region
  const selected = openSales ? cards.find((p) => p.id === openSales) : undefined

  return (
    <div className="@container min-h-full bg-white leading-[normal] text-[#222222]">
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-3 sm:px-7">
        <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Assegnazioni</h1>
        <p className="mt-1.5 text-[15px] text-[#6a6a6a]">
          Ogni sales segue le autoscuole delle sue regioni. Clicca su un sales per cambiarle.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 @[480px]:grid-cols-2 @[900px]:grid-cols-4">
          <div className="rounded-[20px] bg-[#111111] p-5 text-white">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                style={{ backgroundImage: `url(${freeAvatar.src})` }}
                className="h-8 w-8 shrink-0 rounded-full bg-[#444444] bg-cover bg-center"
              />
              <span className="text-[15px] font-semibold">Da assegnare</span>
            </div>
            <div className="mt-4 text-[32px] font-bold tracking-[-0.5px]">{formatCount(stats.bySales.get("") ?? 0)}</div>
            <div className="mt-0.5 text-[13px] text-[rgba(255,255,255,0.6)]">{`${regionsLabel(freeRegions)} senza sales`}</div>
          </div>
          {cards.map((p) => {
            const count = stats.bySales.get(p.id) ?? 0
            const share = stats.total ? Math.round((count / stats.total) * 100) : 0
            return (
              <button
                key={p.id}
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpenSales(p.id)}
                className={`cursor-pointer bg-white p-5 text-left text-[#111111] transition-shadow duration-150 hover:shadow-[inset_0_0_0_1.5px_#111111] ${CARD} ${FOCUS}`}
              >
                <span className="flex items-center gap-2.5">
                  <SalesAvatar person={p} size={32} />
                  <span className="truncate text-[15px] font-semibold">{p.name}</span>
                </span>
                <span className="mt-4 block text-[32px] font-bold tracking-[-0.5px]">{formatCount(count)}</span>
                <span className="mt-0.5 flex items-center gap-2 text-[13px] text-[#8a8a8a]">
                  <Dot color={p.color} />
                  {`${regionsLabel(regionsOf(p.id).length)} · ${share}%`}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 @[900px]:grid-cols-[minmax(0,1fr)_380px]">
          <div className={`relative flex justify-center p-5 ${CARD}`}>
            <svg
              viewBox={REGION_VIEWBOX}
              role="img"
              aria-label="Mappa delle regioni assegnate"
              className="block h-auto w-full max-w-[460px]"
            >
              {REGIONS.map((r) => {
                const owner = ownerOf(r)
                return (
                  <path
                    key={r}
                    d={REGION_PATHS[r]}
                    fill={owner ? tint(owner.color) : "#ffffff"}
                    stroke={owner ? owner.color : "#dddddd"}
                    strokeWidth={owner ? 1.6 : 1}
                    strokeLinejoin="round"
                    onClick={() => setRegion(r)}
                    onPointerEnter={() => setHover(r)}
                    onPointerLeave={() => setHover(null)}
                    className="cursor-pointer transition-[fill,stroke] duration-150"
                  >
                    <title>{`${r}, ${owner?.name ?? "da assegnare"}`}</title>
                  </path>
                )
              })}
              {/* Bordo della regione evidenziata, sopra a tutte le altre */}
              {highlighted && (
                <path
                  d={REGION_PATHS[highlighted]}
                  fill="none"
                  stroke="#111111"
                  strokeWidth={3}
                  strokeLinejoin="round"
                  className="pointer-events-none"
                />
              )}
            </svg>
          </div>

          <div className={`flex max-h-[600px] min-h-0 flex-col overflow-hidden ${CARD}`}>
            {region ? (
              <RegionDetail
                key={region}
                region={region}
                total={stats.regionTotal.get(region) ?? 0}
                owner={ownerOf(region)}
                people={cards}
                onBack={() => setRegion(null)}
              />
            ) : (
              <div className="relative overflow-y-auto p-2">
                {REGIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRegion(r)}
                    onPointerEnter={() => setHover(r)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={(e) => e.target.matches(":focus-visible") && setHover(r)}
                    onBlur={() => setHover(null)}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-[14px] p-3 text-left transition-colors duration-[120ms] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#111111] ${
                      hover === r ? "bg-[#f2f2f2]" : "hover:bg-[#f7f7f7]"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-[#111111]">{r}</span>
                      <span className="mt-0.5 block text-[13px] text-[#8a8a8a]">
                        {schoolsLabel(stats.regionTotal.get(r) ?? 0)}
                      </span>
                    </span>
                    <OwnerTag owner={ownerOf(r)} people={cards} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-7">
        <OutOfTerritory rows={outOfTerritory} peopleById={peopleById} />
      </div>

      {selected && (
        <RegionsDialog
          key={selected.id}
          person={selected}
          people={cards}
          peopleById={peopleById}
          owners={owners}
          count={stats.bySales.get(selected.id) ?? 0}
          regionTotal={stats.regionTotal}
          byRegion={stats.byRegion}
          onClose={() => setOpenSales(null)}
        />
      )}
    </div>
  )
}

type OutOfTerritoryRow = {
  id: string
  name: string
  town: string
  address: string | null
  province: string
  region: string
  assignedTo: string | null
  regionOwner: string | null
}

/** Autoscuole passate a mano a un sales diverso da quello della regione (Assegnazioni.dc.html, «ft»). */
function OutOfTerritory({ rows, peopleById }: { rows: OutOfTerritoryRow[]; peopleById: Map<string, Person> }) {
  const [gone, setGone] = useState<string[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [, startTransition] = useTransition()
  const shown = rows.filter((r) => !gone.includes(r.id))
  const short = (id: string) => {
    const p = peopleById.get(id)
    return p ? shortName(p, [...peopleById.values()]) : "un altro sales"
  }

  function back(row: OutOfTerritoryRow) {
    setError("")
    setBusy(row.id)
    startTransition(async () => {
      try {
        await returnToTerritory(row.id)
        setGone((g) => [...g, row.id])
        window.dispatchEvent(new Event(COUNTS_EVENT))
      } catch {
        setError(`${row.name}: non è stata spostata. Riprova.`)
      }
      setBusy(null)
    })
  }

  return (
    <section aria-labelledby="ft-title" className={`px-5 pt-5 pb-3 ${CARD}`}>
      <div className="flex items-baseline gap-2.5">
        <h2 id="ft-title" className="text-[17px] font-bold text-[#111111]">
          Fuori territorio
        </h2>
        <span className="text-[14px] font-medium text-[#8a8a8a]">{formatCount(shown.length)}</span>
      </div>
      <p className="mt-1 mb-3 text-[14px] text-[#6a6a6a]">
        {shown.length
          ? "Autoscuole passate a mano a un sales diverso da quello della regione."
          : "Nessuna autoscuola passata a mano a un altro sales."}
      </p>
      {error && (
        <p role="alert" className="mb-2 text-[14px] font-medium text-[#c13515]">
          {error}
        </p>
      )}
      {shown.map((r) => {
        const who = r.assignedTo ? peopleById.get(r.assignedTo) : undefined
        return (
          <div
            key={r.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] p-3 transition-colors duration-[120ms] hover:bg-[#f7f7f7]"
          >
            <Link href={`/autoscuola/${r.id}`} className={`min-w-[200px] flex-1 rounded-[8px] ${FOCUS}`}>
              <span className="block truncate text-[15px] font-semibold text-[#111111]">{r.name}</span>
              <span className="mt-0.5 block text-[13px] text-[#8a8a8a]">
                {`${formatCity(r)}, ${r.region} · ${r.regionOwner ? `regione di ${short(r.regionOwner)}` : "regione senza sales"}`}
              </span>
            </Link>
            <span className="flex w-[200px] items-center gap-2 text-[14px] font-medium whitespace-nowrap text-[#222222]">
              <SalesAvatar person={who} size={26} />
              <span className="truncate">{who?.name ?? "Un altro utente"}</span>
            </span>
            <button
              type="button"
              onClick={() => back(r)}
              disabled={busy !== null}
              aria-busy={busy === r.id}
              className={`h-9 px-3.5 text-[13px] ${OUTLINE_BUTTON}`}
            >
              <Pending show={busy === r.id}>
                {r.regionOwner ? `Riporta a ${short(r.regionOwner)}` : "Rimetti in regione"}
              </Pending>
            </button>
          </div>
        )
      })}
    </section>
  )
}

function OwnerTag({ owner, people }: { owner: Person | undefined; people: Person[] }) {
  return (
    <span
      title={owner?.name}
      className={`flex items-center gap-2 text-[14px] font-medium whitespace-nowrap ${owner ? "text-[#222222]" : "text-[#b0b0b0]"}`}
    >
      {owner && <SalesAvatar person={owner} size={26} />}
      {owner ? shortName(owner, people) : "Nessuno"}
    </span>
  )
}

// ── Autoscuole di una regione ────────────────────────────────────────
function RegionDetail({
  region,
  total,
  owner,
  people,
  onBack,
}: {
  region: string
  total: number
  owner: Person | undefined
  people: Person[]
  onBack: () => void
}) {
  const [schools, setSchools] = useState<School[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState("")

  useEffect(() => {
    let cancelled = false
    getRegionAutoscuole(region)
      .then((rows) => !cancelled && setSchools(rows))
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [region, attempt])

  const rows = useMemo(
    () =>
      (schools ?? []).map((s) => {
        const city = formatCity(s)
        return { ...s, city, text: normalizeText(`${s.name} ${city} ${s.town}`) }
      }),
    [schools]
  )
  const q = normalizeText(query.trim())
  const found = q ? rows.filter((r) => r.text.includes(q)) : rows

  return (
    <>
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={onBack} aria-label="Torna alle regioni" className={`h-9 w-9 ${ROUND_OUTLINE}`}>
            <Icon paths={PATHS.left} size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-bold text-[#111111]">{region}</h2>
            <div className="mt-px text-[13px] text-[#8a8a8a]">{schoolsLabel(total)}</div>
          </div>
          <OwnerTag owner={owner} people={people} />
        </div>
        <label className="mt-3.5 flex h-11 items-center gap-2.5 rounded-full px-4 text-[#8a8a8a] shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_1.5px_#111111]">
          <Icon paths={["M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0", "M21 21l-6 -6"]} size={18} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Cerca in ${region}`}
            aria-label="Cerca un'autoscuola"
            className="h-full min-w-0 flex-1 bg-transparent px-0.5 py-px text-[15px] text-[#222222] outline-none [&::-webkit-search-cancel-button]:cursor-pointer [&::-webkit-search-cancel-button]:grayscale"
          />
        </label>
      </div>
      <div className="relative min-h-0 overflow-y-auto px-2 pb-2">
        {failed ? (
          <div role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-[14px] text-[#6a6a6a]">
            L’elenco non si è caricato.
            <button
              type="button"
              onClick={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}
              className={`h-9 px-3.5 text-[13px] ${OUTLINE_BUTTON}`}
            >
              Riprova
            </button>
          </div>
        ) : !schools ? (
          Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex flex-col gap-1.5 p-3">
              <Skeleton className="h-[17px] w-1/2 rounded-full" />
              <Skeleton className="h-[15px] w-1/3 rounded-full" />
            </div>
          ))
        ) : found.length === 0 ? (
          <div className="px-4 py-10 text-center text-[14px] text-[#8a8a8a]">Nessuna autoscuola trovata</div>
        ) : (
          found.map((a) => {
            const stage = getStage(a.stageId)
            return (
              <Link
                key={a.id}
                href={`/autoscuola/${a.id}`}
                prefetch={false}
                className="flex items-center gap-3 rounded-[14px] p-3 transition-colors duration-[120ms] [contain-intrinsic-size:auto_62px] [content-visibility:auto] hover:bg-[#f7f7f7] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#111111]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-[#111111]">{a.name}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-[#8a8a8a]">{a.city}</span>
                </span>
                <span className="flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap text-[#6a6a6a]">
                  <Dot color={stage.color} />
                  {stage.label}
                </span>
              </Link>
            )
          })
        )}
      </div>
    </>
  )
}

// ── Regioni di un sales ──────────────────────────────────────────────
function RegionsDialog({
  person,
  people,
  peopleById,
  owners,
  count,
  regionTotal,
  byRegion,
  onClose,
}: {
  person: Person
  people: Person[]
  peopleById: Map<string, Person>
  owners: Record<string, string>
  count: number
  regionTotal: Map<string, number>
  byRegion: Map<string, Map<string, number>>
  onClose: () => void
}) {
  const titleId = useId()
  const [adding, setAdding] = useState(false)
  const [change, setChange] = useState<Change | null>(null)
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()
  const addRef = useRef<HTMLDivElement>(null)
  const mine = REGIONS.filter((r) => owners[r] === person.id)

  useEffect(() => {
    if (!adding) return
    addRef.current?.querySelector<HTMLElement>("[role=option]")?.focus({ preventScroll: true })
    function onPointerDown(e: PointerEvent) {
      if (!addRef.current?.contains(e.target as Node)) setAdding(false)
    }
    // In cattura: Esc chiude l'elenco e non la finestra
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopImmediatePropagation()
        setAdding(false)
        addRef.current?.querySelector<HTMLElement>("button")?.focus()
        return
      }
      const options = [...(addRef.current?.querySelectorAll<HTMLElement>("[role=option]") ?? [])]
      const index = options.indexOf(document.activeElement as HTMLElement)
      const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: options.length - 1 }[e.key]
      if (next === undefined) return
      e.preventDefault()
      options[Math.min(options.length - 1, Math.max(0, next))]?.focus()
    }
    document.addEventListener("pointerdown", onPointerDown)
    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("keydown", onKeyDown, true)
    }
  }, [adding])

  function apply() {
    if (!change) return
    setError("")
    startTransition(async () => {
      try {
        await setRegionOwner(change.region, change.to)
        setChange(null)
        window.dispatchEvent(new Event(COUNTS_EVENT))
      } catch {
        setError("La regione non è stata cambiata. Riprova.")
      }
    })
  }

  if (change) {
    return (
      <Dialog
        role="alertdialog"
        labelledBy={titleId}
        onClose={() => setChange(null)}
        locked={isPending}
        className="w-[480px]"
      >
        <Confirmation
          titleId={titleId}
          change={change}
          person={person}
          peopleById={peopleById}
          current={owners[change.region]}
          row={byRegion.get(change.region) ?? new Map()}
          error={error}
          pending={isPending}
          onCancel={() => setChange(null)}
          onConfirm={apply}
        />
      </Dialog>
    )
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} overflow="page" className="w-[540px] !p-6">
      <div className="flex items-center gap-3">
        <SalesAvatar person={person} size={48} />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-[20px] font-bold text-[#111111]">
            <span className="sr-only">Regioni di </span>
            {person.name}
          </h2>
          <div className="mt-0.5 text-[14px] text-[#6a6a6a]">
            {`${regionsLabel(mine.length)} · ${schoolsLabel(count)}`}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi"
          className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white text-[#222222] transition-colors duration-[120ms] hover:bg-[#f0f0f0] ${FOCUS}`}
        >
          <Icon paths={PATHS.x} size={20} />
        </button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {mine.map((r) => (
          <span
            key={r}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#f2f2f2] pr-1.5 pl-3.5 text-[14px] font-semibold text-[#111111]"
          >
            {r}
            <span className="font-medium text-[#8a8a8a]">{formatCount(regionTotal.get(r) ?? 0)}</span>
            <button
              type="button"
              onClick={() => setChange({ region: r, to: null })}
              aria-label={`Togli ${r}`}
              className={`relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#6a6a6a] transition-colors duration-[120ms] after:absolute after:-inset-1.5 hover:bg-[#e2e2e2] hover:text-[#111111] ${FOCUS}`}
            >
              <Icon paths={PATHS.x} size={16} />
            </button>
          </span>
        ))}
        {mine.length === 0 && <span className="py-2.5 text-[14px] text-[#8a8a8a]">Nessuna regione assegnata</span>}
      </div>

      <div ref={addRef} className="relative mt-5">
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={adding}
          className={`inline-flex h-11 pr-[18px] pl-3.5 text-[14px] ${SOLID_BUTTON}`}
        >
          <Icon paths={PATHS.plus} size={18} />
          Aggiungi regione
        </button>
        {adding && (
          <div
            role="listbox"
            aria-label="Regioni"
            className="absolute bottom-[52px] left-0 z-[2] max-h-[332px] w-[352px] max-w-full overflow-y-auto rounded-[16px] bg-white p-1.5 shadow-[0_0_0_1px_#e3e3e3,0_12px_32px_rgba(0,0,0,0.12)] duration-100 animate-in fade-in"
          >
            {REGIONS.filter((r) => owners[r] !== person.id).map((r) => {
              const owner = owners[r] ? peopleById.get(owners[r]) : undefined
              return (
                <button
                  key={r}
                  type="button"
                  role="option"
                  aria-selected={false}
                  tabIndex={-1}
                  onClick={() => {
                    setAdding(false)
                    setChange({ region: r, to: person.id })
                  }}
                  className="flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-[12px] bg-white px-3 text-left text-[14px] text-[#222222] transition-colors duration-[120ms] outline-none hover:bg-[#f0f0f0] focus-visible:bg-[#f0f0f0]"
                >
                  <span className="flex-1 font-medium">{r}</span>
                  <span className="flex items-center gap-1.5 text-[13px] text-[#8a8a8a]">
                    {owner && <SalesAvatar person={owner} size={20} />}
                    {owner ? shortName(owner, people) : "Libera"}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </Dialog>
  )
}

function Confirmation({
  titleId,
  change,
  person,
  peopleById,
  current,
  row,
  error,
  pending,
  onCancel,
  onConfirm,
}: {
  titleId: string
  change: Change
  person: Person
  peopleById: Map<string, Person>
  /** Sales che segue oggi la regione. */
  current: string | undefined
  /** Autoscuole della regione per sales («» = da assegnare). */
  row: Map<string, number>
  error: string
  pending: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  // Stesse regole di setRegionOwner
  const moving = [...row]
    .filter(([id, n]) => n > 0 && (change.to ? id !== change.to && (id === "" || id === current) : id === current))
    .sort((a, b) => b[1] - a[1])
  const total = moving.reduce((sum, [, n]) => sum + n, 0)

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.2px] text-[#111111]">
          {change.to ? `${change.region} ${toName(person.name)}?` : `Liberare ${change.region}?`}
        </h2>
        <p className="mt-2 text-[15px] leading-[1.5] text-[#6a6a6a]">
          {total === 0
            ? "Nessuna autoscuola cambia assegnazione."
            : change.to
              ? `${schoolsLabel(total)} ${total === 1 ? "passa" : "passano"} ${toName(person.name)}, comprese quelle già clienti. Quelle fuori territorio restano a chi le segue. Le nuove della regione andranno sempre ${toName(person.name.split(" ")[0])}.`
              : `${schoolsLabel(total)} di ${person.name} ${total === 1 ? "torna" : "tornano"} da assegnare, comprese quelle già clienti. Quelle seguite da altri non cambiano.`}
        </p>
      </div>
      {change.to && moving.length > 0 && (
        <ul className="flex flex-col">
          {moving.map(([id, n]) => {
            const from = peopleById.get(id)
            return (
              <li
                key={id}
                className="flex min-h-11 items-center gap-2.5 border-b border-[#f0f0f0] text-[15px] text-[#222222] last:border-b-0"
              >
                <SalesAvatar person={from} size={26} />
                <span className="min-w-0 flex-1 truncate">{from ? `Da ${from.name}` : id ? "Da un altro utente" : "Da assegnare"}</span>
                <span className="font-semibold">{formatCount(n)}</span>
              </li>
            )
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-[14px] font-medium text-[#c13515]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={pending} className={`h-12 px-[22px] text-[15px] ${OUTLINE_BUTTON}`}>
          Annulla
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={pending}
          aria-busy={pending}
          className={`h-12 px-[22px] text-[15px] ${SOLID_BUTTON}`}
        >
          <Pending show={pending}>{change.to ? "Assegna" : "Libera"}</Pending>
        </button>
      </div>
    </div>
  )
}
