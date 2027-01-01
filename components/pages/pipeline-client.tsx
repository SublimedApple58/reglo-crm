"use client"

import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react"
import { flushSync } from "react-dom"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd"
import { createAutoscuola, updateAutoscuolaStage } from "@/lib/actions/autoscuole"
import { getStage, PROVINCE_NAMES, REGIONI_PROVINCE, STAGE_DESCRIPTIONS, STAGES } from "@/lib/constants"
import { recontactLabel, STAGE_PROMPTS, trialDaysLeft, trialText } from "@/lib/stage-rules"
import { callbackDueText, callbackLateMinutes, callbackRank, type CallbackContact } from "@/lib/callback"
import { CallbackDialog } from "@/components/callback-picker"
import { MeetingDialog } from "@/components/meeting-dialog"
import { NotificationBell, REQUEST_YELLOW } from "@/components/notification-bell"
import { PipelineHistory } from "@/components/pipeline-history"
import type { BellItem } from "@/lib/actions/notifications"
import { requestWhen } from "@/lib/notifications"
import { setCallback } from "@/lib/actions/autoscuole"
import { wallFromInstant } from "@/lib/rome-time"
import { demoText, followUpBadge, noShowBadge } from "@/lib/pipeline-badges"
import { MapSearchResults, PipelineMap, type MapAutoscuola, type MapTerritory } from "@/components/pages/map-client"
import { formatProvince } from "@/lib/utils"
import { getDemoToClose, type PendingDemo } from "@/lib/actions/demo-outcome"
import { DemoOutcomeDialog } from "@/components/demo-outcome-dialog"
import { StageMoveDialog, type StageMoveValue } from "@/components/stage-move-dialog"
import {
  CloseButton,
  Dialog,
  Dot,
  FIELD,
  FOCUS,
  formatCount,
  Icon,
  normalizeText,
  PATHS,
  Pending,
  type Person,
  POPOVER,
  SalesAvatar,
  SelectMenu,
} from "@/components/sales-ui"

// Misure, colori e disposizione del file di design (Main.dc.html), 1:1.
// In più, perché già c'erano: trascinamento tra stati, filtri Regione/Provincia/Non assegnate,
// giorni di prova e simbolo del gruppo.

export type PipelineItem = {
  id: string
  name: string
  owner: string | null
  province: string
  /** Attenzione: nei dati importati contiene spesso la via; la città è dentro address. */
  town: string
  address: string | null
  phone: string | null
  email: string | null
  stageId: string
  trialStartAt: Date | null
  trialDays: number | null
  recontactAt: Date | null
  /** Motivo di Non chiuso o Non valido. */
  lostReason: string | null
  /** Prossimo richiamo, ora italiana "YYYY-MM-DDTHH:mm". */
  followUpWall: string | null
  callbackContact: string | null
  groupId: string | null
  /** Sedi unite: quante sono (la card è della principale) */
  sedi?: number
  assignedTo: string | null
  lat: number | null
  lng: number | null
  /** Ultima Demo fissata (solo in Appuntamento) e quando è stata fissata. */
  demoWall?: string
  demoCreatedWall?: string
  /** Da quando è in No show. */
  noShowWall?: string
  /** Richiesta di demo fuori orario ancora da gestire: riquadro giallo (campanella). */
  request?: { id: number; start: string; minutes: number }
}

/** Vista Colonne o Mappa, ricordata tra una visita e l'altra (specifiche sezione 11). */
export const PIPE_VIEW_COOKIE = "crm_pipe_view"
type View = "board" | "map" | "history"
const VIEW_OPTIONS: { value: View; label: string; tab: string; icon: React.ReactNode }[] = [
  { value: "board", label: "Colonne", tab: "Colonne", icon: <Icon paths={["M4 4h6v16h-6z", "M14 4h6v10h-6z"]} size={20} /> },
  {
    value: "map",
    label: "Mappa territorio",
    tab: "Mappa",
    icon: <Icon paths={["M3 7l6 -3l6 3l6 -3v13l-6 3l-6 -3l-6 3v-13", "M9 4v13", "M15 7v13"]} size={20} />,
  },
  // Storico (Gabriele, 10/12/2026): orologio con la freccia che gira
  { value: "history", label: "Storico", tab: "Storico", icon: <Icon paths={["M12 8v4l2 2", "M3.05 11a9 9 0 1 1 .5 4m-.5 5v-5h5"]} size={20} /> },
]

// Ritorno dalla scheda: entro 4 ore la Pipeline torna dov'era (scorrimenti, filtri, ricerca, «mostra altre»)
const RETURN_KEY = "crm-return"
const RETURN_TTL = 4 * 3600_000
// Letto una volta sola: in sviluppo React esegue gli effetti due volte
let takenReturn: { at: number; value: ReturnState | null } | null = null
function takeReturn(): ReturnState | null {
  if (takenReturn && Date.now() - takenReturn.at < 2000) return takenReturn.value
  let value: ReturnState | null = null
  try {
    value = JSON.parse(localStorage.getItem(RETURN_KEY) ?? "null")
    localStorage.removeItem(RETURN_KEY)
  } catch {}
  if (value && Date.now() - value.t > RETURN_TTL) value = null
  takenReturn = { at: Date.now(), value }
  return value
}
type ReturnState = {
  t: number
  id: string
  x: number
  cols: Record<string, number>
  search: string
  filters: Filters
  limits: Record<string, number>
}

const UNASSIGNED = "__unassigned__"
const NO_STAGES = "none"
const PAGE_SIZE = 30
const MORE_SIZE = 50

type Filters = {
  hidden: string[]
  region: string
  province: string
  assignedTo: string
}

const EMPTY_FILTERS: Filters = { hidden: [], region: "", province: "", assignedTo: "" }

function readFilters(params: URLSearchParams): Filters {
  const stages = params.get("stages")
  const visible = stages ? stages.split(",") : null
  return {
    hidden: visible ? STAGES.filter((s) => !visible.includes(s.id)).map((s) => s.id) : [],
    region: params.get("region") ?? "",
    province: params.get("province") ?? "",
    assignedTo: params.get("assignedTo") ?? "",
  }
}

const digits = (value: string) => value.replace(/\D/g, "")
const CHIP = `inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold ${FOCUS}`
const chipColors = (on: boolean) =>
  on ? "bg-[#111111] text-white" : "bg-white text-[#222222] shadow-[inset_0_0_0_1px_#dddddd]"
const RING = "shadow-[inset_0_0_0_1px_#dddddd]"
// Strumenti della barra: icona nuda, il cerchio grigio chiaro compare solo al passaggio
const ICON_BTN = `relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#222222] transition-colors duration-150 hover:bg-[#f0f0f0] ${FOCUS}`
const ICON_COUNT =
  "absolute top-0.5 right-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#111111] px-1 text-[11px] font-semibold text-white tabular-nums shadow-[0_0_0_2px_#ffffff]"
