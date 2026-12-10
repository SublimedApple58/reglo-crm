"use client"

import { useState, useCallback, useMemo, useEffect, useRef } from "react"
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
import { REGIONI_PROVINCE, STAGES } from "@/lib/constants"
import { formatProvince } from "@/lib/utils"
import { StageChip } from "@/components/ui/stage-chip"
import regionBoundaries from "@/lib/region-boundaries.json"

export type MapAutoscuola = {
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
const ROUND_BUTTON = `flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white text-ink-900 transition-[background-color,box-shadow] duration-150 hover:bg-surface-2 active:bg-[#ebebeb] aria-expanded:shadow-[inset_0_0_0_1.5px_#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] ${RING}`
const POPOVER = `rounded-[28px] bg-white ${RING} animate-in fade-in zoom-in-95 duration-150`
const POPOVER_TITLE = "text-[12px] font-semibold tracking-[0.4px] text-ink-500 uppercase"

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
type BubbleDetails = {
  title: string
  subtitle?: string
  stages: { label: string; color: string; count: number }[]
}

/** Conta le autoscuole per stato, dal più numeroso. */
function stageCounts(list: { stageLabel: string; stageColor: string }[]) {
  const byLabel: Record<string, { label: string; color: string; count: number }> = {}
  for (const a of list) (byLabel[a.stageLabel] ??= { label: a.stageLabel, color: a.stageColor, count: 0 }).count++
  return Object.values(byLabel).sort((x, y) => y.count - x.count)
}

/** Riquadro sopra la bolla al passaggio del mouse (Gabriele, 10/12/2026). */
function BubbleCard({ info, below }: { info: BubbleDetails; below: boolean }) {
  const shown = info.stages.slice(0, 5)
  const rest = info.stages.slice(5).reduce((sum, s) => sum + s.count, 0)
  return (
    <div
      className={`pointer-events-none absolute left-1/2 z-10 w-[290px] ${below ? "top-[calc(100%+12px)]" : "bottom-[calc(100%+12px)]"} -translate-x-1/2 cursor-default rounded-[22px] bg-white px-5 py-[18px] text-left font-sans shadow-[0_0_0_1px_#ececec,0_12px_32px_-12px_rgba(0,0,0,0.18)] animate-in fade-in zoom-in-95 duration-150`}
    >
      <div className="text-[15px] font-semibold text-[#111111]">{info.title}</div>
      {info.subtitle && <div className="mt-1 text-[13px] text-[#6a6a6a]">{info.subtitle}</div>}
      <div className="my-3 h-px bg-[#ececec]" />
      <div className="flex flex-col gap-2">
        {shown.map((st) => (
          <div key={st.label} className="flex items-center gap-2.5 text-[14px] text-[#222222]">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: st.color }} />
            <span className="min-w-0 flex-1 truncate">{st.label}</span>
            <span className="font-semibold text-[#111111] tabular-nums">{st.count.toLocaleString("it-IT")}</span>
          </div>
        ))}
        {rest > 0 && <div className="text-[13px] text-[#6a6a6a]">Altri stati: {rest.toLocaleString("it-IT")}</div>}
      </div>
      <div className="mt-3 text-[13px] text-[#6a6a6a]">Clic per avvicinarsi</div>
    </div>
  )
}

/** Da questo zoom (una città) si vedono le singole autoscuole. */
const CITY_ZOOM = 13
/** Fino a questo zoom (Italia intera) una bolla per regione; avvicinandosi, i gruppi di oggi (Gabriele, 10/12/2026). */
const REGION_ZOOM = 7
const REGION_OF_PROVINCE: Record<string, string> = Object.fromEntries(
  Object.entries(REGIONI_PROVINCE).flatMap(([region, provinces]) => provinces.map((p) => [p, region]))
)

