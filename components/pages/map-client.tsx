"use client"

import { useState, useCallback, useMemo, useEffect, useId, useRef } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { MapPin } from "lucide-react"
import Supercluster from "supercluster"
import {
  APIProvider,
  Map,
  AdvancedMarker,
  Polygon,
  useMap,
} from "@vis.gl/react-google-maps"
import { STAGES, REGIONI_PROVINCE } from "@/lib/constants"
import { formatProvince } from "@/lib/utils"
import { StageChip } from "@/components/ui/stage-chip"
import regionBoundaries from "@/lib/region-boundaries.json"

type MapAutoscuola = {
  id: string
  name: string
  province: string
  town: string
  stageId: string
  lat: number | null
  lng: number | null
  stageColor: string
  stageLabel: string
  pipelineValue: number | null
  students: number | null
  salesName: string | null
  salesId: string | null
  salesColor: string | null
}

const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? ""
// AdvancedMarker richiede un Map ID registrato su Google Cloud; DEMO_MAP_ID è il
// fallback ufficiale Google che abilita gli Advanced Markers senza registrazione.
const GOOGLE_MAPS_MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? "DEMO_MAP_ID"

// ── Contorno della mappa (barra, pannelli, pulsanti) ────────────────
// Superfici flottanti del design: bianco, bordo interno #dddddd, nessuna ombra.
const RING = "shadow-[inset_0_0_0_1px_#dddddd]"
const BAR_BUTTON =
  "relative flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white px-[18px] text-[14px] font-semibold text-ink-900 transition-[background-color,box-shadow] duration-150 hover:bg-surface-2 active:bg-[#ebebeb] aria-expanded:shadow-[inset_0_0_0_1.5px_#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] max-sm:w-11 max-sm:justify-center max-sm:px-0"
const ROUND_BUTTON = `flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white text-ink-900 transition-[background-color,box-shadow] duration-150 hover:bg-surface-2 active:bg-[#ebebeb] aria-expanded:shadow-[inset_0_0_0_1.5px_#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] ${RING}`
const POPOVER = `rounded-[28px] bg-white ${RING} animate-in fade-in zoom-in-95 duration-150`
const POPOVER_TITLE = "text-[12px] font-semibold tracking-[0.4px] text-ink-500 uppercase"
const MENU_TRIGGER =
  "flex h-11 w-full cursor-pointer items-center gap-2 rounded-full bg-white pr-3.5 pl-4 text-left text-[14px] font-medium text-ink-900 transition-[background-color,box-shadow] duration-150 hover:bg-surface-2 active:bg-[#ebebeb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"

function Icon({ children, size = 18, strokeWidth = 1.9 }: { children: React.ReactNode; size?: number; strokeWidth?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  )
}

function displayName(name: string) {
  return name.replace("Autoscuola ", "")
}

// Tiene la scheda del marker dentro la mappa senza spostarla: vicino al bordo alto
// si apre sotto il pallino, vicino ai lati scorre quanto basta.
function keepCardInside(card: HTMLDivElement | null, mapDiv: HTMLElement | undefined) {
  const anchor = card?.parentElement?.getBoundingClientRect()
  if (!card || !anchor || !mapDiv) return
  const area = mapDiv.getBoundingClientRect()
  const gap = 12
  const below = anchor.top - gap - card.offsetHeight < area.top + gap
  card.style.top = below ? `calc(100% + ${gap}px)` : "auto"
  card.style.bottom = below ? "auto" : `calc(100% + ${gap}px)`
  const left = anchor.left + anchor.width / 2 - card.offsetWidth / 2
  const overLeft = Math.max(0, area.left + gap - left)
  const overRight = Math.max(0, left + card.offsetWidth - (area.right - gap))
  card.style.marginLeft = `${overLeft - overRight}px`
}