const SECTION_LABEL = "text-[12px] font-semibold tracking-[0.4px] text-[#6a6a6a] uppercase"

// Viste come schede di testo: quella scelta nera con la riga sotto (Gabriele, 10/12/2026)
function ViewTabs({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  return (
    <div role="tablist" aria-label="Vista" className="flex items-center gap-7">
      {VIEW_OPTIONS.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={`relative cursor-pointer py-2 text-[17px] font-semibold whitespace-nowrap transition-colors duration-200 ${on ? "text-[#111111]" : "text-[#8a8a8a] hover:text-[#222222]"} ${FOCUS}`}
          >
            {o.tab}
            <span
              aria-hidden
              className={`absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#111111] transition-[opacity,transform] duration-200 ease-out ${on ? "scale-x-100 opacity-100" : "scale-x-50 opacity-0"}`}
            />
          </button>
        )
      })}
    </div>
  )
}

// Ricerca chiusa in un'icona come gli altri strumenti (Gabriele, 30/12/2026). Da 1440px il campo si allarga
// al posto dell'icona; sotto, dove non ci sta, scende in una riga sua. Con un testo dentro resta sempre aperta.
function SearchTool({
  value,
  onChange,
  placeholder,
  children,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  children?: ReactNode
}) {
  const [opened, setOpened] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const open = opened || value !== ""

  // Un clic altrove la richiude, solo se è vuota
  useEffect(() => {
    if (!opened || value !== "") return
    function onClick(e: MouseEvent) {
      const target = e.target as Node
      if (!fieldRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpened(false)
    }
    document.addEventListener("click", onClick)
    return () => document.removeEventListener("click", onClick)
  }, [opened, value])

  // flushSync: il fuoco va dato dentro il clic, altrimenti su iPhone la tastiera non si apre
  function show() {
    flushSync(() => setOpened(true))
    inputRef.current?.focus({ preventScroll: true })
  }
  function close() {
    flushSync(() => {
      setOpened(false)
      onChange("")
    })
    buttonRef.current?.focus({ preventScroll: true })
  }

  return (
    <>
      <div
        ref={fieldRef}
        inert={!open}
        className={`relative order-last min-w-0 basis-full transition-[width,height,margin] duration-[260ms] ease-[cubic-bezier(0.32,0.72,0,1)] min-[1440px]:order-none min-[1440px]:mt-0 min-[1440px]:h-[52px] min-[1440px]:shrink min-[1440px]:basis-auto ${open ? "mt-3 h-[52px] min-[1440px]:w-[440px]" : "mt-0 h-0 min-[1440px]:w-0"}`}
      >
        <label
          className={`flex h-full w-full min-w-0 items-center gap-3 overflow-hidden rounded-full bg-white pr-2 pl-5 text-[#6a6a6a] transition-[opacity,box-shadow] duration-200 ${RING} focus-within:shadow-[inset_0_0_0_1px_#bdbdbd] ${open ? "opacity-100" : "opacity-0"}`}
        >
          <Icon paths={PATHS.search} />
          <input
            ref={inputRef}
            type="search"
            value={value}
            onChange={(e) => {
              setOpened(true)
              onChange(e.target.value)
            }}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return
              e.preventDefault()
              close()
            }}
            placeholder={placeholder}
            aria-label="Cerca autoscuola, città o telefono"
            className="min-w-0 flex-1 bg-transparent px-0.5 py-px text-[15px] text-ellipsis text-[#222222] outline-none placeholder:text-[#9a9a9a] [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            type="button"
            onClick={close}
            aria-label="Chiudi la ricerca"
            title="Chiudi"
            className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#222222] transition-colors duration-150 hover:bg-[#f0f0f0] ${FOCUS}`}
          >
            <Icon paths={PATHS.x} size={16} />
          </button>
        </label>
        {children}
      </div>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (opened && value === "" ? close() : show())}
        aria-expanded={open}
        aria-label="Cerca"
        title="Cerca"
        className={`${ICON_BTN} ${open ? "bg-[#f0f0f0] min-[1440px]:invisible min-[1440px]:w-0" : ""} min-[1440px]:transition-[width,background-color] min-[1440px]:duration-[260ms] min-[1440px]:ease-[cubic-bezier(0.32,0.72,0,1)]`}
      >
        <Icon size={20} paths={PATHS.search} />
      </button>
    </>
  )
}