function ClusterMarker({
  lat,
  lng,
  count,
  color,
  details,
  targetZoom,
}: {
  lat: number
  lng: number
  count: number
  color: string
  /** Dettagli al passaggio del mouse (il clic avvicina) */
  details?: () => BubbleDetails
  /** Zoom a cui portare il clic (regione); senza, si avvicina di due livelli */
  targetZoom?: number
}) {
  const map = useMap()
  // Tre misure sole, secondo le cifre: niente bolle giganti accanto a bolle piccole (Gabriele, 10/12/2026)
  const size = count >= 1000 ? 52 : count >= 100 ? 46 : 40
  const [open, setOpen] = useState(false)
  // Bolla nella metà alta della mappa: il riquadro si apre sotto, così non esce dal bordo
  const [below, setBelow] = useState(false)
  const info = open && details ? details() : null
  return (
    <AdvancedMarker
      position={{ lat, lng }}
      zIndex={open ? 50 : 5}
      onMouseLeave={() => setOpen(false)}
      onClick={() => {
        map?.panTo({ lat, lng })
        map?.setZoom(targetZoom ?? Math.min(CITY_ZOOM, (map.getZoom() ?? 8) + 2))
      }}
      style={{ cursor: "pointer" }}
    >
      <div
        onMouseEnter={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const area = e.currentTarget.closest("section")?.getBoundingClientRect()
          setBelow(!!area && box.top - area.top < area.height / 2)
          setOpen(true)
        }}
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
          fontSize: count > 999 ? "12px" : "13px",
          fontWeight: 700,
          color: "white",
        }}
      >
        {count}
      </div>
      {info && <BubbleCard info={info} below={below} />}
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
  territories,
}: {
  territories: MapTerritory[]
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
    // Raggruppa largo e fino al livello città: i pallini delle singole autoscuole si vedono solo dentro la città
    const sc = new Supercluster<{ id: string; stageColor: string }>({
      radius: 70,
      maxZoom: CITY_ZOOM - 1,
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

  // Una bolla per regione, al centro delle sue autoscuole (così cade sulla terra, dove sono)
  const regionBubbles = useMemo(() => {
    const groups: Record<string, { lat: number; lng: number; count: number; colors: Record<string, number>; list: MapAutoscuola[] }> = {}
    for (const a of items) {
      if (!a.lat || !a.lng) continue
      const region = REGION_OF_PROVINCE[a.province.toUpperCase()] ?? "Altro"
      const g = (groups[region] ??= { lat: 0, lng: 0, count: 0, colors: {}, list: [] })
      g.list.push(a)
      g.lat += a.lat
      g.lng += a.lng
      g.count++
      g.colors[a.stageColor] = (g.colors[a.stageColor] ?? 0) + 1
    }
    return Object.entries(groups).map(([region, g]) => ({
      region,
      lat: g.lat / g.count,
      lng: g.lng / g.count,
      count: g.count,
      color: Object.entries(g.colors).sort((x, y) => y[1] - x[1])[0][0],
      list: g.list,
    }))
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

  if (zoom <= REGION_ZOOM)
    return (
      <>
        {regionBubbles.map((r) => (
          <ClusterMarker
            key={`region-${r.region}`}
            lat={r.lat}
            lng={r.lng}
            count={r.count}
            color={r.color}
            details={() => {
              const owner = territories.find((t) => t.region === r.region)
              return {
                title: `${r.region} · ${r.count.toLocaleString("it-IT")} ${r.count === 1 ? "autoscuola" : "autoscuole"}`,
                subtitle: owner ? `Segue ${owner.name}` : "Regione non assegnata",
                stages: stageCounts(r.list),
              }
            }}
            targetZoom={REGION_ZOOM + 2}
          />
        ))}
      </>
    )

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
              details={() => {
                const list = leaves.map((l) => itemById[l.properties.id]).filter(Boolean)
                return {
                  title: `${list.length.toLocaleString("it-IT")} autoscuole`,
                  subtitle: [...new Set(list.map((x) => x.town).filter(Boolean))].slice(0, 3).join(", "),
                  stages: stageCounts(list),
                }
              }}
            />
          )
        }

        // Singola autoscuola: lontano dalla città resta una bolla «1», il pallino arriva solo da vicino
        const a = itemById[props.id as string]
        if (!a) return null
        if (zoom < CITY_ZOOM)
          return <ClusterMarker key={`one-${a.id}`} lat={lat} lng={lng} count={1} color={a.stageColor} />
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
      if (span > 8) zoom = 6 // tutta Italia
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

export type MapTerritory = { region: string; userId: string; name: string; color: string }

/**
 * Mappa dentro la Pipeline (specifiche sezione 11, Mappa.dc.html incorporata): ricerca, filtri e
 * Legenda sono quelli della Pipeline, qui arrivano già applicati. I territori si vedono sempre.
 */
export function PipelineMap({
  autoscuole,
  territories,
  isAdmin,
  legendOpen,
  onCloseLegend,
  hoveredId,
  setHoveredId,
}: {
  autoscuole: MapAutoscuola[]
  territories: MapTerritory[]
  isAdmin: boolean
  legendOpen: boolean
  onCloseLegend: () => void
  /** Evidenziata dai risultati della ricerca, che stanno sotto la barra della Pipeline */
  hoveredId: string | null
  setHoveredId: (id: string | null) => void
}) {
  const [map, setMap] = useState<GoogleMap | null>(null)
  const legendRef = useRef<HTMLDivElement>(null)
  const handleHover = useCallback((id: string) => setHoveredId(id), [setHoveredId])
  const handleLeave = useCallback(() => setHoveredId(null), [setHoveredId])

  // La legenda si chiude con Esc o cliccando fuori (il pulsante Legenda della Pipeline la riapre)
  useEffect(() => {
    if (!legendOpen) return
    function onPointerDown(e: MouseEvent) {
      const target = e.target as HTMLElement
      if (legendRef.current?.contains(target) || target.closest("[data-legend-toggle]")) return
      onCloseLegend()
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.defaultPrevented) onCloseLegend()
    }
    document.addEventListener("mousedown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("mousedown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [legendOpen, onCloseLegend])

  const territoryPolygons = useMemo(() => {
    const boundaries = regionBoundaries as Record<string, { lat: number; lng: number }[][]>
    return territories
      .map((t) => ({ key: `${t.userId}-${t.region}`, color: t.color, paths: boundaries[t.region] ?? [] }))
      .filter((t) => t.paths.length > 0)
  }, [territories])

  const territoryLegend = territories
    .map((t) => ({ name: t.name, color: t.color }))
    .filter((t, i, arr) => arr.findIndex((x) => x.name === t.name) === i)

  // Inquadratura iniziale: l'Italia per chi vede tutto, altrimenti le proprie autoscuole
  const mapBounds = useMemo(() => {
    if (isAdmin) return { minLat: 36.5, maxLat: 47.1, minLng: 6.6, maxLng: 18.5 }
    const pts = autoscuole.filter((a) => a.lat && a.lng && a.lat > 35 && a.lat < 48 && a.lng > 6 && a.lng < 19)
    if (pts.length === 0) return null
    return {
      minLat: Math.min(...pts.map((a) => a.lat!)),
      maxLat: Math.max(...pts.map((a) => a.lat!)),
      minLng: Math.min(...pts.map((a) => a.lng!)),
      maxLng: Math.max(...pts.map((a) => a.lng!)),
    }
    // solo all'apertura: i filtri non spostano la mappa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin])

  const hasGoogleMaps = !!GOOGLE_MAPS_API_KEY

  return (
    <section
      aria-label="Mappa territorio"
      className="relative h-full w-full overflow-hidden rounded-[18px] bg-[#f7f7f7]"
    >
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
              {territoryPolygons.map((tp) =>
                tp.paths.map((ring, i) => (
                  <Polygon
                    key={`${tp.key}-${i}`}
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
                items={autoscuole}
                hoveredId={hoveredId}
                onHover={handleHover}
                onLeave={handleLeave}
                isAdmin={isAdmin}
                territories={territories}
              />
              <MapBridge bounds={mapBounds} onMap={setMap} />
            </Map>
          </APIProvider>
        </div>
      ) : (
        <CssFallbackMap filtered={autoscuole} hoveredId={hoveredId} setHoveredId={setHoveredId} />
      )}

      {/* In alto a destra: zoom e legenda (si apre dal pulsante Legenda della Pipeline) */}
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
        {legendOpen && (
          <div
            ref={legendRef}
            role="dialog"
            aria-label="Legenda della mappa"
            className={`absolute top-0 right-[calc(100%+12px)] w-[360px] max-w-[calc(100vw-92px)] origin-top-right p-5 ${POPOVER}`}
          >
            <div className={POPOVER_TITLE}>Stati</div>
            <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2">
              {STAGES.map((s) => (
                <span key={s.id} className="flex items-center gap-2 text-[13px] text-[#222222] sm:whitespace-nowrap">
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
                    <span key={tp.name} className="flex items-center gap-2 text-[13px] text-[#222222]">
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
    </section>
  )
}

/** Risultati della ricerca nella vista Mappa: si aprono sotto la barra di ricerca (Gabriele, 10/12/2026). */
export function MapSearchResults({
  autoscuole,
  onHover,
}: {
  autoscuole: MapAutoscuola[]
  onHover: (id: string | null) => void
}) {
  const label = autoscuole.length === 1 ? "1 risultato" : `${autoscuole.length.toLocaleString("it-IT")} risultati`
  return (
    <div
      className={`absolute top-full right-0 left-0 z-40 mt-3 flex max-h-[min(440px,calc(100dvh-160px))] origin-top flex-col overflow-hidden text-left ${POPOVER}`}
    >
      <div className="px-5 pt-[18px] pb-2 text-[13px] text-[#6a6a6a]">{label}</div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {autoscuole.slice(0, 40).map((a) => (
          <Link
            key={a.id}
            href={`/autoscuola/${a.id}`}
            className="flex gap-3 rounded-[16px] p-3 transition-colors duration-[120ms] hover:bg-[#f0f0f0] focus-visible:bg-[#f0f0f0] focus-visible:outline-none active:bg-[#e6e6e6]"
            onMouseEnter={() => onHover(a.id)}
            onMouseLeave={() => onHover(null)}
          >
            <span aria-hidden="true" className="mt-[7px] h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: a.stageColor }} />
            <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
              <span className="text-[15px] font-semibold text-[#111111]">{a.name}</span>
              <span className="text-[13px] leading-[1.4] text-[#6a6a6a]">
                {a.stageLabel} · {a.town} ({a.province.toUpperCase()}) · {a.salesName ?? "Non assegnata"}
              </span>
            </span>
          </Link>
        ))}
        {autoscuole.length === 0 && <p className="m-0 p-3 text-[14px] text-[#6a6a6a]">Nessuna autoscuola trovata.</p>}
      </div>
    </div>
  )
}