// ── Individual marker with hover card ──────────────────────────
function AutoscuolaMarker({
  a,
  isHovered,
  onHover,
  onLeave,
  isAdmin,
}: {
  a: MapAutoscuola
  isHovered: boolean
  onHover: (id: string) => void
  onLeave: () => void
  isAdmin: boolean
}) {
  const map = useMap()
  const router = useRouter()
  return (
    <>
      <AdvancedMarker
        position={{ lat: a.lat!, lng: a.lng! }}
        onClick={() => router.push(`/autoscuola/${a.id}`)}
        onMouseEnter={() => onHover(a.id)}
        onMouseLeave={onLeave}
        zIndex={isHovered ? 20 : 1}
        style={{ cursor: "pointer" }}
      >
        <div
          style={{
            width: 16,
            height: 16,
            borderRadius: "50%",
            backgroundColor: a.stageColor,
            border: "2.5px solid white",
            boxShadow: isHovered
              ? `0 0 0 3px ${a.stageColor}50, 0 0 10px ${a.stageColor}60`
              : `0 0 0 1px ${a.stageColor}40, 0 1px 4px rgba(0,0,0,0.25)`,
            transform: isHovered ? "scale(1.4)" : "scale(1)",
            transition: "transform 150ms ease, box-shadow 150ms ease",
          }}
        />
        {isHovered && (
          <div
            ref={(el) => keepCardInside(el, map?.getDiv())}
            className={`pointer-events-none absolute bottom-[calc(100%+12px)] left-1/2 flex w-max max-w-[280px] -translate-x-1/2 gap-3 rounded-[20px] bg-white px-4 py-3.5 text-left font-sans animate-in fade-in zoom-in-95 duration-150 ${RING}`}
          >
            <span aria-hidden="true" className="mt-[7px] h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: a.stageColor }} />
            <span className="flex min-w-0 flex-col gap-[3px]">
              <span className="text-[15px] font-semibold text-[#111111]">{a.name.replace("Autoscuola ", "")}</span>
              <span className="text-[13px] leading-[1.4] text-ink-500">
                {a.stageLabel} · {a.town}, {formatProvince(a.province)}
              </span>
              {isAdmin && a.salesName && (
                <span className="text-[13px] leading-[1.4] text-ink-500">Assegnata a {a.salesName}</span>
              )}
            </span>
          </div>
        )}
      </AdvancedMarker>

    </>
  )
}

// ── Cluster marker ──────────────────────────────────────────────────
function ClusterMarker({
  lat,
  lng,
  count,
  color,
}: {
  lat: number
  lng: number
  count: number
  color: string
}) {
  const map = useMap()
  const size = Math.min(48, 24 + Math.sqrt(count) * 4)
  return (
    <AdvancedMarker
      position={{ lat, lng }}
      zIndex={5}
      onClick={() => {
        map?.panTo({ lat, lng })
        map?.setZoom((map.getZoom() ?? 8) + 2)
      }}
      style={{ cursor: "pointer" }}
    >
      <div
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          backgroundColor: color,
          border: "3px solid white",
          boxShadow: `0 2px 8px ${color}60`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: count > 99 ? "10px" : "11px",
          fontWeight: 700,
          color: "white",
        }}
      >
        {count}
      </div>
    </AdvancedMarker>
  )
}

// ── Clustered markers container ─────────────────────────────────────
function ClusteredMarkers({
  items,
  hoveredId,
  onHover,
  onLeave,
  isAdmin,
}: {
  items: MapAutoscuola[]
  hoveredId: string | null
  onHover: (id: string) => void
  onLeave: () => void
  isAdmin: boolean
}) {
  const map = useMap()
  const [zoom, setZoom] = useState(6)
  const [bounds, setBounds] = useState<[number, number, number, number]>([-180, -85, 180, 85])

  // Track zoom and bounds changes
  useEffect(() => {
    if (!map) return
    const listener = map.addListener("idle", () => {
      const z = map.getZoom()
      if (z != null) setZoom(Math.round(z))
      const b = map.getBounds()
      if (b) {
        setBounds([
          b.getSouthWest()!.lng(),
          b.getSouthWest()!.lat(),
          b.getNorthEast()!.lng(),
          b.getNorthEast()!.lat(),
        ])
      }
    })
    return () => listener.remove()
  }, [map])

  // Build supercluster index
  const index = useMemo(() => {
    const sc = new Supercluster<{ id: string; stageColor: string }>({
      radius: 20,
      maxZoom: 10,
    })
    const points: Supercluster.PointFeature<{ id: string; stageColor: string }>[] = items
      .filter((a) => a.lat && a.lng)
      .map((a) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [a.lng!, a.lat!] },
        properties: { id: a.id, stageColor: a.stageColor },
      }))
    sc.load(points)
    return sc
  }, [items])

  // Get clusters for current viewport
  const clusters = useMemo(() => {
    return index.getClusters(bounds, zoom)
  }, [index, bounds, zoom])

  // Build a lookup for quick access
  const itemById = useMemo(() => {
    const lookup: Record<string, MapAutoscuola> = {}
    for (const a of items) lookup[a.id] = a
    return lookup
  }, [items])

  return (
    <>
      {clusters.map((cluster) => {
        const [lng, lat] = cluster.geometry.coordinates
        const props = cluster.properties as Record<string, unknown>

        if (props.cluster) {
          // Determine dominant color in cluster
          const leaves = index.getLeaves(props.cluster_id as number, Infinity)
          const colorCounts: Record<string, number> = {}
          for (const leaf of leaves) {
            const c = leaf.properties.stageColor
            colorCounts[c] = (colorCounts[c] ?? 0) + 1
          }
          const dominantColor = Object.entries(colorCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "#1a1a2e"

          return (
            <ClusterMarker
              key={`cluster-${props.cluster_id}`}
              lat={lat}
              lng={lng}
              count={props.point_count as number}
              color={dominantColor}
            />
          )
        }

        // Individual marker
        const a = itemById[props.id as string]
        if (!a) return null
        return (
          <AutoscuolaMarker
            key={a.id}
            a={a}
            isHovered={hoveredId === a.id}
            onHover={onHover}
            onLeave={onLeave}
            isAdmin={isAdmin}
          />
        )
      })}
    </>
  )
}