export function PipelineClient({
  autoscuole: initialAutoscuole,
  people,
  isAdmin,
  googleConnected,
  calendarColleagues,
  currentUserName,
  territories,
  initialView,
  bell,
  currentUserId,
}: {
  autoscuole: PipelineItem[]
  people: Person[]
  isAdmin: boolean
  googleConnected: boolean
  calendarColleagues: { id: string; name: string }[]
  currentUserName: string
  territories: MapTerritory[]
  initialView: View
  bell: BellItem[]
  currentUserId: string
}) {
  const searchParams = useSearchParams()
  const [view, setViewState] = useState<View>(initialView)
  const [mapLegend, setMapLegend] = useState(false)
  const [limits, setLimits] = useState<Record<string, number>>({})
  const [seen, setSeen] = useState<string | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const restoreRef = useRef<ReturnState | null>(null)

  function setView(next: View) {
    setViewState(next)
    setMapLegend(false)
    document.cookie = `${PIPE_VIEW_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
  }
  const [search, setSearch] = useState(() => searchParams.get("search") ?? "")
  const [filters, setFilters] = useState<Filters>(() => readFilters(searchParams))
  const [autoscuole, setAutoscuole] = useState(initialAutoscuole)
  const [loaded, setLoaded] = useState(initialAutoscuole)
  const [showFilters, setShowFilters] = useState(false)
  const [showLegend, setShowLegend] = useState(false)
  // Filtro dello Storico: chi ha fatto lo spostamento (i filtri cambiano con la vista, Gabriele 10/12/2026)
  const [historyUser, setHistoryUser] = useState("")
  const [mapHovered, setMapHovered] = useState<string | null>(null)
  const [newStage, setNewStage] = useState<string | null>(null)
  const [pendingMove, setPendingMove] = useState<{ id: string; name: string; stageId: string } | null>(null)
  const [isLostPending, startLostTransition] = useTransition()
  const [error, setError] = useState("")
  const filtersRef = useRef<HTMLDivElement>(null)

  // Dati nuovi dal server (es. dopo un cambio in un'altra pagina)
  if (loaded !== initialAutoscuole) {
    setLoaded(initialAutoscuole)
    setAutoscuole(initialAutoscuole)
  }

  // Filtri nell'indirizzo, senza rileggere le autoscuole dal server a ogni lettera
  useEffect(() => {
    const params = new URLSearchParams()
    if (search) params.set("search", search)
    if (filters.hidden.length > 0) {
      const visible = STAGES.filter((s) => !filters.hidden.includes(s.id)).map((s) => s.id)
      params.set("stages", visible.length > 0 ? visible.join(",") : NO_STAGES)
    }
    if (filters.region) params.set("region", filters.region)
    if (filters.province) params.set("province", filters.province)
    if (filters.assignedTo) params.set("assignedTo", filters.assignedTo)
    const qs = params.toString()
    const next = qs ? `/pipeline?${qs}` : "/pipeline"
    if (next !== window.location.pathname + window.location.search) window.history.replaceState(null, "", next)
  }, [search, filters])

  // Ritorno dalla scheda: filtri, ricerca e «mostra altre» subito, gli scorrimenti appena le colonne ci sono
  useEffect(() => {
    const saved = takeReturn()
    if (!saved) return
    restoreRef.current = saved
    /* eslint-disable react-hooks/set-state-in-effect -- localStorage esiste solo nel browser */
    setSearch(saved.search)
    setFilters(saved.filters)
    setLimits(saved.limits)
    setSeen(saved.id)
    setViewState("board")
    /* eslint-enable react-hooks/set-state-in-effect */
    const apply = () => {
      const p = restoreRef.current
      if (!p) return
      if (boardRef.current) boardRef.current.scrollLeft = p.x
      document.querySelectorAll<HTMLElement>("[data-col]").forEach((el) => {
        const top = p.cols[el.dataset.col!]
        if (top != null) el.scrollTop = top
      })
    }
    const timers = [setTimeout(apply, 0), setTimeout(apply, 60), setTimeout(apply, 250), setTimeout(() => setSeen(null), 1400)]
    return () => timers.forEach(clearTimeout)
  }, [])

  const rememberPosition = useCallback(
    (id: string) => {
      const cols: Record<string, number> = {}
      document.querySelectorAll<HTMLElement>("[data-col]").forEach((el) => (cols[el.dataset.col!] = el.scrollTop))
      const state: ReturnState = { t: Date.now(), id, x: boardRef.current?.scrollLeft ?? 0, cols, search, filters, limits }
      try {
        localStorage.setItem(RETURN_KEY, JSON.stringify(state))
      } catch {}
    },
    [search, filters, limits]
  )

  const showMore = useCallback(
    (stageId: string) => setLimits((l) => ({ ...l, [stageId]: (l[stageId] ?? PAGE_SIZE) + MORE_SIZE })),
    []
  )

  useEffect(() => {
    if (!showFilters) return
    function onPointerDown(e: PointerEvent) {
      if (!filtersRef.current?.contains(e.target as Node)) setShowFilters(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return
      setShowFilters(false)
      filtersRef.current?.querySelector<HTMLElement>("button")?.focus()
    }
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [showFilters])

  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people])
  const provinces = useMemo(() => [...new Set(autoscuole.map((a) => a.province))].sort(), [autoscuole])

  const index = useMemo(
    () =>
      new Map(
        autoscuole.map((a) => [
          a.id,
          {
            text: normalizeText(
              [a.name, a.owner, a.town, a.address, a.province, PROVINCE_NAMES[a.province]].filter(Boolean).join(" ")
            ),
            phone: digits(a.phone ?? ""),
          },
        ])
      ),
    [autoscuole]
  )

  const filtered = useMemo(() => {
    const query = normalizeText(search.trim())
    const queryDigits = /^[\d\s+()./-]+$/.test(query) ? digits(query) : ""
    const regionProvinces = filters.region ? (REGIONI_PROVINCE[filters.region] ?? []) : null
    const out: PipelineItem[] = []
    for (const a of autoscuole) {
      if (filters.hidden.includes(a.stageId)) continue
      if (regionProvinces && !regionProvinces.includes(a.province)) continue
      if (filters.province && a.province !== filters.province) continue
      if (filters.assignedTo === UNASSIGNED ? a.assignedTo : filters.assignedTo && a.assignedTo !== filters.assignedTo)
        continue
      if (query) {
        const entry = index.get(a.id)
        const found = entry?.text.includes(query) || (queryDigits !== "" && entry?.phone.includes(queryDigits))
        if (!found) continue
      }
      out.push(a)
    }
    return out
  }, [autoscuole, index, search, filters])

  const columns = useMemo(() => {
    const byStage = new Map<string, PipelineItem[]>(STAGES.map((s) => [s.id, []]))
    const now = wallFromInstant(new Date())
    for (const a of filtered) byStage.get(a.stageId)?.push(a)
    const noShowLate = (a: PipelineItem) => (a.noShowWall && noShowBadge(a.noShowWall, now).late ? 0 : 1)
    return STAGES.filter((s) => !filters.hidden.includes(s.id)).map((stage) => ({
      stage,
      // Da richiamare: prima i richiami in ritardo, poi i titolari, poi le receptionist
      items:
        stage.id === "da_richiamare"
          ? [...(byStage.get(stage.id) ?? [])].sort((a, b) => callbackRank(a, now) - callbackRank(b, now))
          : stage.id === "no_show"
            ? [...(byStage.get(stage.id) ?? [])].sort((a, b) => noShowLate(a) - noShowLate(b))
            : stage.id === "appuntamento"
              ? [...(byStage.get(stage.id) ?? [])].sort((a, b) => (a.request ? 0 : 1) - (b.request ? 0 : 1))
              : (byStage.get(stage.id) ?? []),
    }))
  }, [filtered, filters.hidden])

  // Bolle della mappa: le stesse autoscuole delle colonne
  const mapItems = useMemo<MapAutoscuola[]>(
    () =>
      view !== "map"
        ? []
        : filtered.map((a) => {
            const stage = getStage(a.stageId)
            const person = a.assignedTo ? peopleById.get(a.assignedTo) : undefined
            return {
              id: a.id,
              name: a.name,
              province: a.province,
              town: a.town,
              stageId: a.stageId,
              lat: a.lat,
              lng: a.lng,
              stageColor: stage.color,
              stageLabel: stage.label,
              pipelineValue: null,
              students: null,
              salesName: person?.name ?? null,
              salesId: person?.id ?? null,
              salesColor: person?.color ?? null,
            }
          }),
    [view, filtered, peopleById]
  )
  const mapTerritories = useMemo(
    () =>
      filters.assignedTo && filters.assignedTo !== UNASSIGNED
        ? territories.filter((t) => t.userId === filters.assignedTo)
        : territories,
    [territories, filters.assignedTo]
  )

  const closeMapLegend = useCallback(() => setMapLegend(false), [])
  const shown = columns.reduce((sum, c) => sum + c.items.length, 0)
  const filterCount =
    (filters.assignedTo ? 1 : 0) +
    (filters.hidden.length > 0 ? 1 : 0) +
    (filters.region ? 1 : 0) +
    (filters.province ? 1 : 0)
  const activeFilters = view === "history" ? (historyUser ? 1 : 0) : filterCount

  const applyStage = useCallback((id: string, stageId: string, value: StageMoveValue = {}) => {
    setAutoscuole((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a
        const next = { ...a, stageId }
        // Come sul server: la prova riparte da oggi, motivo e mese valgono solo nei loro stati
        if (stageId === "in_prova") Object.assign(next, { trialStartAt: new Date(), trialDays: value.trialDays ?? null })
        next.lostReason = value.lostReason ?? (stageId === "non_chiuso" || stageId === "non_valido" ? a.lostReason : null)
        if (value.recontactMonth != null) {
          const [y, m] = wallFromInstant(new Date()).split("-").map(Number)
          const year = value.recontactMonth + 1 > m ? y : y + 1
          next.recontactAt = new Date(Date.UTC(year, value.recontactMonth, 1))
        } else if (stageId !== "da_risentire") next.recontactAt = null
        return next
      })
    )
  }, [])

  const [demoDone, setDemoDone] = useState<PendingDemo | null>(null)

  async function handleDragEnd({ draggableId, destination, source }: DropResult) {
    if (!destination || destination.droppableId === source.droppableId) return
    const target = autoscuole.find((a) => a.id === draggableId)
    if (!target) return
    setError("")

    // Motivo, durata della prova, mese o prossimo richiamo: la card si sposta solo dopo la conferma
    if (
      STAGE_PROMPTS[destination.droppableId] ||
      destination.droppableId === "da_richiamare" ||
      destination.droppableId === "appuntamento"
    ) {
      setPendingMove({ id: target.id, name: target.name, stageId: destination.droppableId })
      return
    }

    applyStage(target.id, destination.droppableId)
    try {
      await updateAutoscuolaStage(target.id, destination.droppableId, { via: "pipeline" })
    } catch {
      setAutoscuole((prev) => prev.map((a) => (a.id === target.id ? target : a)))
      setError(`${target.name}: lo stato non è stato salvato. Riprova.`)
      return
    }
    // Demo fatta: subito la durata vera. Se non si riesce a leggerla, resta la domanda nella Home
    if (destination.droppableId === "post_demo") setDemoDone(await getDemoToClose(target.id).catch(() => null))
  }

  function handleConfirmMove(value: StageMoveValue) {
    if (!pendingMove) return
    const { id, name, stageId } = pendingMove
    startLostTransition(async () => {
      try {
        await updateAutoscuolaStage(id, stageId, { ...value, via: "pipeline" })
        applyStage(id, stageId, value)
      } catch {
        setError(`${name}: lo stato non è stato salvato. Riprova.`)
      }
      setPendingMove(null)
    })
  }

  function handleConfirmCallback(wall: string, contact: CallbackContact) {
    if (!pendingMove) return
    const { id, name } = pendingMove
    startLostTransition(async () => {
      try {
        await setCallback(id, wall, contact, "pipeline")
        applyStage(id, "da_richiamare")
        setAutoscuole((prev) =>
          prev.map((a) => (a.id === id ? { ...a, followUpWall: wall, callbackContact: contact } : a))
        )
      } catch {
        setError(`${name}: il richiamo non è stato salvato. Riprova.`)
      }
      setPendingMove(null)
    })
  }

  return (
    <div className="flex h-[calc(100dvh-3rem)] flex-col bg-white leading-[normal] text-[#222222] md:h-screen">
      <div className="flex shrink-0 flex-col gap-4 px-4 pt-7 pb-1 sm:px-7">
        {/* Barra (Gabriele, 10/12/2026): a sinistra titolo e viste, a destra ricerca, strumenti leggeri, «+» e Focus */}
        <div className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-4 min-[1120px]:items-start">
          <div className="flex min-w-0 items-center gap-8 min-[1120px]:h-[52px]">
            <h1 className="text-[28px] leading-none font-bold tracking-[-0.4px] text-[#111111]">Pipeline</h1>
            <ViewTabs value={view} onChange={setView} />
          </div>
          <div className="flex min-w-0 flex-1 basis-full flex-wrap items-center justify-end sm:gap-x-2 min-[1120px]:basis-0 min-[1440px]:flex-nowrap">
            <SearchTool
              value={search}
              onChange={setSearch}
              placeholder={
                view === "history"
                  ? "Cerca un'autoscuola nello storico"
                  : `Cerca tra ${formatCount(shown)} ${shown === 1 ? "autoscuola" : "autoscuole"}`
              }
            >
              {view === "map" && search.trim() !== "" && (
                <MapSearchResults autoscuole={mapItems} onHover={setMapHovered} />
              )}
            </SearchTool>
            <>
                <div ref={filtersRef} className="sm:relative">
                  <button
                    type="button"
                    onClick={() => setShowFilters((v) => !v)}
                    aria-haspopup="dialog"
                    aria-expanded={showFilters}
                    aria-label={activeFilters > 0 ? `Filtri, ${activeFilters} attivi` : "Filtri"}
                    title="Filtri"
                    className={`${ICON_BTN} ${showFilters ? "bg-[#f0f0f0]" : ""}`}
                  >
                    <Icon
                      size={20}
                      paths={["M4 4h16v2.2a2 2 0 0 1 -.6 1.4l-4.4 4.4v7l-6 2v-8.5l-4.5 -4.9a2 2 0 0 1 -.5 -1.3z"]}
                    />
                    {activeFilters > 0 && <span className={ICON_COUNT}>{activeFilters}</span>}
                  </button>
                  {showFilters && view === "history" && (
                    <HistoryFiltersPanel
                      people={people}
                      userId={historyUser}
                      onChange={setHistoryUser}
                      onClose={() => setShowFilters(false)}
                    />
                  )}
                  {showFilters && view !== "history" && (
                    <FiltersPanel
                      filters={filters}
                      provinces={provinces}
                      people={people}
                      isAdmin={isAdmin}
                      shown={shown}
                      active={filterCount > 0}
                      onChange={setFilters}
                      onClose={() => setShowFilters(false)}
                    />
                  )}
                </div>
                <button
                  type="button"
                  data-legend-toggle
                  aria-expanded={view === "map" ? mapLegend : undefined}
                  aria-label="Legenda"
                  title="Legenda"
                  onClick={() => {
                    setShowFilters(false)
                    if (view === "map") setMapLegend((v) => !v)
                    else setShowLegend(true)
                  }}
                  className={`${ICON_BTN} ${view === "map" && mapLegend ? "bg-[#f0f0f0]" : ""}`}
                >
                  <Icon size={20} paths={["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M12 9h.01", "M11 12h1v4h1"]} />
                </button>
            </>
            <NotificationBell
              items={bell}
              currentUserId={currentUserId}
              colleagues={calendarColleagues}
              currentUserName={currentUserName}
              googleConnected={googleConnected}
            />
            <button
              type="button"
              onClick={() => setNewStage(STAGES[0].id)}
              aria-label="Nuova opportunità"
              title="Nuova opportunità"
              className={`ml-1 flex h-[52px] w-[52px] sm:ml-2 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#111111] text-white transition-[background-color,transform] duration-150 hover:bg-[#2b2b2b] active:scale-[0.96] ${FOCUS}`}
            >
              <Icon paths={PATHS.plus} size={22} stroke={2.2} />
            </button>
            <Link
              href="/focus"
              className={`ml-1 flex h-[52px] shrink-0 items-center gap-2 rounded-full bg-[#3b3fb0] px-3 sm:ml-0 sm:px-[26px] text-[15px] font-semibold text-white no-underline transition-[background-color,transform] duration-150 hover:bg-[#32359a] active:scale-[0.97] ${FOCUS}`}
            >
              <Icon size={18} paths={["M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0", "M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0", "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"]} />
              Focus
            </Link>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-center text-[14px] font-medium text-[#c13515]">
            {error}
          </p>
        )}
      </div>

      {view === "history" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 sm:px-7">
          <PipelineHistory people={people} search={search} userId={historyUser} />
        </div>
      ) : view === "map" ? (
        <div className="min-h-0 flex-1 px-4 pt-5 pb-4 sm:px-7 sm:pb-7">
          <PipelineMap
            autoscuole={mapItems}
            territories={mapTerritories}
            isAdmin={isAdmin}
            legendOpen={mapLegend}
            hoveredId={mapHovered}
            setHoveredId={setMapHovered}
            onCloseLegend={closeMapLegend}
          />
        </div>
      ) : (
      <div ref={boardRef} className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-x-contain px-4 pt-5 sm:px-7">
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex h-full items-stretch gap-4">
            {columns.map(({ stage, items }) => (
              <Column
                key={stage.id}
                stage={stage}
                items={items}
                peopleById={peopleById}
                onAdd={setNewStage}
                limit={limits[stage.id] ?? PAGE_SIZE}
                onMore={showMore}
                onOpen={rememberPosition}
                seen={seen}
              />
            ))}
          </div>
        </DragDropContext>
      </div>
      )}

      {newStage && <NewOpportunity stageId={newStage} onClose={() => setNewStage(null)} />}
      {showLegend && <Legend onClose={() => setShowLegend(false)} />}
      {pendingMove?.stageId === "appuntamento" && (
        <MeetingDialog
          autoscuola={{
            id: pendingMove.id,
            name: pendingMove.name,
            email: autoscuole.find((a) => a.id === pendingMove.id)?.email ?? null,
          }}
          heading="Fissa l'appuntamento"
          initialPreset="demo"
          colleagues={calendarColleagues}
          currentUserName={currentUserName}
          googleConnected={googleConnected}
          callbackUrl="/pipeline"
          onCreated={(kind) => kind === "demo" && applyStage(pendingMove.id, "appuntamento")}
          onClose={() => setPendingMove(null)}
        />
      )}
      {pendingMove?.stageId === "da_richiamare" && (
        <CallbackDialog
          initialContact={
            autoscuole.find((a) => a.id === pendingMove.id)?.callbackContact === "receptionist" ? "receptionist" : "titolare"
          }
          isPending={isLostPending}
          onConfirm={handleConfirmCallback}
          onClose={() => setPendingMove(null)}
        />
      )}
      {demoDone && <DemoOutcomeDialog demo={demoDone} done onClose={() => setDemoDone(null)} />}
      {pendingMove && STAGE_PROMPTS[pendingMove.stageId] && (
        <StageMoveDialog
          prompt={STAGE_PROMPTS[pendingMove.stageId]!}
          autoscuolaName={pendingMove.name}
          isPending={isLostPending}
          onConfirm={handleConfirmMove}
          onClose={() => setPendingMove(null)}
        />
      )}
    </div>
  )
}

