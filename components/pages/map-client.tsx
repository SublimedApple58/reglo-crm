"use client"

import { useState, useCallback, useMemo, useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { MapPin } from "lucide-react"
import Supercluster from "supercluster"
import { APIProvider, Map, Polygon, useMap } from "@vis.gl/react-google-maps"
import { STAGES, REGIONI_PROVINCE } from "@/lib/constants"
import { formatProvince } from "@/lib/utils"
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

// Mappa in bianco e grigio, come nel design: mare #f7f7f7, terra bianca, confini #dddddd.
// Gli stili da codice valgono solo senza Map ID, quindi i marker sono elementi HTML
// posati su un OverlayView (vedi MarkerLayer) e non più AdvancedMarker.
const BASE_MAP_STYLES = [
  { elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#929292" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#ffffff" }, { weight: 3 }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#f7f7f7" }] },
  { featureType: "water", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#dddddd" }] },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.neighborhood", stylers: [{ visibility: "off" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.country", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#f1f1f1" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#e9e9e9" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#b0b0b0" }] },
]
// Vista d'insieme (tutta Italia): niente strade, solo regioni e pallini come nel design.
const OVERVIEW_MAP_STYLES = [...BASE_MAP_STYLES, { featureType: "road", stylers: [{ visibility: "off" }] }]
const ROADS_FROM_ZOOM = 8

function mapStylesFor(zoom: number) {
  return zoom < ROADS_FROM_ZOOM ? OVERVIEW_MAP_STYLES : BASE_MAP_STYLES
}

// Superfici flottanti del design: bianco, bordo interno #dddddd, nessuna ombra.
const RING = "shadow-[inset_0_0_0_1px_#dddddd]"
const BAR_BUTTON =
  "relative flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white px-[18px] text-[14px] font-semibold text-ink-900 transition-[background-color,box-shadow] duration-150 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] max-sm:w-11 max-sm:justify-center max-sm:px-0"
const ROUND_BUTTON = `flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white text-ink-900 transition-colors duration-150 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] ${RING}`
const POPOVER = `rounded-[28px] bg-white ${RING} animate-in fade-in zoom-in-95 duration-150`
const POPOVER_TITLE = "text-[12px] font-semibold tracking-[0.4px] text-ink-500 uppercase"
const SELECT = `h-11 w-full cursor-pointer appearance-none rounded-[14px] bg-white pr-9 pl-3.5 text-[14px] font-medium text-ink-900 outline-none transition-shadow duration-150 focus-visible:shadow-[inset_0_0_0_1.5px_#111111] ${RING}`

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

// ── Marker HTML sopra la mappa ───────────────────────────────────────
type Projection = { fromLatLngToDivPixel(latLng: unknown): { x: number; y: number } | null }
type Overlay = {
  onAdd: () => void
  draw: () => void
  onRemove: () => void
  setMap(map: unknown): void
  getPanes(): { overlayMouseTarget: HTMLElement } | null
  getProjection(): Projection | null
}
type GoogleMapsNs = { OverlayView: new () => Overlay; LatLng: new (lat: number, lng: number) => unknown }

function googleMaps(): GoogleMapsNs | undefined {
  return (window as unknown as { google?: { maps?: GoogleMapsNs } }).google?.maps
}

function HoverCard({ a, isAdmin }: { a: MapAutoscuola; isAdmin: boolean }) {
  return (
    <div
      className={`pointer-events-none absolute bottom-[calc(100%+10px)] left-1/2 w-max max-w-[260px] -translate-x-1/2 rounded-[18px] bg-white px-3.5 py-3 text-left ${RING} animate-in fade-in zoom-in-95 duration-150`}
    >
      <p className="text-[13px] font-semibold text-ink-900">{displayName(a.name)}</p>
      <p className="mt-0.5 text-[12px] text-ink-500">
        {a.town}, {formatProvince(a.province)}
      </p>
      <p className="mt-2 flex items-center gap-2 text-[12px] text-ink-900">
        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: a.stageColor }} />
        {a.stageLabel}
      </p>
      {isAdmin && a.salesName && <p className="mt-1 text-[12px] text-ink-500">Assegnata a {a.salesName}</p>}
    </div>
  )
}

function MarkerLayer({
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
  const router = useRouter()
  const [zoom, setZoom] = useState(6)
  const [bounds, setBounds] = useState<[number, number, number, number]>([-180, -85, 180, 85])
  const [layer, setLayer] = useState<{ overlay: Overlay; el: HTMLElement } | null>(null)
  // Cambia a ogni ridisegno della mappa: fa ricalcolare le posizioni in pixel.
  const [, setDrawTick] = useState(0)

  useEffect(() => {
    const maps = googleMaps()
    if (!map || !maps) return
    const overlay = new maps.OverlayView()
    const el = document.createElement("div")
    el.style.position = "absolute"
    overlay.onAdd = () => {
      overlay.getPanes()?.overlayMouseTarget.appendChild(el)
      setLayer({ overlay, el })
    }
    overlay.draw = () => setDrawTick((t) => t + 1)
    overlay.onRemove = () => {
      el.remove()
      setLayer(null)
    }
    overlay.setMap(map)
    return () => overlay.setMap(null)
  }, [map])

  // Track zoom and bounds changes
  useEffect(() => {
    if (!map) return
    const listener = map.addListener("idle", () => {
      const z = map.getZoom()
      if (z != null) setZoom(Math.round(z))
      const b = map.getBounds()
      if (b) {
        setBounds([b.getSouthWest()!.lng(), b.getSouthWest()!.lat(), b.getNorthEast()!.lng(), b.getNorthEast()!.lat()])
      }
    })
    return () => listener.remove()
  }, [map])

  // Il raggio di Supercluster è riferito a tessere da 512px: 120 = circa 60px a schermo,
  // così i cerchi non si accavallano.
  const index = useMemo(() => {
    const sc = new Supercluster<{ id: string }>({ radius: 120, maxZoom: 11 })
    const points: Supercluster.PointFeature<{ id: string }>[] = items
      .filter((a) => a.lat && a.lng)
      .map((a) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [a.lng!, a.lat!] },
        properties: { id: a.id },
      }))
    sc.load(points)
    return sc
  }, [items])

  const clusters = useMemo(() => index.getClusters(bounds, zoom), [index, bounds, zoom])

  const itemById = useMemo(() => {
    const lookup: Record<string, MapAutoscuola> = {}
    for (const a of items) lookup[a.id] = a
    return lookup
  }, [items])

  const maps = typeof window === "undefined" ? undefined : googleMaps()
  const projection = layer?.overlay.getProjection()
  if (!layer || !maps || !projection) return null

  return createPortal(
    <>
      {clusters.map((cluster) => {
        const [lng, lat] = cluster.geometry.coordinates
        const point = projection.fromLatLngToDivPixel(new maps.LatLng(lat, lng))
        if (!point) return null
        const props = cluster.properties as Record<string, unknown>

        if (props.cluster) {
          const count = props.point_count as number
          const size = Math.round(26 + Math.sqrt(count) * 1.3)
          return (
            <button
              key={`cluster-${props.cluster_id}`}
              type="button"
              aria-label={`${count} autoscuole`}
              onClick={() => {
                map?.panTo({ lat, lng })
                map?.setZoom((map.getZoom() ?? 8) + 2)
              }}
              className="absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#111111] p-0 text-[12px] font-semibold text-white transition-transform duration-150 ease-out hover:scale-110"
              style={{ left: point.x, top: point.y, width: size, height: size, zIndex: 5 }}
            >
              {count}
            </button>
          )
        }

        const a = itemById[props.id as string]
        if (!a) return null
        const isHovered = hoveredId === a.id
        return (
          <div
            key={a.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: point.x, top: point.y, zIndex: isHovered ? 20 : 1 }}
          >
            <button
              type="button"
              aria-label={`${displayName(a.name)}, ${a.town}`}
              onClick={() => router.push(`/autoscuola/${a.id}`)}
              onMouseEnter={() => onHover(a.id)}
              onMouseLeave={onLeave}
              onFocus={() => onHover(a.id)}
              onBlur={onLeave}
              className="block h-4 w-4 cursor-pointer rounded-full border-2 border-white p-0 transition-transform duration-150 ease-out"
              style={{
                backgroundColor: a.stageColor,
                boxShadow: "0 0 0 1px rgba(0,0,0,0.12)",
                transform: isHovered ? "scale(1.4)" : "scale(1)",
              }}
            />
            {isHovered && <HoverCard a={a} isAdmin={isAdmin} />}
          </div>
        )
      })}
    </>,
    layer.el,
  )
}