// ── CSS fallback map (no API key) ────────────────────────────────────
function CssFallbackMap({
  filtered,
  hoveredId,
  setHoveredId,
}: {
  filtered: MapAutoscuola[]
  hoveredId: string | null
  setHoveredId: (id: string | null) => void
}) {
  return (
    <div className="absolute inset-0 bg-surface-2">
      <div className="relative h-full w-full overflow-hidden">
        {/* Background grid */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(circle, #dddddd 1px, transparent 1px)",
            backgroundSize: "30px 30px",
            opacity: 0.3,
          }}
        />

        {/* Pins */}
        {filtered.map((a) => {
          if (!a.lat || !a.lng) return null
          const x = ((a.lng - 11.5) / 2.5) * 100
          const y = ((43.0 - a.lat) / 2.0) * 100
          const isHovered = hoveredId === a.id

          return (
            <Link
              key={a.id}
              href={`/autoscuola/${a.id}`}
              className="absolute transition-transform"
              style={{
                left: `${Math.min(95, Math.max(5, x))}%`,
                top: `${Math.min(90, Math.max(10, y))}%`,
                transform: isHovered ? "scale(1.35)" : "scale(1)",
                zIndex: isHovered ? 20 : 1,
              }}
              onMouseEnter={() => setHoveredId(a.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <div
                className="h-3 w-3 rounded-full border-2 border-white"
                style={{
                  backgroundColor: a.stageColor,
                  boxShadow: isHovered
                    ? `0 0 8px ${a.stageColor}80`
                    : "0 1px 3px rgba(0,0,0,0.2)",
                }}
              />
              {isHovered && (
                <div className="absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 rounded-[14px] border border-border-1 bg-white p-3 shadow-lg whitespace-nowrap">
                  <p className="text-[12.5px] font-semibold text-ink-900">
                    {a.name.replace("Autoscuola ", "")}
                  </p>
                  <p className="text-[11px] text-ink-400">
                    {a.town}, {formatProvince(a.province)}
                  </p>
                  <StageChip stageId={a.stageId} size="sm" />
                </div>
              )}
            </Link>
          )
        })}


        {/* Note about Google Maps */}
        <div className="absolute top-4 left-4 rounded-[10px] border border-border-1 bg-white/90 px-3 py-2 text-[11px] text-ink-500 backdrop-blur-sm">
          <MapPin className="mb-1 inline h-3 w-3 text-brand" /> Aggiungi
          GOOGLE_MAPS_API_KEY per la mappa interattiva
        </div>
      </div>
    </div>
  )
}

// Reverse lookup: province code → region name
const PROVINCE_TO_REGIONE: Record<string, string> = {}
for (const [regione, provs] of Object.entries(REGIONI_PROVINCE)) {
  for (const p of provs) PROVINCE_TO_REGIONE[p] = regione
}

type MapBounds = { minLat: number; maxLat: number; minLng: number; maxLng: number }
type GoogleMap = NonNullable<ReturnType<typeof useMap>>

// Porta l'istanza della mappa ai controlli flottanti e fa l'inquadratura iniziale.
function MapBridge({ bounds, onMap }: { bounds: MapBounds | null; onMap: (map: GoogleMap | null) => void }) {
  const map = useMap()

  useEffect(() => {
    onMap(map)
    return () => onMap(null)
  }, [map, onMap])

  // Fit bounds — retry until map is truly ready
  const fitted = useRef(false)
  useEffect(() => {
    if (!map || !bounds || fitted.current) return
    const interval = setInterval(() => {
      if (!map.getDiv()?.clientHeight) return
      // Use panTo + setZoom instead of fitBounds to avoid google.maps type issue
      const centerLat = (bounds.minLat + bounds.maxLat) / 2
      const centerLng = (bounds.minLng + bounds.maxLng) / 2
      const span = Math.max(bounds.maxLat - bounds.minLat, bounds.maxLng - bounds.minLng)
      let zoom = 12
      if (span > 4) zoom = 7
      else if (span > 2) zoom = 8
      else if (span > 1) zoom = 9
      else if (span > 0.5) zoom = 10
      else if (span > 0.2) zoom = 11
      map.panTo({ lat: centerLat, lng: centerLng })
      map.setZoom(zoom)
      fitted.current = true
      clearInterval(interval)
    }, 100)
    return () => clearInterval(interval)
  }, [map, bounds])

  return null
}

type SalesTerritoryEntry = { userId: string; region: string; salesName: string; salesColor: string }

type Panel = "results" | "filters" | "legend" | null

type FilterOption = { value: string; label: string; color?: string }

function normalize(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
}

// Menu a tendina dei filtri. La prima riga («Tutti…») azzera la scelta;
// con `multiple` il menu resta aperto mentre si spuntano le voci.
function FilterMenu({
  label,
  allLabel,
  countLabel,
  options,
  selected,
  onChange,
  multiple = false,
  searchable = false,
  align = "left",
  className = "",
}: {
  label: string
  allLabel: string
  /** Nome plurale per il riepilogo, es. «3 stati» */
  countLabel?: string
  options: FilterOption[]
  selected: string[]
  onChange: (values: string[]) => void
  multiple?: boolean
  searchable?: boolean
  align?: "left" | "right"
  className?: string
}) {
  const id = useId()
  const [status, setStatus] = useState<"closed" | "open" | "closing">("closed")
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const isOpen = status === "open"

  const q = normalize(query.trim())
  const rows: FilterOption[] = q
    ? options.filter((o) => normalize(o.label).includes(q))
    : [{ value: "", label: allLabel }, ...options]

  const summary =
    selected.length === 0
      ? allLabel
      : selected.length === 1
        ? (options.find((o) => o.value === selected[0])?.label ?? allLabel)
        : `${selected.length} ${countLabel ?? "selezionati"}`

  useEffect(() => {
    if (!isOpen) return
    const field = searchRef.current ?? listRef.current
    field?.focus({ preventScroll: true })
    function onPointerDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setStatus("closing")
    }
    document.addEventListener("mousedown", onPointerDown)
    return () => document.removeEventListener("mousedown", onPointerDown)
  }, [isOpen])

  function open() {
    setQuery("")
    setActive(selected.length ? Math.max(0, options.findIndex((o) => o.value === selected[0]) + 1) : 0)
    setStatus("open")
  }

  function close() {
    setStatus("closing")
    triggerRef.current?.focus({ preventScroll: true })
  }

  function choose(value: string) {
    if (!value) onChange([])
    else if (!multiple) onChange([value])
    else onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])
    if (!multiple) close()
  }

  function moveTo(index: number) {
    if (rows.length === 0) return
    const next = Math.min(rows.length - 1, Math.max(0, index))
    setActive(next)
    document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" })
  }

  function onMenuKeyDown(e: React.KeyboardEvent) {
    const inSearch = e.target === searchRef.current
    if (e.key === "Tab") {
      setStatus("closing")
      // Il menu sta per sparire: il Tab riparte dal pulsante
      triggerRef.current?.focus({ preventScroll: true })
      return
    }
    if (e.key === "Escape") close()
    else if (e.key === "ArrowDown") moveTo(active + 1)
    else if (e.key === "ArrowUp") moveTo(active - 1)
    else if (e.key === "Home" && !inSearch) moveTo(0)
    else if (e.key === "End" && !inSearch) moveTo(rows.length - 1)
    else if (e.key === "Enter" || (e.key === " " && !inSearch)) {
      if (rows[active]) choose(rows[active].value)
    } else return
    // Segnala al pannello Filtri che il tasto è già gestito (Esc chiude solo il menu)
    e.preventDefault()
  }

  const activeId = rows[active] ? `${id}-${active}` : undefined

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`${label}: ${summary}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => (isOpen ? close() : open())}
        onKeyDown={(e) => {
          if (isOpen || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return
          e.preventDefault()
          open()
        }}
        className={`${MENU_TRIGGER} ${isOpen || selected.length ? "shadow-[inset_0_0_0_1.5px_#111111]" : RING}`}
      >
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        <span className={`text-ink-500 transition-transform duration-150 ease-out ${isOpen ? "rotate-180" : ""}`}>
          <Icon size={16}>
            <path d="M6 9l6 6l6 -6" />
          </Icon>
        </span>
      </button>

      {status !== "closed" && (
        <div
          onKeyDown={onMenuKeyDown}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && status === "closing") setStatus("closed")
          }}
          className={`absolute bottom-[calc(100%+8px)] z-30 flex max-h-[min(340px,calc(100dvh-320px))] w-[260px] max-w-[calc(100vw-72px)] flex-col overflow-hidden rounded-[24px] bg-white whitespace-normal duration-150 ease-out ${RING} ${align === "right" ? "right-0 origin-bottom-right" : "left-0 origin-bottom-left"} ${isOpen ? "animate-in fade-in zoom-in-95" : "pointer-events-none animate-out fade-out zoom-out-95 fill-mode-forwards"}`}
        >
          {searchable && (
            <div className="px-2 pt-2">
              <label className={`flex h-10 items-center gap-2 rounded-full bg-white px-3.5 text-ink-500 ${RING}`}>
                <Icon size={16}>
                  <path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
                  <path d="M21 21l-6 -6" />
                </Icon>
                <input
                  ref={searchRef}
                  type="text"
                  role="combobox"
                  aria-expanded={isOpen}
                  aria-autocomplete="list"
                  aria-label={`Cerca: ${label}`}
                  aria-controls={`${id}-list`}
                  aria-activedescendant={activeId}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setActive(0)
                  }}
                  placeholder="Cerca"
                  autoComplete="off"
                  className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-ink-900 outline-none placeholder:text-ink-500"
                />
              </label>
            </div>
          )}
          <div
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            aria-multiselectable={multiple || undefined}
            aria-activedescendant={activeId}
            tabIndex={-1}
            className="min-h-0 flex-1 overflow-y-auto p-2 outline-none"
          >
            {rows.map((o, i) => {
              const isSelected = o.value ? selected.includes(o.value) : selected.length === 0
              return (
                <div
                  key={o.value || "all"}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setActive(i)}
                  onClick={() => choose(o.value)}
                  className={`flex min-h-10 cursor-pointer items-center gap-2.5 rounded-[14px] px-3 py-2 text-[14px] text-ink-900 transition-colors duration-[120ms] select-none active:bg-[#e6e6e6] ${i === active ? "bg-[#f0f0f0]" : ""} ${isSelected ? "font-semibold" : "font-medium"}`}
                >
                  {o.color && (
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: o.color }} />
                  )}
                  <span className="min-w-0 flex-1">{o.label}</span>
                  <span className={`transition-opacity duration-[120ms] ${isSelected ? "opacity-100" : "opacity-0"}`}>
                    <Icon size={16} strokeWidth={2.2}>
                      <path d="M5 12l5 5l10 -10" />
                    </Icon>
                  </span>
                </div>
              )
            })}
            {rows.length === 0 && <p className="m-0 px-3 py-2.5 text-[14px] text-ink-500">Nessun risultato.</p>}
          </div>
        </div>
      )}
    </div>
  )
}