function FiltersPanel({
  filters,
  provinces,
  people,
  isAdmin,
  shown,
  active,
  onChange,
  onClose,
}: {
  filters: Filters
  provinces: string[]
  people: Person[]
  isAdmin: boolean
  shown: number
  active: boolean
  onChange: (filters: Filters) => void
  onClose: () => void
}) {
  const regions = Object.keys(REGIONI_PROVINCE).filter((r) => REGIONI_PROVINCE[r].some((p) => provinces.includes(p)))
  const visibleProvinces = filters.region
    ? provinces.filter((p) => REGIONI_PROVINCE[filters.region]?.includes(p))
    : provinces

  const salesChip = (value: string, label: string, person?: Person | null) => (
    <button
      key={value}
      type="button"
      aria-pressed={filters.assignedTo === value}
      onClick={() => onChange({ ...filters, assignedTo: value })}
      className={`${CHIP} ${chipColors(filters.assignedTo === value)}`}
    >
      {person && (
        <span className="-ml-1.5 flex rounded-full shadow-[0_0_0_1.5px_#ffffff]">
          <SalesAvatar person={person} size={20} />
        </span>
      )}
      {label}
    </button>
  )

  return (
    <div
      role="dialog"
      aria-label="Filtri"
      className={`fixed inset-x-4 bottom-4 z-40 flex max-h-[calc(100dvh-5rem)] flex-col gap-[18px] overflow-y-auto rounded-[28px] p-5 text-left duration-150 animate-in fade-in sm:absolute sm:inset-x-auto sm:top-full sm:bottom-auto sm:left-1/2 sm:mt-3 sm:max-h-[calc(100dvh-200px)] sm:w-[420px] sm:-translate-x-1/2 ${POPOVER}`}
    >
      {isAdmin && (
        <div className="flex flex-col gap-2.5">
          <span className={SECTION_LABEL}>Sales</span>
          <div className="flex flex-wrap gap-1.5">
            {salesChip("", "Tutti")}
            {people.map((p) => salesChip(p.id, p.name, p))}
            {salesChip(UNASSIGNED, "Non assegnate")}
          </div>
        </div>
      )}
      <div className="flex flex-col gap-2.5">
        <span className={SECTION_LABEL}>Stati da mostrare</span>
        <div className="flex flex-wrap gap-1.5">
          {STAGES.map((s) => {
            const on = !filters.hidden.includes(s.id)
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    ...filters,
                    hidden: on ? [...filters.hidden, s.id] : filters.hidden.filter((id) => id !== s.id),
                  })
                }
                className={`${CHIP} ${chipColors(on)}`}
              >
                {/* Il pallino nero di Cliente sparirebbe sul tasto nero */}
                <span className={`flex rounded-full ${on && s.id === "cliente" ? "shadow-[0_0_0_1.5px_#ffffff]" : ""}`}>
                  <Dot color={s.color} />
                </span>
                {s.label}
              </button>
            )
          })}
        </div>
      </div>
      <div className="flex flex-col gap-2.5">
        <span className={SECTION_LABEL}>Zona</span>
        <div className="grid grid-cols-2 gap-2">
          <SelectMenu
            label="Regione"
            side="up"
            value={filters.region}
            options={[{ value: "", label: "Tutte le regioni" }, ...regions.map((r) => ({ value: r, label: r }))]}
            onChange={(region) =>
              onChange({
                ...filters,
                region,
                province:
                  region && !REGIONI_PROVINCE[region]?.includes(filters.province) ? "" : filters.province,
              })
            }
          />
          <SelectMenu
            key={filters.region}
            label="Provincia"
            side="up"
            value={filters.province}
            options={[
              { value: "", label: "Tutte le province" },
              ...visibleProvinces
                .map((p) => ({ value: p, label: formatProvince(p) }))
                .sort((a, b) => a.label.localeCompare(b.label, "it")),
            ]}
            onChange={(province) => onChange({ ...filters, province })}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[#efefef] pt-3.5">
        <button
          type="button"
          onClick={() => onChange(EMPTY_FILTERS)}
          className={`h-10 cursor-pointer rounded-[8px] px-1 text-[14px] font-semibold text-[#6a6a6a] transition-colors duration-150 hover:text-[#111111] ${FOCUS}`}
        >
          Azzera filtri
        </button>
        <button
          type="button"
          onClick={onClose}
          className={`h-10 cursor-pointer rounded-full bg-[#111111] px-5 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#2b2b2b] ${FOCUS}`}
        >
          {active ? `Mostra ${formatCount(shown)} ${shown === 1 ? "autoscuola" : "autoscuole"}` : "Fatto"}
        </button>
      </div>
    </div>
  )
}