// ── Mappa di ripiego (senza chiave Google Maps) ──────────────────────
function CssFallbackMap({
  filtered,
  hoveredId,
  setHoveredId,
  isAdmin,
}: {
  filtered: MapAutoscuola[]
  hoveredId: string | null
  setHoveredId: (id: string | null) => void
  isAdmin: boolean
}) {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: "radial-gradient(circle, #dddddd 1px, transparent 1px)",
          backgroundSize: "30px 30px",
          opacity: 0.5,
        }}
      />
      {filtered.map((a) => {
        if (!a.lat || !a.lng) return null
        const x = ((a.lng - 6.6) / 11.9) * 100
        const y = ((47.1 - a.lat) / 10.6) * 100
        const isHovered = hoveredId === a.id
        return (
          <Link
            key={a.id}
            href={`/autoscuola/${a.id}`}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${Math.min(95, Math.max(5, x))}%`,
              top: `${Math.min(88, Math.max(8, y))}%`,
              zIndex: isHovered ? 20 : 1,
            }}
            onMouseEnter={() => setHoveredId(a.id)}
            onMouseLeave={() => setHoveredId(null)}
          >
            <span
              className="block h-4 w-4 rounded-full border-2 border-white transition-transform duration-150 ease-out"
              style={{
                backgroundColor: a.stageColor,
                boxShadow: "0 0 0 1px rgba(0,0,0,0.12)",
                transform: isHovered ? "scale(1.4)" : "scale(1)",
              }}
            />
            {isHovered && <HoverCard a={a} isAdmin={isAdmin} />}
          </Link>
        )
      })}
      <div className={`absolute top-5 left-5 flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[12px] text-ink-500 ${RING}`}>
        <MapPin className="h-3.5 w-3.5 text-ink-900" /> Aggiungi GOOGLE_MAPS_API_KEY per la mappa interattiva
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

  // Le strade compaiono solo avvicinandosi
  useEffect(() => {
    if (!map) return
    let detailed: boolean | null = null
    const apply = () => {
      const next = (map.getZoom() ?? 6) >= ROADS_FROM_ZOOM
      if (next === detailed) return
      detailed = next
      map.setOptions({ styles: mapStylesFor(next ? ROADS_FROM_ZOOM : 0) })
    }
    apply()
    const listener = map.addListener("zoom_changed", apply)
    return () => listener.remove()
  }, [map])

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
      if (span > 8) zoom = 6
      else if (span > 4) zoom = 7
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

function SelectField({
  label,
  value,
  onChange,
  children,
  className = "",
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={SELECT}>
        {children}
      </select>
      <span className="pointer-events-none absolute top-3.5 right-3.5 text-ink-500">
        <Icon size={16}>
          <path d="M6 9l6 6l6 -6" />
        </Icon>
      </span>
    </label>
  )
}

export function MapClient({ autoscuole, isAdmin = false, salesTerritories = [] }: { autoscuole: MapAutoscuola[]; isAdmin?: boolean; salesTerritories?: SalesTerritoryEntry[] }) {
  void salesTerritories
  const [selectedRegione, setSelectedRegione] = useState<string | null>(null)
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null)
  const [selectedStage, setSelectedStage] = useState<string | null>(null)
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
      if (e.key === "Escape") setPanel(null)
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
        if (selectedStage && a.stageId !== selectedStage) return false
        if (selectedProvince && a.province !== selectedProvince) return false
        if (!selectedProvince && selectedRegione) {
          const regionProvs = REGIONI_PROVINCE[selectedRegione] ?? []
          if (!regionProvs.includes(a.province)) return false
        }
        if (search) {
          const q = search.toLowerCase()
          return a.name.toLowerCase().includes(q) || a.town.toLowerCase().includes(q)
        }
        return true
      }),
    [autoscuole, selectedStage, selectedProvince, selectedRegione, search],
  )

  // Province della regione scelta (o dell'unica regione presente)
  const visibleProvinces = isSingleRegion
    ? presentProvinces
    : selectedRegione
      ? (REGIONI_PROVINCE[selectedRegione] ?? []).filter((p) => presentProvinces.includes(p)).sort()
      : []

  const filterCount = (selectedRegione ? 1 : 0) + (selectedProvince ? 1 : 0) + (selectedStage ? 1 : 0)
  const hasFilters = filterCount > 0
  const isUnfiltered = !hasFilters && !search
  const countLabel = isUnfiltered
    ? `${autoscuole.length.toLocaleString("it-IT")} autoscuole`
    : `${filtered.length.toLocaleString("it-IT")} ${filtered.length === 1 ? "risultato" : "risultati"}`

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
    setSelectedProvince(null)
    setSelectedStage(null)
  }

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
              styles={OVERVIEW_MAP_STYLES}
              backgroundColor="#f7f7f7"
              clickableIcons={false}
              style={{ width: "100%", height: "100%" }}
            >
              {showTerritories &&
                territoryPolygons.map((tp) =>
                  tp.paths.map((ring, i) => (
                    <Polygon
                      key={`${tp.name}-${i}`}
                      paths={ring}
                      strokeColor={tp.color}
                      strokeOpacity={1}
                      strokeWeight={1.6}
                      fillColor={tp.color}
                      fillOpacity={0.08}
                      clickable={false}
                      zIndex={10}
                    />
                  ))
                )}

              <MarkerLayer items={filtered} hoveredId={hoveredId} onHover={handleHover} onLeave={handleLeave} isAdmin={isAdmin} />
              <MapBridge bounds={mapBounds} onMap={setMap} />
            </Map>
          </APIProvider>
        </div>
      ) : (
        <CssFallbackMap filtered={filtered} hoveredId={hoveredId} setHoveredId={setHoveredId} isAdmin={isAdmin} />
      )}

      {/* Barra in basso: ricerca, filtri, territori */}
      <div className="absolute bottom-6 left-1/2 z-20 w-max max-w-[calc(100%-32px)] -translate-x-1/2">
        <div ref={barRef} className={`relative flex items-center gap-1.5 rounded-full bg-white p-1.5 whitespace-nowrap ${RING}`}>
          <label
            className={`flex h-11 w-[280px] min-w-0 items-center gap-2 rounded-full bg-white px-4 text-ink-500 transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_1.5px_#111111] max-sm:w-auto max-sm:flex-1 ${RING}`}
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
              className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-ink-900 outline-none placeholder:text-ink-500 [&::-webkit-search-cancel-button]:appearance-none"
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
            onClick={() => setShowTerritories((v) => !v)}
            aria-pressed={showTerritories}
            className={`${BAR_BUTTON} ${showTerritories ? "shadow-[inset_0_0_0_1.5px_#111111]" : RING}`}
          >
            <Icon>
              <path d="M3 7l6 -3l6 3l6 -3v13l-6 3l-6 -3l-6 3v-13" />
              <path d="M9 4v13" />
              <path d="M15 7v13" />
            </Icon>
            <span className="max-sm:sr-only">Territori</span>
          </button>

          {/* Elenco autoscuole: si apre dalla ricerca */}
          {panel === "results" && (
            <div
              className={`absolute bottom-[calc(100%+12px)] left-0 flex max-h-[min(440px,calc(100dvh-220px))] w-[360px] max-w-full origin-bottom-left flex-col p-2 ${POPOVER}`}
            >
              <div className={`px-3 pt-3 pb-2 ${POPOVER_TITLE}`}>{countLabel}</div>
              <div className="min-h-0 flex-1 overflow-y-auto whitespace-normal">
                {filtered.slice(0, 40).map((a) => (
                  <Link
                    key={a.id}
                    href={`/autoscuola/${a.id}`}
                    className="flex items-start gap-3 rounded-[16px] px-3 py-2.5 text-ink-900 transition-colors duration-150 hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
                    onMouseEnter={() => setHoveredId(a.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    <span aria-hidden="true" className="mt-[6px] h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: a.stageColor }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{displayName(a.name)}</span>
                      <span className="block truncate text-[13px] text-ink-500">
                        {a.town}, {formatProvince(a.province)}
                        {isAdmin && a.salesName && <> · {a.salesName}</>}
                      </span>
                    </span>
                    <span className="shrink-0 pt-px text-[13px] text-ink-500">{a.stageLabel}</span>
                  </Link>
                ))}
                {filtered.length === 0 && <p className="px-3 py-4 text-[14px] text-ink-500">Nessuna autoscuola trovata.</p>}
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
                    className="cursor-pointer text-[13px] font-medium text-ink-900 underline underline-offset-2 transition-colors duration-150 hover:text-ink-500"
                  >
                    Azzera
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {isSingleRegion ? (
                  <SelectField label="Provincia" value={selectedProvince ?? ""} onChange={(v) => setSelectedProvince(v || null)}>
                    <option value="">Tutte le province</option>
                    {visibleProvinces.map((p) => (
                      <option key={p} value={p}>{formatProvince(p)}</option>
                    ))}
                  </SelectField>
                ) : (
                  <SelectField
                    label="Regione"
                    value={selectedRegione ?? ""}
                    onChange={(v) => {
                      setSelectedRegione(v || null)
                      setSelectedProvince(null)
                    }}
                  >
                    <option value="">Tutta Italia</option>
                    {presentRegioni.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </SelectField>
                )}
                <SelectField label="Stato" value={selectedStage ?? ""} onChange={(v) => setSelectedStage(v || null)}>
                  <option value="">Tutti gli stati</option>
                  {STAGES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </SelectField>
                {!isSingleRegion && selectedRegione && visibleProvinces.length > 0 && (
                  <SelectField
                    label="Provincia"
                    className="col-span-2"
                    value={selectedProvince ?? ""}
                    onChange={(v) => setSelectedProvince(v || null)}
                  >
                    <option value="">Tutte le province</option>
                    {visibleProvinces.map((p) => (
                      <option key={p} value={p}>{formatProvince(p)}</option>
                    ))}
                  </SelectField>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Controlli in alto a destra: zoom e legenda */}
      <div className="absolute top-5 right-5 z-20 flex flex-col gap-2">
        {hasGoogleMaps && (
          <>
            <button type="button" aria-label="Ingrandisci" onClick={() => map?.setZoom((map.getZoom() ?? 8) + 1)} className={ROUND_BUTTON}>
              <Icon strokeWidth={2}>
                <path d="M12 5v14" />
                <path d="M5 12h14" />
              </Icon>
            </button>
            <button type="button" aria-label="Riduci" onClick={() => map?.setZoom((map.getZoom() ?? 8) - 1)} className={ROUND_BUTTON}>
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
            <div className={`absolute top-0 right-[calc(100%+12px)] w-[300px] max-w-[calc(100vw-92px)] origin-top-right p-5 ${POPOVER}`}>
              <div className={POPOVER_TITLE}>Stati</div>
              <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2">
                {STAGES.map((s) => (
                  <span key={s.id} className="flex items-center gap-2 text-[13px] text-ink-900">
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