export function MapClient({ autoscuole, isAdmin = false, salesTerritories = [] }: { autoscuole: MapAutoscuola[]; isAdmin?: boolean; salesTerritories?: SalesTerritoryEntry[] }) {
  void salesTerritories
  const [selectedRegione, setSelectedRegione] = useState<string | null>(null)
  const [selectedProvinces, setSelectedProvinces] = useState<string[]>([])
  const [selectedStages, setSelectedStages] = useState<string[]>([])
  const [search, setSearch] = useState("")
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [showTerritories, setShowTerritories] = useState(true)
  const [panel, setPanel] = useState<Panel>(null)
  const [map, setMap] = useState<GoogleMap | null>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLDivElement>(null)

  const handleHover = useCallback((id: string) => setHoveredId(id), [])
  const handleLeave = useCallback(() => setHoveredId(null), [])

  // Chiude i pannelli con Esc o cliccando fuori
  useEffect(() => {
    if (!panel) return
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node
      if (barRef.current?.contains(target) || legendRef.current?.contains(target)) return
      setPanel(null)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.defaultPrevented) setPanel(null)
    }
    document.addEventListener("mousedown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [panel])

  // Which regions have autoscuole
  const presentProvinces = Array.from(new Set(autoscuole.map((a) => a.province))).sort()
  const presentRegioni = Array.from(new Set(presentProvinces.map((p) => PROVINCE_TO_REGIONE[p]).filter(Boolean))).sort()
  const isSingleRegion = presentRegioni.length === 1

  const filtered = useMemo(
    () =>
      autoscuole.filter((a) => {
        if (selectedStages.length && !selectedStages.includes(a.stageId)) return false
        if (selectedProvinces.length && !selectedProvinces.includes(a.province)) return false
        if (!selectedProvinces.length && selectedRegione) {
          const regionProvs = REGIONI_PROVINCE[selectedRegione] ?? []
          if (!regionProvs.includes(a.province)) return false
        }
        if (search) {
          const q = search.toLowerCase()
          return a.name.toLowerCase().includes(q) || a.town.toLowerCase().includes(q)
        }
        return true
      }),
    [autoscuole, selectedStages, selectedProvinces, selectedRegione, search],
  )

  // Province della regione scelta (o dell'unica regione presente)
  const visibleProvinces = isSingleRegion
    ? presentProvinces
    : selectedRegione
      ? (REGIONI_PROVINCE[selectedRegione] ?? []).filter((p) => presentProvinces.includes(p)).sort()
      : []

  const filterCount = (selectedRegione ? 1 : 0) + (selectedProvinces.length ? 1 : 0) + (selectedStages.length ? 1 : 0)
  const hasFilters = filterCount > 0
  const resultsLabel = filtered.length === 1 ? "1 risultato" : `${filtered.length.toLocaleString("it-IT")} risultati`

  // Territory polygons — based on where autoscuole are, using real region boundaries
  const territoryPolygons = useMemo(() => {
    const boundaries = regionBoundaries as Record<string, { lat: number; lng: number }[][]>

    if (!isAdmin) {
      const regionSet = new Set<string>()
      for (const a of autoscuole) {
        const region = PROVINCE_TO_REGIONE[a.province]
        if (region) regionSet.add(region)
      }
      return [...regionSet].map((region) => ({
        name: region,
        color: "#1a1a2e",
        paths: boundaries[region] ?? [],
      })).filter((t) => t.paths.length > 0)
    }

    // Admin: one region per sales, based on their actual autoscuole
    const salesRegions: Record<string, { name: string; color: string; regions: Set<string> }> = {}
    for (const a of autoscuole) {
      if (!a.salesId) continue
      const region = PROVINCE_TO_REGIONE[a.province]
      if (!region) continue
      if (!salesRegions[a.salesId]) salesRegions[a.salesId] = { name: a.salesName!, color: a.salesColor ?? "#929292", regions: new Set() }
      salesRegions[a.salesId].regions.add(region)
    }

    return Object.values(salesRegions).flatMap((s) =>
      [...s.regions].map((region) => ({
        name: `${s.name} — ${region}`,
        color: s.color,
        paths: boundaries[region] ?? [],
      })).filter((t) => t.paths.length > 0)
    )
  }, [autoscuole, isAdmin])

  const territoryLegend = territoryPolygons
    .map((tp) => ({ name: tp.name.split(" — ")[0], color: tp.color }))
    .filter((tp, i, arr) => arr.findIndex((t) => t.name === tp.name) === i)

  // Bounds for the initial framing
  const mapBounds = useMemo(() => {
    if (isAdmin) return { minLat: 36.5, maxLat: 47.1, minLng: 6.6, maxLng: 18.5 } // All Italy
    const pts = autoscuole.filter((a) => a.lat && a.lng && a.lat > 35 && a.lat < 48 && a.lng > 6 && a.lng < 19)
    if (pts.length === 0) return null
    return {
      minLat: Math.min(...pts.map((a) => a.lat!)),
      maxLat: Math.max(...pts.map((a) => a.lat!)),
      minLng: Math.min(...pts.map((a) => a.lng!)),
      maxLng: Math.max(...pts.map((a) => a.lng!)),
    }
  }, [autoscuole, isAdmin])

  const hasGoogleMaps = !!GOOGLE_MAPS_API_KEY

  function resetFilters() {
    setSelectedRegione(null)
    setSelectedProvinces([])
    setSelectedStages([])
  }

  const provinceMenu = (className: string) => (
    <FilterMenu
      key={selectedRegione ?? "all"}
      label="Provincia"
      allLabel="Tutte le province"
      countLabel="province"
      options={visibleProvinces.map((p) => ({ value: p, label: formatProvince(p) }))}
      selected={selectedProvinces}
      onChange={setSelectedProvinces}
      multiple
      searchable={visibleProvinces.length > 6}
      className={className}
    />
  )

  return (
    <section
      aria-label="Mappa territorio"
      className="relative h-[calc(100dvh-3rem)] w-full overflow-hidden bg-surface-2 md:h-screen"
    >
      {/* Mappa */}
      {hasGoogleMaps ? (
        <div className="absolute inset-0">
          <APIProvider apiKey={GOOGLE_MAPS_API_KEY}>
            <Map
              defaultCenter={{ lat: 42.0, lng: 12.5 }}
              defaultZoom={6}
              gestureHandling="greedy"
              disableDefaultUI={true}
              mapId={GOOGLE_MAPS_MAP_ID}
              style={{ width: "100%", height: "100%" }}
            >
              {showTerritories &&
                territoryPolygons.map((tp) =>
                  tp.paths.map((ring, i) => (
                    <Polygon
                      key={`${tp.name}-${i}`}
                      paths={ring}
                      strokeColor={tp.color}
                      strokeOpacity={0.8}
                      strokeWeight={2}
                      fillColor={tp.color}
                      fillOpacity={0.08}
                      zIndex={10}
                    />
                  ))
                )}

              <ClusteredMarkers
                items={filtered}
                hoveredId={hoveredId}
                onHover={handleHover}
                onLeave={handleLeave}
                isAdmin={isAdmin}
              />
              <MapBridge bounds={mapBounds} onMap={setMap} />
            </Map>
          </APIProvider>
        </div>
      ) : (
        <CssFallbackMap filtered={filtered} hoveredId={hoveredId} setHoveredId={setHoveredId} />
      )}

      {/* Barra in basso: ricerca, filtri, territori */}
      <div className="absolute bottom-6 left-1/2 z-20 w-max max-w-[calc(100%-32px)] -translate-x-1/2">
        <div ref={barRef} className={`relative flex items-center gap-1.5 rounded-full bg-white p-1.5 whitespace-nowrap ${RING}`}>
          <label
            className={`flex h-11 w-[280px] min-w-0 items-center gap-2 rounded-full bg-white px-4 text-ink-500 max-sm:w-auto max-sm:flex-1 ${RING}`}
          >
            <Icon>
              <path d="M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
              <path d="M21 21l-6 -6" />
            </Icon>
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPanel("results")
              }}
              onFocus={() => setPanel("results")}
              placeholder="Cerca autoscuola o città"
              aria-label="Cerca autoscuola o città"
              className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-ink-900 outline-none placeholder:text-ink-500 [&::-webkit-search-cancel-button]:cursor-pointer [&::-webkit-search-cancel-button]:brightness-[0.15] [&::-webkit-search-cancel-button]:grayscale"
            />
          </label>

          <button
            type="button"
            onClick={() => setPanel(panel === "filters" ? null : "filters")}
            aria-expanded={panel === "filters"}
            className={`${BAR_BUTTON} ${RING}`}
          >
            <Icon>
              <path d="M4 4h16v2.2a2 2 0 0 1 -.6 1.4l-4.4 4.4v7l-6 2v-8.5l-4.5 -4.9a2 2 0 0 1 -.5 -1.3z" />
            </Icon>
            <span className="max-sm:sr-only">Filtri</span>
            {hasFilters && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#111111] px-1.5 text-[12px] font-normal text-white max-sm:absolute max-sm:-top-1 max-sm:-right-1">
                {filterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={showTerritories}
            aria-label="Territori"
            onClick={() => {
              setShowTerritories((v) => !v)
              setPanel(null)
            }}
            className={`flex h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-full bg-white pr-3 pl-[18px] text-[14px] font-semibold text-ink-900 transition-colors duration-150 hover:bg-surface-2 active:bg-[#ebebeb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] max-sm:pl-3 ${RING}`}
          >
            <span className="max-sm:hidden">Territori</span>
            <span
              aria-hidden="true"
              className="flex h-6 w-[38px] rounded-full p-[3px] transition-colors duration-200"
              style={{ backgroundColor: showTerritories ? "#111111" : "#d4d4d4" }}
            >
              <span
                className="h-[18px] w-[18px] rounded-full bg-white transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ transform: showTerritories ? "translateX(14px)" : "translateX(0)" }}
              />
            </span>
          </button>

          {/* Elenco autoscuole: si apre dalla ricerca */}
          {panel === "results" && search.trim() !== "" && (
            <div
              className={`absolute bottom-[calc(100%+12px)] left-0 z-30 flex max-h-[min(440px,calc(100dvh-220px))] w-[420px] max-w-full origin-bottom-left flex-col overflow-hidden whitespace-normal ${POPOVER}`}
            >
              <div className="px-5 pt-[18px] pb-2 text-[13px] text-ink-500">{resultsLabel}</div>
              <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
                {filtered.slice(0, 40).map((a) => (
                  <Link
                    key={a.id}
                    href={`/autoscuola/${a.id}`}
                    className="flex gap-3 rounded-[16px] p-3 transition-colors duration-[120ms] hover:bg-[#f0f0f0] focus-visible:bg-[#f0f0f0] focus-visible:outline-none active:bg-[#e6e6e6]"
                    onMouseEnter={() => setHoveredId(a.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    <span aria-hidden="true" className="mt-[7px] h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: a.stageColor }} />
                    <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <span className="text-[15px] font-semibold text-[#111111]">{displayName(a.name)}</span>
                      <span className="text-[13px] leading-[1.4] text-ink-500">
                        {a.stageLabel} · {a.town} ({a.province.toUpperCase()})
                        {isAdmin && a.salesName && <> · {a.salesName}</>}
                      </span>
                    </span>
                  </Link>
                ))}
                {filtered.length === 0 && <p className="m-0 p-3 text-[14px] text-ink-500">Nessuna autoscuola trovata.</p>}
              </div>
            </div>
          )}

          {/* Filtri */}
          {panel === "filters" && (
            <div
              className={`absolute bottom-[calc(100%+12px)] left-1/2 flex w-[360px] max-w-full origin-bottom -translate-x-1/2 flex-col gap-3 p-5 ${POPOVER}`}
            >
              <div className="flex items-center justify-between">
                <div className={POPOVER_TITLE}>Filtra la mappa</div>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="cursor-pointer text-[13px] font-medium text-ink-900 underline underline-offset-2 transition-colors duration-150 hover:text-ink-500 active:text-ink-400"
                  >
                    Azzera
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {isSingleRegion ? (
                  provinceMenu("")
                ) : (
                  <FilterMenu
                    label="Regione"
                    allLabel="Tutta Italia"
                    options={presentRegioni.map((r) => ({ value: r, label: r }))}
                    selected={selectedRegione ? [selectedRegione] : []}
                    onChange={([region]) => {
                      setSelectedRegione(region ?? null)
                      setSelectedProvinces([])
                    }}
                    searchable={presentRegioni.length > 6}
                  />
                )}
                <FilterMenu
                  label="Stato"
                  allLabel="Tutti gli stati"
                  countLabel="stati"
                  options={STAGES.map((s) => ({ value: s.id, label: s.label, color: s.color }))}
                  selected={selectedStages}
                  onChange={setSelectedStages}
                  multiple
                  align="right"
                />
                {!isSingleRegion && selectedRegione && visibleProvinces.length > 0 && provinceMenu("col-span-2")}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Controlli in alto a destra: zoom e legenda */}
      <div className="absolute top-5 right-5 z-20 flex flex-col gap-2">
        {hasGoogleMaps && (
          <>
            <button type="button" aria-label="Ingrandisci" onClick={() => { setPanel(null); map?.setZoom((map.getZoom() ?? 8) + 1) }} className={ROUND_BUTTON}>
              <Icon strokeWidth={2}>
                <path d="M12 5v14" />
                <path d="M5 12h14" />
              </Icon>
            </button>
            <button type="button" aria-label="Riduci" onClick={() => { setPanel(null); map?.setZoom((map.getZoom() ?? 8) - 1) }} className={ROUND_BUTTON}>
              <Icon strokeWidth={2}>
                <path d="M5 12h14" />
              </Icon>
            </button>
          </>
        )}
        <div ref={legendRef} className="relative">
          <button
            type="button"
            aria-label="Legenda"
            title="Legenda"
            onClick={() => setPanel(panel === "legend" ? null : "legend")}
            aria-expanded={panel === "legend"}
            className={ROUND_BUTTON}
          >
            <Icon>
              <path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0" />
              <path d="M12 9h.01" />
              <path d="M11 12h1v4h1" />
            </Icon>
          </button>
          {panel === "legend" && (
            <div className={`absolute top-0 right-[calc(100%+12px)] w-[360px] max-w-[calc(100vw-92px)] origin-top-right p-5 ${POPOVER}`}>
              <div className={POPOVER_TITLE}>Stati</div>
              <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2">
                {STAGES.map((s) => (
                  <span key={s.id} className="flex items-center gap-2 text-[13px] text-ink-900 sm:whitespace-nowrap">
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.label}
                  </span>
                ))}
              </div>
              {territoryLegend.length > 0 && (
                <>
                  <div className="my-4 h-px bg-[#efefef]" />
                  <div className={POPOVER_TITLE}>Territori</div>
                  <div className="mt-2.5 flex flex-col gap-2">
                    {territoryLegend.map((tp) => (
                      <span key={tp.name} className="flex items-center gap-2 text-[13px] text-ink-900">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-3.5 shrink-0 rounded-[3px]"
                          style={{ boxShadow: `inset 0 0 0 1.5px ${tp.color}`, backgroundColor: `${tp.color}14` }}
                        />
                        {tp.name}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