// Filtri dello Storico: solo chi ha fatto lo spostamento, gli stessi tasti del pannello della Pipeline
function HistoryFiltersPanel({
  people,
  userId,
  onChange,
  onClose,
}: {
  people: Person[]
  userId: string
  onChange: (userId: string) => void
  onClose: () => void
}) {
  const chip = (value: string, label: string, person?: Person) => (
    <button
      key={value}
      type="button"
      aria-pressed={userId === value}
      onClick={() => onChange(value)}
      className={`${CHIP} ${chipColors(userId === value)}`}
    >
      {person && (
        <span className="-ml-1.5 flex rounded-full shadow-[0_0_0_1.5px_#ffffff]">
          <SalesAvatar person={person} size={20} />
        </span>
      )}
      {label}
    </button>
  )
  return (
    <div
      role="dialog"
      aria-label="Filtri"
      className={`fixed inset-x-4 bottom-4 z-40 flex max-h-[calc(100dvh-5rem)] flex-col gap-[18px] overflow-y-auto rounded-[28px] p-5 text-left duration-150 animate-in fade-in sm:absolute sm:inset-x-auto sm:top-full sm:bottom-auto sm:left-1/2 sm:mt-3 sm:max-h-[calc(100dvh-200px)] sm:w-[420px] sm:-translate-x-1/2 ${POPOVER}`}
    >
      <div className="flex flex-col gap-2.5">
        <span className={SECTION_LABEL}>Chi ha fatto lo spostamento</span>
        <div className="flex flex-wrap gap-1.5">
          {chip("", "Tutto il team")}
          {people.map((p) => chip(p.id, p.name, p))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[#efefef] pt-3.5">
        <button
          type="button"
          onClick={() => onChange("")}
          className={`h-10 cursor-pointer rounded-[8px] px-1 text-[14px] font-semibold text-[#6a6a6a] transition-colors duration-150 hover:text-[#111111] ${FOCUS}`}
        >
          Azzera filtri
        </button>
        <button
          type="button"
          onClick={onClose}
          className={`h-10 cursor-pointer rounded-full bg-[#111111] px-5 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#2b2b2b] ${FOCUS}`}
        >
          Fatto
        </button>
      </div>
    </div>
  )
}

const Column = memo(function Column({
  stage,
  items,
  peopleById,
  onAdd,
  limit,
  onMore,
  onOpen,
  seen,
}: {
  stage: (typeof STAGES)[number]
  items: PipelineItem[]
  peopleById: Map<string, Person>
  onAdd: (stageId: string) => void
  limit: number
  onMore: (stageId: string) => void
  onOpen: (id: string) => void
  seen: string | null
}) {
  const rest = items.length - limit

  return (
    <section
      aria-label={stage.label}
      className="flex w-[300px] shrink-0 flex-col rounded-t-[18px] bg-[#f7f7f7]"
    >
      <header className="flex items-center gap-2 px-4 pt-4 pb-3">
        <Dot color={stage.color} />
        <h2 className="text-[14px] font-semibold text-[#222222]">{stage.label}</h2>
        <span className="text-[13px] font-medium text-[#6a6a6a]">{formatCount(items.length)}</span>
        <button
          type="button"
          onClick={() => onAdd(stage.id)}
          aria-label={`Aggiungi a ${stage.label}`}
          title={`Aggiungi a ${stage.label}`}
          className={`relative ml-auto flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#6a6a6a] transition-colors duration-[120ms] after:absolute after:-inset-1.5 hover:bg-[#ebebeb] hover:text-[#111111] ${FOCUS}`}
        >
          <Icon paths={PATHS.plus} size={16} />
        </button>
      </header>
      <Droppable droppableId={stage.id}>
        {(drop, dropState) => (
          <div
            ref={drop.innerRef}
            {...drop.droppableProps}
            data-col={stage.id}
            className={`kanban-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 pb-1.5 transition-colors duration-150 ${
              dropState.isDraggingOver ? "bg-[#efefef]" : ""
            }`}
          >
            {items.slice(0, limit).map((item, i) => (
              <Draggable key={item.id} draggableId={item.id} index={i}>
                {(drag, dragState) => (
                  <div
                    ref={drag.innerRef}
                    {...drag.draggableProps}
                    {...drag.dragHandleProps}
                    role={undefined}
                    tabIndex={-1}
                    className="shrink-0 pb-2.5"
                  >
                    <Card
                      item={item}
                      person={item.assignedTo ? peopleById.get(item.assignedTo) : null}
                      dragging={dragState.isDragging}
                      seen={seen === item.id}
                      onOpen={onOpen}
                    />
                  </div>
                )}
              </Draggable>
            ))}
            {drop.placeholder}
            {rest > 0 && (
              <button
                type="button"
                onClick={() => onMore(stage.id)}
                className={`mb-2.5 h-11 shrink-0 cursor-pointer rounded-full text-[13px] font-semibold text-[#6a6a6a] transition-colors duration-150 hover:bg-[#ebebeb] hover:text-[#111111] ${FOCUS}`}
              >
                Mostra altre ({formatCount(rest)})
              </button>
            )}
            {items.length === 0 && !dropState.isDraggingOver && (
              <p className="mt-2 px-2 py-5 text-center text-[13px] text-[#8a8a8a]">Nessuna autoscuola</p>
            )}
          </div>
        )}
      </Droppable>
    </section>
  )
})

const BADGE = "inline-flex h-6 items-center gap-1.5 self-start rounded-full px-2.5 text-[12px] font-semibold"
const TODAY = () => wallFromInstant(new Date()).slice(0, 10)

function TrialBadge({ start, days }: { start: Date; days: number | null }) {
  const left = trialDaysLeft(start, days)
  if (left > 5) {
    return (
      <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#7a5d0a]">
        <Icon paths={PATHS.clock} size={15} />
        {trialText(left)}
      </div>
    )
  }
  return (
    <span className={`${BADGE} ${left <= 0 ? "bg-[#fdecea] text-[#b3261e]" : "bg-[#fdf3d7] text-[#7a5d0a]"}`}>
      <Icon paths={PATHS.clock} size={15} />
      {trialText(left)}
    </span>
  )
}

function CallbackBadge({ wall }: { wall: string }) {
  const now = wallFromInstant(new Date())
  const late = callbackLateMinutes(wall, now) > 0
  return (
    <span className={`${BADGE} tabular-nums ${late ? "bg-[#e0301e] text-white" : "bg-[#f0f0f0] text-[#4a4a4a]"}`}>
      {callbackDueText(wall, now)}
    </span>
  )
}

const Card = memo(function Card({
  item,
  person,
  dragging,
  seen,
  onOpen,
}: {
  item: PipelineItem
  person: Person | null | undefined
  dragging: boolean
  seen: boolean
  onOpen: (id: string) => void
}) {
  const now = wallFromInstant(new Date())
  const appt = item.stageId === "appuntamento" && item.demoWall ? item.demoWall : null
  const followUp = appt && item.demoCreatedWall ? followUpBadge(appt, item.demoCreatedWall, now) : null
  const noShow = item.stageId === "no_show" && item.noShowWall ? noShowBadge(item.noShowWall, now) : null
  const late =
    !!noShow?.late ||
    (item.stageId === "da_richiamare" && !!item.followUpWall && callbackLateMinutes(item.followUpWall, now) > 0)
  // Tornando dalla scheda l'autoscuola aperta si evidenzia per un attimo (bordo del colore dello stato)
  const ring = dragging
    ? "shadow-[inset_0_0_0_1.5px_#111111]"
    : seen
      ? "pl-seen"
      : item.request
        ? ""
        : late
        ? "shadow-[inset_0_0_0_1.5px_#e0301e]"
        : "shadow-[inset_0_0_0_1px_#dddddd] hover:shadow-[inset_0_0_0_1px_#bdbdbd]"
  return (
    <Link
      href={`/autoscuola/${item.id}`}
      prefetch={false}
      draggable={false}
      onClick={() => onOpen(item.id)}
      style={
        seen
          ? { boxShadow: `inset 0 0 0 2px ${getStage(item.stageId).color}` }
          : item.request && !dragging
            ? { boxShadow: `inset 0 0 0 2px ${REQUEST_YELLOW}`, background: "#fffbea" }
            : undefined
      }
      className={`relative flex cursor-pointer flex-col gap-1.5 rounded-[18px] bg-white px-4 py-3.5 text-[#222222] transition-shadow duration-[400ms] ${ring} ${FOCUS}`}
    >
      <div className="text-[15px] leading-[1.3] font-semibold break-words text-[#111111]">
        {item.name}
        {item.groupId && (item.sedi ?? 1) > 1 && (
          <span className="ml-1.5 inline-flex items-center gap-1 align-[-2px] text-[13px] font-medium whitespace-nowrap text-[#6a6a6a]">
            <Icon paths={PATHS.building} size={15} />
            {item.sedi} sedi
          </span>
        )}
      </div>
      <div className="text-[13px] leading-[1.35] break-words text-[#6a6a6a]">
        {item.owner || `${item.town}, ${formatProvince(item.province)}`}
      </div>
      {item.stageId === "da_richiamare" && (
        <span
          className={`${BADGE} ${item.callbackContact === "receptionist" ? "bg-[#f0f0f0] text-[#4a4a4a]" : "bg-[#111111] text-white"}`}
        >
          {item.callbackContact === "receptionist" ? "Receptionist" : "Titolare"}
        </span>
      )}
      {item.stageId === "da_richiamare" && item.followUpWall && <CallbackBadge wall={item.followUpWall} />}
      {noShow && (
        <span className={`${BADGE} tabular-nums ${noShow.late ? "bg-[#e0301e] text-white" : "bg-[#fff1e6] text-[#a34a0b]"}`}>
          {noShow.text}
        </span>
      )}
      {item.request && (
        <span className={`${BADGE} tabular-nums whitespace-nowrap text-[#5c4300]`} style={{ background: "#fdeaa0" }} title="Da confermare dalla campanella">
          Richiesta {requestWhen(item.request.start)}
        </span>
      )}
      {appt && !item.request && <span className={`${BADGE} tabular-nums bg-[#e3f5ea] text-[#1f7a45]`}>{demoText(appt, now)}</span>}
      {followUp && (
        <span className={`${BADGE} tabular-nums ${followUp.late ? "bg-[#e0301e] text-white" : "bg-[#e3f5ea] text-[#1f7a45]"}`}>
          {followUp.text}
        </span>
      )}
      {item.stageId === "da_risentire" && item.recontactAt && (
        <span className={`${BADGE} bg-[#f1edff] text-[#5b3fc4]`}>Da risentire a {recontactLabel(item.recontactAt, TODAY())}</span>
      )}
      {(item.stageId === "non_chiuso" || item.stageId === "non_valido") && item.lostReason && (
        <span className="text-[13px] leading-[1.4] break-words text-[#6a6a6a] italic">
          {item.stageId === "non_valido" ? item.lostReason : `Motivo: ${item.lostReason}`}
        </span>
      )}
      {item.stageId === "in_prova" && item.trialStartAt && <TrialBadge start={item.trialStartAt} days={item.trialDays} />}
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span
          className={`flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-[#222222] ${item.phone ? "hover:underline" : ""}`}
          onClick={(e) => {
            if (!item.phone) return
            e.preventDefault()
            window.location.href = `tel:${item.phone.replace(/[^\d+]/g, "")}`
          }}
        >
          <Icon paths={PATHS.phone} size={15} />
          <span className="truncate">{item.phone || "Nessun numero"}</span>
        </span>
        <span title={person?.name ?? "Non assegnata"} className="flex shrink-0">
          <SalesAvatar person={person} size={26} />
          <span className="sr-only">{person?.name ?? "Non assegnata"}</span>
        </span>
      </div>
    </Link>
  )
})

function Field({
  label,
  required = false,
  className = "",
  ...input
}: { label: string; required?: boolean } & React.ComponentProps<"input">) {
  return (
    <label className={`flex min-w-0 flex-col gap-2 ${className}`}>
      <span className="text-[14px] font-semibold text-[#222222]">
        {label} {required && <span className="text-[#c13515]">*</span>}
      </span>
      <input {...input} required={required} className={FIELD} />
    </label>
  )
}

const STAGE_OPTIONS = STAGES.map((s) => ({ value: s.id as string, label: s.label, leading: <Dot color={s.color} /> }))

function NewOpportunity({ stageId, onClose }: { stageId: string; onClose: () => void }) {
  const router = useRouter()
  const titleId = useId()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const [form, setForm] = useState({
    name: "",
    owner: "",
    province: "",
    town: "",
    phone: "",
    email: "",
    stageId: getStage(stageId).id as string,
  })
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("")
    setForm((prev) => ({ ...prev, [key]: e.target.value }))
  }
  const valid = Boolean(form.name.trim() && form.province.trim() && form.town.trim())

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid || isPending) return
    const province = form.province.trim().toUpperCase()
    if (!PROVINCE_NAMES[province]) {
      setError("Provincia non riconosciuta: scrivi la sigla, per esempio RM.")
      return
    }
    startTransition(async () => {
      try {
        const id = await createAutoscuola({
          ...form,
          name: form.name.trim(),
          town: form.town.trim(),
          province,
        })
        router.push(`/autoscuola/${id}`)
        onClose()
      } catch {
        setError("L’autoscuola non è stata creata. Riprova.")
      }
    })
  }

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} className="w-[560px]">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.2px] text-[#111111]">
            Nuova opportunità
          </h2>
          <CloseButton onClick={onClose} disabled={isPending} />
        </div>
        <Field label="Nome autoscuola" required autoFocus value={form.name} onChange={set("name")} placeholder="Autoscuola XYZ" />
        <Field label="Titolare" value={form.owner} onChange={set("owner")} placeholder="Mario Rossi" />
        <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-3">
          <Field
            label="Provincia"
            required
            maxLength={2}
            autoCapitalize="characters"
            value={form.province}
            onChange={set("province")}
            placeholder="RM"
          />
          <Field label="Città" required value={form.town} onChange={set("town")} placeholder="Roma" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Telefono" type="tel" value={form.phone} onChange={set("phone")} placeholder="06 1234 5678" />
          <Field label="Email" type="email" value={form.email} onChange={set("email")} placeholder="info@autoscuola.it" />
        </div>
        <div className="relative flex flex-col gap-2">
          <span className="text-[14px] font-semibold text-[#222222]">Stato iniziale</span>
          <SelectMenu
            label="Stato iniziale"
            anchored={false}
            side="up"
            columns={2}
            value={form.stageId}
            options={STAGE_OPTIONS}
            onChange={(value) => setForm((prev) => ({ ...prev, stageId: value }))}
          />
        </div>
        {error && (
          <p role="alert" className="text-[14px] font-medium text-[#c13515]">
            {error}
          </p>
        )}
        <div className="mt-1 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className={`h-12 cursor-pointer rounded-full bg-white px-[22px] text-[15px] font-semibold text-[#222222] transition-colors duration-150 hover:bg-[#f0f0f0] disabled:cursor-default ${RING} ${FOCUS}`}
          >
            Annulla
          </button>
          <button
            type="submit"
            disabled={!valid || isPending}
            aria-busy={isPending}
            className={`h-12 rounded-full px-[22px] text-[15px] font-semibold text-white transition-colors duration-150 ${
              valid ? "cursor-pointer bg-[#111111] hover:bg-[#2b2b2b] disabled:cursor-default" : "cursor-default bg-[#d4d4d4]"
            } ${FOCUS}`}
          >
            <Pending show={isPending}>Crea opportunità</Pending>
          </button>
        </div>
      </form>
    </Dialog>
  )
}

// Ordine delle chiamate della Legenda (Main.dc.html, prio)
const CALL_ORDER = [
  ["appuntamento", "Follow up, conferma appuntamento"],
  ["post_demo", "Post demo"],
  ["no_show", "No show"],
  ["da_richiamare", "Da richiamare con il titolare"],
  ["da_richiamare", "Da richiamare con la receptionist"],
] as const

function Legend({ onClose }: { onClose: () => void }) {
  const titleId = useId()
  const numbered = STAGES.map((s, i) => ({ ...s, n: i + 1 }))
  const groups = [
    { title: "Stati attivi", stages: numbered.filter((s) => s.group === "attivi") },
    { title: "Stati di attesa e di uscita", stages: numbered.filter((s) => s.group === "uscita") },
  ]
  // Tutta visibile senza scorrere (Gabriele): più larga, tre colonne e testo più piccolo
  return (
    <Dialog labelledBy={titleId} onClose={onClose} className="w-[980px]">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 id={titleId} className="text-[20px] font-bold tracking-[-0.2px] text-[#111111]">
            Legenda degli stati
          </h2>
          <p className="mt-0.5 text-[13px] text-[#6a6a6a]">Cosa significa ogni colonna della pipeline e in che ordine chiamare.</p>
        </div>
        <CloseButton onClick={onClose} />
      </div>
      <div className="mt-4 flex flex-col gap-2 rounded-[16px] bg-[#f7f7f7] px-4 py-3">
        <span className="text-[11px] font-semibold tracking-[0.4px] text-[#6a6a6a] uppercase">Ordine delle chiamate</span>
        <ol className="flex flex-wrap gap-2">
          {CALL_ORDER.map(([id, label], i) => (
            <li
              key={label}
              className="inline-flex h-[30px] items-center gap-2 rounded-full bg-white pr-3 pl-1 text-[13px] font-semibold text-[#111111] shadow-[inset_0_0_0_1px_#e3e3e3]"
            >
              <span className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#111111] text-[11px] text-white">
                {i + 1}
              </span>
              <Dot color={getStage(id).color} size={8} />
              {label}
            </li>
          ))}
        </ol>
      </div>
      {groups.map((g) => (
        <div key={g.title}>
          <h3 className="mt-4 mb-0.5 text-[11px] font-semibold tracking-[0.4px] text-[#6a6a6a] uppercase">{g.title}</h3>
          <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
            {g.stages.map((s) => (
              <div key={s.id} className="flex gap-2.5 border-b border-[#f0f0f0] py-2">
                <span className="mt-[4px] flex self-start">
                  <Dot color={s.color} size={9} />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[14px] font-semibold text-[#111111]">
                    {s.n}. {s.label}
                  </span>
                  <span className="text-[12.5px] leading-[1.4] text-[#6a6a6a]">{STAGE_DESCRIPTIONS[s.id]}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </Dialog>
  )
}
