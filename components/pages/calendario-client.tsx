"use client"

import { useState, useCallback, useRef, useEffect, useSyncExternalStore, useTransition } from "react"
import { Video, ExternalLink, X, Users, Clock, Trash2, Pencil, Search, Building, Phone } from "lucide-react"
import Link from "next/link"
import { getCalendarEvents, getCalendarEventsForUser, createCalendarEvent, updateCalendarEvent, deleteCalendarEvent, rsvpCalendarEvent } from "@/lib/actions/calendar"
import { searchAutoscuole, setFollowUp } from "@/lib/actions/autoscuole"
import { EVENT_PRESETS } from "@/lib/constants"
import { DateTimePicker } from "@/components/date-time-picker"
import { CalendarSkeleton } from "@/components/skeletons"
import {
  addDays,
  CalendarViewTabs,
  DRAFT_ID,
  MonthGrid,
  OWN_COLOR,
  parseEventDate,
  rangeLabel,
  shiftAnchor,
  visibleDays,
  WeekGrid,
  type CalItem,
} from "@/components/pages/calendario-grid"
import type { EventPresetId } from "@/lib/constants"

// Intestazione, barra e colonna «Calendari»: misure e colori di calendario-calcolatore.dc.html, 1:1.
const RING = "shadow-[inset_0_0_0_1px_#dddddd]"
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
const NAV_BUTTON = `flex h-10 cursor-pointer items-center justify-center rounded-full bg-white text-[#222222] transition-colors duration-150 hover:bg-[#f7f7f7] active:bg-[#ebebeb] ${RING} ${FOCUS}`
const noSubscription = () => () => {}

function Icon({ path, size = 18, strokeWidth = 1.9 }: { path: string; size?: number; strokeWidth?: number }) {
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
    >
      <path d={path} />
    </svg>
  )
}

function CalendarToggle({
  name,
  color,
  on,
  loading = false,
  onToggle,
}: {
  name: string
  color: string
  on: boolean
  loading?: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-busy={loading}
      disabled={loading}
      onClick={onToggle}
      className={`flex h-11 w-full cursor-pointer items-center gap-3 rounded-[12px] px-2 text-left text-[14px] font-medium text-[#222222] transition-colors duration-150 enabled:hover:bg-[#f7f7f7] enabled:active:bg-[#ebebeb] disabled:cursor-default max-md:w-auto max-md:shrink-0 ${FOCUS}`}
    >
      <span
        aria-hidden="true"
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] text-white transition-colors duration-150 ${loading ? "animate-pulse" : ""}`}
        style={on ? { background: color } : { background: "#ffffff", boxShadow: `inset 0 0 0 1.5px ${color}` }}
      >
        <Icon path="M5 12l5 5l10 -10" size={12} strokeWidth={3} />
      </span>
      <span className="min-w-0 flex-1 truncate">{name}</span>
    </button>
  )
}

type CalendarEvent = {
  id: string
  title: string
  start: string
  end: string
  allDay: boolean
  meetLink: string | null
  htmlLink: string | null
  attendees: { email: string; name: string | null; status: string | null; self: boolean }[]
  description: string | null
  autoscuola: { id: string; name: string; phone: string | null } | null
}

type DraftEvent = {
  start: string
  end: string
  title: string
}

type AutoscuolaResult = {
  id: string
  name: string
  town: string
  province: string
  email: string | null
}

type SalesEvent = { id: string; title: string; start: string; end: string; allDay: boolean }

type SalesUser = { id: string; name: string; color: string | null }

export function CalendarioClient({
  initialEvents,
  userEmail,
  salesUsers = [],
  currentUser,
}: {
  initialEvents: CalendarEvent[]
  userEmail: string
  salesUsers?: SalesUser[]
  currentUser?: { name: string }
}) {
  const [events, setEvents] = useState<CalendarEvent[]>(initialEvents)
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null)
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null)
  const [detailDragOffset, setDetailDragOffset] = useState<{ x: number; y: number } | null>(null)
  const [detailEditMode, setDetailEditMode] = useState(false)
  const [editTitle, setEditTitle] = useState("")
  const [editStart, setEditStart] = useState("")
  const [editEnd, setEditEnd] = useState("")
  const [editGuests, setEditGuests] = useState<string[]>([])
  const [editGuestInput, setEditGuestInput] = useState("")
  const [editDescription, setEditDescription] = useState("")
  const [isSavingEdit, startSavingEdit] = useTransition()
  const isDraggingDetail = useRef(false)
  const detailPopoverRef = useRef<HTMLDivElement>(null)
  // Draft state
  const [draft, setDraft] = useState<DraftEvent | null>(null)
  const [draftPopoverPos, setDraftPopoverPos] = useState<{ top: number; left: number } | null>(null)
  const [draftTitle, setDraftTitle] = useState("")
  const [draftGuests, setDraftGuests] = useState<string[]>([])
  const [draftGuestInput, setDraftGuestInput] = useState("")
  const [draftMeetLink, setDraftMeetLink] = useState(true)
  const [draftNotes, setDraftNotes] = useState("")
  const [isPending, startTransition] = useTransition()
  const draftTitleRef = useRef<HTMLInputElement>(null)
  const draftPopoverRef = useRef<HTMLDivElement>(null)

  // Owner of draft event (null = self, userId = another user)
  const [draftForUser, setDraftForUser] = useState<string | null>(null)

  // Preset state
  const [draftPreset, setDraftPreset] = useState<EventPresetId>("custom")

  // Autoscuola combobox state (free text + optional record selection)
  const [draftAutoscuolaText, setDraftAutoscuolaText] = useState("")
  const [draftAutoscuola, setDraftAutoscuola] = useState<AutoscuolaResult | null>(null)
  const [autoscuolaResults, setAutoscuolaResults] = useState<AutoscuolaResult[]>([])
  const [showAutoscuolaDropdown, setShowAutoscuolaDropdown] = useState(false)
  const autoscuolaSearchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const autoscuolaDropdownRef = useRef<HTMLDivElement>(null)

  // RSVP state
  const [isRsvpPending, startRsvpTransition] = useTransition()

  // Calendar visibility
  const [showMyCalendar, setShowMyCalendar] = useState(true)
  // Sales overlay
  const [activeSales, setActiveSales] = useState<Set<string>>(new Set())
  const [salesEvents, setSalesEvents] = useState<Record<string, SalesEvent[]>>({})
  const [loadingSales, setLoadingSales] = useState<Set<string>>(new Set())
  const currentDateRange = useRef<{ start: string; end: string } | null>(null)

  // "Nuovo evento" button menu
  const [showNewEventMenu, setShowNewEventMenu] = useState(false)
  const newEventBtnRef = useRef<HTMLDivElement>(null)

  // Vista e periodo. La griglia usa il fuso del browser: si disegna solo dopo il caricamento,
  // così non può essere diversa da quella del server.
  const mounted = useSyncExternalStore(noSubscription, () => true, () => false)
  const [view, setView] = useState(0)
  const [anchor, setAnchor] = useState(() => new Date())
  const [now, setNow] = useState(() => new Date())
  const days = visibleDays(view, anchor)
  const rangeStart = days[0].toISOString()
  const rangeEnd = addDays(days[days.length - 1], 1).toISOString()

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])

  // Drag state for popover
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null)
  const isDraggingPopover = useRef(false)

  const clearDraft = useCallback(() => {
    setDraft(null)
    setDraftPopoverPos(null)
    setDraftTitle("")
    setDraftForUser(null)
    setDraftGuests([])
    setDraftGuestInput("")
    setDraftMeetLink(true)
    setDraftNotes("")
    setDragOffset(null)
    setDraftPreset("custom")
    setDraftAutoscuolaText("")
    setDraftAutoscuola(null)
    setAutoscuolaResults([])
    setShowAutoscuolaDropdown(false)
  }, [])

  // Position the draft popover next to the draft event element
  const POPOVER_W = 400
  // Altezza del modulo più lungo (evento personalizzato)
  const POPOVER_H = 770
  const POPOVER_GAP = 12
  const updateDraftPopoverPos = useCallback(() => {
    const el = document.querySelector(`[data-event-id="${DRAFT_ID}"]`) as HTMLElement | null
    if (!el) {
      // Bozza fuori dagli orari mostrati: il modulo si apre al centro
      setDraftPopoverPos({
        top: Math.max(8, Math.min(window.innerHeight * 0.1, window.innerHeight - POPOVER_H - 8)),
        left: Math.max(8, (window.innerWidth - POPOVER_W) / 2),
      })
      setDragOffset(null)
      return
    }
    const rect = el.getBoundingClientRect()

    // Try right side first; if not enough space, go left
    const spaceRight = window.innerWidth - rect.right - POPOVER_GAP
    const spaceLeft = rect.left - POPOVER_GAP

    let left: number
    if (spaceRight >= POPOVER_W) {
      left = rect.right + POPOVER_GAP
    } else if (spaceLeft >= POPOVER_W) {
      left = rect.left - POPOVER_W - POPOVER_GAP
    } else {
      // Fallback: center on screen
      left = Math.max(8, (window.innerWidth - POPOVER_W) / 2)
    }

    // Clamp top so popover always has room — prefer aligning to event top,
    // but slide up so that the buttons at the bottom stay on screen
    const maxTop = Math.max(8, Math.min(window.innerHeight * 0.2, window.innerHeight - POPOVER_H - 8))
    setDraftPopoverPos({
      top: Math.min(Math.max(8, rect.top), maxTop),
      left,
    })
    setDragOffset(null)
  }, [])

  // Click outside to dismiss draft popover
  useEffect(() => {
    if (!draft) return
    function handleClick(e: MouseEvent) {
      const popover = draftPopoverRef.current
      // If clicking inside popover, ignore
      if (popover && popover.contains(e.target as Node)) return
      // If clicking the draft event itself (drag/resize), ignore
      if ((e.target as HTMLElement).closest(`[data-event-id="${DRAFT_ID}"]`)) return
      // Dismiss draft
      clearDraft()
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") clearDraft()
    }
    document.addEventListener("mousedown", handleClick)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handleClick)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [draft, clearDraft])

  // Focus title input when draft popover appears
  useEffect(() => {
    if (draft && draftPopoverPos) {
      setTimeout(() => draftTitleRef.current?.focus(), 50)
    }
  }, [draft, draftPopoverPos])

  // Autoscuola search debounce — only search when no record is selected (free text mode)
  useEffect(() => {
    if (autoscuolaSearchTimeout.current) clearTimeout(autoscuolaSearchTimeout.current)
    if (draftAutoscuola || draftAutoscuolaText.length < 2) {
      setAutoscuolaResults([])
      setShowAutoscuolaDropdown(false)
      return
    }
    autoscuolaSearchTimeout.current = setTimeout(async () => {
      const results = await searchAutoscuole(draftAutoscuolaText)
      setAutoscuolaResults(results)
      setShowAutoscuolaDropdown(results.length > 0)
    }, 300)
    return () => {
      if (autoscuolaSearchTimeout.current) clearTimeout(autoscuolaSearchTimeout.current)
    }
  }, [draftAutoscuolaText, draftAutoscuola])

  // Close new event menu on outside click
  useEffect(() => {
    if (!showNewEventMenu) return
    function handleClick(e: MouseEvent) {
      if (newEventBtnRef.current && !newEventBtnRef.current.contains(e.target as Node)) {
        setShowNewEventMenu(false)
      }
    }
    document.addEventListener("mousedown", handleClick)
    return () => document.removeEventListener("mousedown", handleClick)
  }, [showNewEventMenu])

  // Close autoscuola dropdown on outside click
  useEffect(() => {
    if (!showAutoscuolaDropdown) return
    function handleClick(e: MouseEvent) {
      if (autoscuolaDropdownRef.current && !autoscuolaDropdownRef.current.contains(e.target as Node)) {
        setShowAutoscuolaDropdown(false)
      }
    }
    document.addEventListener("mousedown", handleClick)
    return () => document.removeEventListener("mousedown", handleClick)
  }, [showAutoscuolaDropdown])

  // Compute auto-generated title for non-custom presets
  const computedTitle = (() => {
    if (draftPreset === "custom") return null
    const preset = EVENT_PRESETS.find((p) => p.id === draftPreset)!
    return preset.titleTemplate.replace("{autoscuola}", draftAutoscuolaText.trim())
  })()

  // Helper: apply preset to draft
  const applyPreset = useCallback((presetId: EventPresetId, currentDraft: DraftEvent | null) => {
    const preset = EVENT_PRESETS.find((p) => p.id === presetId)!
    setDraftPreset(presetId)
    setDraftMeetLink(preset.meet)

    // Update duration — don't reposition popover (preserve user's drag)
    if (currentDraft) {
      const newEnd = new Date(new Date(currentDraft.start).getTime() + preset.duration * 60 * 1000).toISOString()
      setDraft({ ...currentDraft, end: newEnd })
    }
  }, [])

  // Handle autoscuola selection from dropdown
  const handleSelectAutoscuola = useCallback((result: AutoscuolaResult) => {
    setDraftAutoscuola(result)
    setDraftAutoscuolaText(result.name)
    setAutoscuolaResults([])
    setShowAutoscuolaDropdown(false)

    // Add email to guests if present and not already there
    if (result.email && !draftGuests.includes(result.email)) {
      setDraftGuests((prev) => [...prev, result.email!])
    }
  }, [draftGuests])

  // Handle free text change in autoscuola field — clears record selection
  const handleAutoscuolaTextChange = useCallback((text: string) => {
    // If user edits text after selecting a record, clear the selection
    if (draftAutoscuola && text !== draftAutoscuola.name) {
      // Remove the autoscuola's email from guests
      if (draftAutoscuola.email) {
        setDraftGuests((prev) => prev.filter((g) => g !== draftAutoscuola.email))
      }
      setDraftAutoscuola(null)
    }
    setDraftAutoscuolaText(text)
  }, [draftAutoscuola])

  // Create a new draft from the "Nuovo evento" button with a specific preset
  const createDraftWithPreset = useCallback((presetId: EventPresetId) => {
    clearDraft()
    setSelectedEvent(null)
    setPopoverPos(null)
    setShowNewEventMenu(false)

    const preset = EVENT_PRESETS.find((p) => p.id === presetId)!
    const now = new Date()
    now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0)
    const end = new Date(now.getTime() + preset.duration * 60 * 1000)

    setAnchor(now)
    setDraft({
      start: now.toISOString(),
      end: end.toISOString(),
      title: "(Senza titolo)",
    })
    setDraftTitle("")
    setDraftPreset(presetId)
    setDraftMeetLink(preset.meet)
    setTimeout(() => {
      document.querySelector(`[data-event-id="${DRAFT_ID}"]`)?.scrollIntoView({ block: "center", inline: "nearest" })
      updateDraftPopoverPos()
    }, 120)
  }, [clearDraft, updateDraftPopoverPos])

  const isCurrentRange = useCallback(
    (start: string, end: string) => currentDateRange.current?.start === start && currentDateRange.current?.end === end,
    []
  )

  const refreshEvents = useCallback(async () => {
    const range = currentDateRange.current
    if (!range) return
    const fetched = await getCalendarEvents(range.start, range.end)
    // Nel frattempo si è passati a un altro periodo: questa risposta non serve più
    if (isCurrentRange(range.start, range.end)) setEvents(fetched)
  }, [isCurrentRange])

  const fetchSalesEvents = useCallback(async (salesIds: Set<string>, start: string, end: string) => {
    const newSalesEvents: Record<string, SalesEvent[]> = {}
    await Promise.all(
      Array.from(salesIds).map(async (userId) => {
        setLoadingSales((prev) => new Set(prev).add(userId))
        try {
          newSalesEvents[userId] = await getCalendarEventsForUser(userId, start, end)
        } catch {
          newSalesEvents[userId] = []
        }
        setLoadingSales((prev) => { const next = new Set(prev); next.delete(userId); return next })
      })
    )
    if (isCurrentRange(start, end)) setSalesEvents((prev) => ({ ...prev, ...newSalesEvents }))
  }, [isCurrentRange])

  // A ogni cambio di periodo si ricaricano il proprio calendario e quelli dei colleghi accesi
  const activeSalesRef = useRef(activeSales)
  useEffect(() => {
    activeSalesRef.current = activeSales
  }, [activeSales])
  useEffect(() => {
    currentDateRange.current = { start: rangeStart, end: rangeEnd }
    void refreshEvents()
    if (activeSalesRef.current.size > 0) void fetchSalesEvents(activeSalesRef.current, rangeStart, rangeEnd)
  }, [rangeStart, rangeEnd, refreshEvents, fetchSalesEvents])

  function toggleSales(userId: string) {
    const next = new Set(activeSales)
    if (!next.delete(userId)) {
      next.add(userId)
      void fetchSalesEvents(new Set([userId]), rangeStart, rangeEnd)
    }
    setActiveSales(next)
  }

  const DETAIL_W = 340
  const handleEventClick = useCallback((id: string, el: HTMLElement) => {
    // Close any draft
    clearDraft()

    const rect = el.getBoundingClientRect()
    const event = events.find((e) => e.id === id)
    if (event) {
      // Smart left/right positioning
      const spaceRight = window.innerWidth - rect.right - POPOVER_GAP
      const spaceLeft = rect.left - POPOVER_GAP
      let left: number
      if (spaceRight >= DETAIL_W) {
        left = rect.right + POPOVER_GAP
      } else if (spaceLeft >= DETAIL_W) {
        left = rect.left - DETAIL_W - POPOVER_GAP
      } else {
        left = Math.max(8, (window.innerWidth - DETAIL_W) / 2)
      }

      setSelectedEvent(event)
      setPopoverPos({ top: rect.top, left })
      setDetailDragOffset(null)
      setDetailEditMode(false)
      setEditTitle(event.title)
      setEditStart(event.start)
      setEditEnd(event.end)
      setEditGuests(event.attendees.map((a) => a.email))
      setEditGuestInput("")
      setEditDescription(event.description ?? "")
    }
  }, [events, clearDraft])

  const closePopover = useCallback(() => {
    setSelectedEvent(null)
    setPopoverPos(null)
    setDetailDragOffset(null)
    setDetailEditMode(false)
  }, [])

  // Click outside to dismiss detail popover
  useEffect(() => {
    if (!selectedEvent) return
    function handleClick(e: MouseEvent) {
      const popover = detailPopoverRef.current
      if (popover && popover.contains(e.target as Node)) return
      // In edit mode, also ignore clicks on the event block itself (drag/resize handles)
      if (detailEditMode && selectedEvent) {
        if ((e.target as HTMLElement).closest(`[data-event-id="${selectedEvent.id}"]`)) return
      }
      closePopover()
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closePopover()
    }
    document.addEventListener("mousedown", handleClick)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handleClick)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [selectedEvent, detailEditMode, closePopover])

  // Click or drag on a slot -> create draft (only when no draft is open)
  const handleSelect = useCallback((start: Date, selectedEnd: Date) => {
    // Close any existing event popover
    setSelectedEvent(null)
    setPopoverPos(null)

    // If click (not drag) in the week grid, default to 1 hour
    let end = selectedEnd
    if (end.getTime() - start.getTime() <= 15 * 60 * 1000) {
      end = new Date(start.getTime() + 60 * 60 * 1000)
    }

    setDraft({
      start: start.toISOString(),
      end: end.toISOString(),
      title: "(Senza titolo)",
    })
    setDraftTitle("")
    setDraftPreset("custom")
    setDraftAutoscuolaText("")
    setDraftAutoscuola(null)

    // Pre-set owner: if exactly one other calendar is active (and mine is off), default to them
    if (activeSales.size === 1 && !showMyCalendar) {
      setDraftForUser(Array.from(activeSales)[0])
    } else {
      setDraftForUser(null)
    }

    // Wait for draft event to render, then position popover
    setTimeout(updateDraftPopoverPos, 80)
  }, [updateDraftPopoverPos, activeSales, showMyCalendar])

  // Draft event drag/resize -> update draft times
  const handleEventChange = useCallback((id: string, start: Date, end: Date) => {
    if (id === DRAFT_ID) {
      setDraft((prev) => prev ? { ...prev, start: start.toISOString(), end: end.toISOString() } : null)
    } else if (detailEditMode && id === selectedEvent?.id) {
      // Update edit state when dragging/resizing existing event in edit mode
      setEditStart(start.toISOString())
      setEditEnd(end.toISOString())
    }
  }, [detailEditMode, selectedEvent?.id])

  const handleEventChangeEnd = useCallback(() => {
    if (draft) setTimeout(updateDraftPopoverPos, 30)
  }, [draft, updateDraftPopoverPos])

  // Create event from draft popover
  const handleDraftSubmit = useCallback(() => {
    if (!draft) return
    const title = draftPreset !== "custom"
      ? (computedTitle?.trim() || "Nuovo evento")
      : (draftTitle.trim() || "Nuovo evento")

    startTransition(async () => {
      try {
        if (draftPreset === "follow_up" && draftAutoscuola) {
          // Follow-up → Google Task + set followUpAt on autoscuola
          await setFollowUp(draftAutoscuola.id, new Date(draft.start).toISOString())
          clearDraft()
          refreshEvents()
          return
        }

        await createCalendarEvent({
          title,
          description: draftNotes || undefined,
          startDateTime: new Date(draft.start).toISOString(),
          endDateTime: new Date(draft.end).toISOString(),
          guests: draftGuests,
          addMeetLink: draftMeetLink,
          autoscuolaId: draftAutoscuola?.id,
          forUserId: draftForUser ?? undefined,
        })
        clearDraft()
        refreshEvents()
        // Refresh the target user's events if creating for someone else
        if (draftForUser && currentDateRange.current) {
          fetchSalesEvents(new Set([draftForUser]), currentDateRange.current.start, currentDateRange.current.end)
        }
      } catch {
        // ignore
      }
    })
  }, [draft, draftPreset, computedTitle, draftTitle, draftNotes, draftGuests, draftMeetLink, draftAutoscuola, draftForUser, refreshEvents, clearDraft, fetchSalesEvents])

  // RSVP handler
  const handleRsvp = useCallback((eventId: string, status: "accepted" | "declined" | "tentative") => {
    startRsvpTransition(async () => {
      await rsvpCalendarEvent(eventId, status)
      refreshEvents()
    })
  }, [refreshEvents])

  // Eventi da mostrare: i propri, la bozza e i calendari accesi dei colleghi
  const items: CalItem[] = [
    ...(showMyCalendar ? events.filter((e) => !e.allDay) : []).map((e): CalItem => {
      const isBeingEdited = detailEditMode && selectedEvent?.id === e.id
      return {
        id: e.id,
        title: isBeingEdited ? editTitle : e.title,
        start: parseEventDate(isBeingEdited ? editStart : e.start),
        end: parseEventDate(isBeingEdited ? editEnd : e.end),
        allDay: false,
        tone: isBeingEdited ? "draft" : e.meetLink ? "meet" : "own",
        editable: isBeingEdited,
        clickable: !isBeingEdited,
      }
    }),
    ...(draft ? [{
      id: DRAFT_ID,
      title: (draftPreset !== "custom" ? computedTitle : draftTitle) || "(Senza titolo)",
      start: new Date(draft.start),
      end: new Date(draft.end),
      allDay: false,
      tone: "draft" as const,
      editable: true,
    }] : []),
    ...salesUsers.filter((user) => activeSales.has(user.id)).flatMap((user) =>
      (salesEvents[user.id] ?? []).map((e): CalItem => ({
        id: e.id,
        title: `${user.name.split(" ")[0]} · ${e.title}`,
        start: parseEventDate(e.start),
        end: parseEventDate(e.end),
        allDay: e.allDay,
        tone: "colleague",
        color: user.color ?? "#929292",
      }))
    ),
  ]

  // Determine RSVP state for current user on selected event
  const selfAttendee = selectedEvent?.attendees.find((a) => a.self)
  const isOrganizer = selectedEvent ? !selfAttendee || (selfAttendee.self && selectedEvent.attendees.length <= 1) : false
  const showRsvp = selectedEvent && selfAttendee && !isOrganizer && !detailEditMode

  if (!mounted) return <CalendarSkeleton />

  const period = view === 0 ? "Settimana" : "Mese"
  const periodGender = view === 0 ? "a" : "o"
  const grid = {
    days,
    now,
    items,
    selectable: !draft,
    onSelect: handleSelect,
    onItemClick: handleEventClick,
    onItemChange: handleEventChange,
    onItemChangeEnd: handleEventChangeEnd,
  }

  return (
    <div className="flex h-[calc(100dvh-3rem)] flex-col leading-[normal] text-[#222222] md:h-dvh">
      <div className="flex flex-wrap items-center gap-4 px-7 pt-7 pb-5">
        <div className="min-w-[220px] flex-1">
          <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Calendario</h1>
          <p className="mt-1 text-[15px] text-[#6a6a6a]">I tuoi appuntamenti e meeting</p>
        </div>
        <div
          ref={newEventBtnRef}
          className="relative"
          onKeyDown={(e) => {
            if (e.key === "Escape") setShowNewEventMenu(false)
          }}
        >
          <button
            type="button"
            aria-label="Nuovo evento"
            title="Nuovo evento"
            aria-expanded={showNewEventMenu}
            onClick={() => setShowNewEventMenu(!showNewEventMenu)}
            className={`flex h-[52px] w-[52px] cursor-pointer items-center justify-center rounded-full bg-[#111111] text-white transition-colors duration-150 hover:bg-[#2b2b2b] active:bg-[#444444] ${FOCUS}`}
          >
            <Icon path="M12 5v14M5 12h14" size={22} strokeWidth={2.2} />
          </button>
          {showNewEventMenu && (
            <div className={`absolute top-full right-0 z-50 mt-2 w-[220px] origin-top-right rounded-[20px] bg-white p-2 duration-150 animate-in fade-in zoom-in-95 ${RING}`}>
              {EVENT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => createDraftWithPreset(preset.id)}
                  className="flex h-10 w-full cursor-pointer items-center rounded-[12px] px-3 text-left text-[14px] font-medium text-[#222222] transition-colors duration-150 hover:bg-[#f0f0f0] focus-visible:bg-[#f0f0f0] focus-visible:outline-none active:bg-[#ebebeb]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 px-7 pb-4">
        <button
          type="button"
          aria-label={`${period} precedente`}
          onClick={() => setAnchor(shiftAnchor(view, anchor, -1))}
          className={`w-10 ${NAV_BUTTON}`}
        >
          <Icon path="M15 6l-6 6l6 6" />
        </button>
        <button
          type="button"
          aria-label={`${period} successiv${periodGender}`}
          onClick={() => setAnchor(shiftAnchor(view, anchor, 1))}
          className={`w-10 ${NAV_BUTTON}`}
        >
          <Icon path="M9 6l6 6l-6 6" />
        </button>
        <button type="button" onClick={() => setAnchor(new Date())} className={`px-[18px] text-[14px] font-semibold ${NAV_BUTTON}`}>
          Oggi
        </button>
        <h2 aria-live="polite" className="ml-2 text-[18px] font-semibold text-[#111111]">
          {rangeLabel(view, anchor)}
        </h2>
        <div className="flex-1" />
        <CalendarViewTabs view={view} onChange={setView} />
      </div>

      <div className="flex min-h-0 flex-1 border-t border-[#efefef] max-md:flex-col">
        {view === 0 ? <WeekGrid {...grid} /> : <MonthGrid {...grid} month={anchor.getMonth()} />}

        {/* Sul telefono i calendari stanno in una riga sotto la griglia */}
        <aside className="w-60 shrink-0 overflow-y-auto border-l border-[#efefef] px-4 py-5 max-md:flex max-md:w-full max-md:overflow-x-auto max-md:border-t max-md:border-l-0 max-md:py-1.5">
          <div className="px-2 pb-2.5 text-[12px] font-semibold tracking-[0.4px] text-[#6a6a6a] uppercase max-md:sr-only">
            Calendari
          </div>
          {currentUser && (
            <CalendarToggle
              name={`${currentUser.name} (tu)`}
              color={OWN_COLOR}
              on={showMyCalendar}
              onToggle={() => setShowMyCalendar((v) => !v)}
            />
          )}
          {salesUsers.map((user) => (
            <CalendarToggle
              key={user.id}
              name={user.name}
              color={user.color ?? "#929292"}
              on={activeSales.has(user.id)}
              loading={loadingSales.has(user.id)}
              onToggle={() => toggleSales(user.id)}
            />
          ))}
        </aside>
      </div>

      {/* Event detail popover */}
      {selectedEvent && popoverPos && (
        <div
          ref={detailPopoverRef}
          className={`fixed z-50 max-w-[calc(100vw-16px)] rounded-[20px] border border-border-1 bg-surface shadow-xl ${detailEditMode ? "w-[400px]" : "w-[340px]"}`}
          style={{
            top: Math.max(8, Math.min(
              (detailDragOffset?.y ?? 0) + popoverPos.top,
              window.innerHeight - (detailEditMode ? 540 : 400)
            )),
            left: Math.max(8, Math.min(
              (detailDragOffset?.x ?? 0) + popoverPos.left,
              window.innerWidth - (detailEditMode ? 420 : 360)
            )),
          }}
        >
          {/* Drag handle */}
          <div
            className="flex cursor-grab items-center justify-center rounded-t-[20px] py-2 active:cursor-grabbing"
            onMouseDown={(e) => {
              e.preventDefault()
              isDraggingDetail.current = true
              const startX = e.clientX
              const startY = e.clientY
              const startOX = detailDragOffset?.x ?? 0
              const startOY = detailDragOffset?.y ?? 0
              function onMove(ev: MouseEvent) {
                if (!isDraggingDetail.current) return
                setDetailDragOffset({
                  x: startOX + (ev.clientX - startX),
                  y: startOY + (ev.clientY - startY),
                })
              }
              function onUp() {
                isDraggingDetail.current = false
                document.removeEventListener("mousemove", onMove)
                document.removeEventListener("mouseup", onUp)
              }
              document.addEventListener("mousemove", onMove)
              document.addEventListener("mouseup", onUp)
            }}
          >
            <div className="h-1 w-8 rounded-full bg-ink-300/50" />
          </div>

          <div className="px-5 pt-3 pb-5">
            {/* Header: title + action icons (pencil, trash, X) */}
            <div className="mb-4 flex items-start justify-between gap-2">
              <h3 className="flex-1 text-[15px] font-bold leading-snug text-ink-900">
                {detailEditMode ? "Modifica evento" : selectedEvent.title}
              </h3>
              <div className="flex shrink-0 gap-0.5">
                <button
                  onClick={() => {
                    setEditTitle(selectedEvent.title)
                    setEditStart(selectedEvent.start)
                    setEditEnd(selectedEvent.end)
                    setEditGuests(selectedEvent.attendees.map((a) => a.email))
                    setEditGuestInput("")
                    setEditDescription(selectedEvent.description ?? "")
                    setDetailEditMode(true)
                  }}
                  className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition-colors ${detailEditMode ? "bg-[#111111]/10 text-[#111111]" : "text-ink-400 hover:bg-surface-2 hover:text-ink-600"}`}
                  title="Modifica"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => {
                    if (!confirm("Eliminare questo evento?")) return
                    deleteCalendarEvent(selectedEvent.id).then(() => {
                      closePopover()
                      refreshEvents()
                    })
                  }}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-red-50 hover:text-red-500"
                  title="Elimina"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={closePopover}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-surface-2 hover:text-ink-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {detailEditMode ? (
              /* ── Edit mode ── */
              <div className="flex flex-col gap-4">
                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Titolo</label>
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="h-[38px] w-full rounded-[10px] border border-border-1 bg-surface px-3 text-[13px] text-ink-900 outline-none placeholder:text-ink-400 focus:border-[#111111] focus:ring-2 focus:ring-[#111111]/20"
                    autoFocus
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <DateTimePicker
                    label="Inizio"
                    value={toLocalISOString(new Date(editStart))}
                    onChange={(v) => {
                      const newStart = new Date(v.replace("T", " "))
                      const duration = new Date(editEnd).getTime() - new Date(editStart).getTime()
                      setEditStart(newStart.toISOString())
                      setEditEnd(new Date(newStart.getTime() + duration).toISOString())
                    }}
                  />
                  <DateTimePicker
                    label="Fine"
                    value={toLocalISOString(new Date(editEnd))}
                    onChange={(v) => setEditEnd(new Date(v.replace("T", " ")).toISOString())}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Ospiti</label>
                  <div className="flex flex-wrap gap-1.5 rounded-[10px] border border-border-1 bg-surface p-2">
                    {editGuests.map((g) => (
                      <span key={g} className="flex items-center gap-1 rounded-[6px] bg-surface-2 px-2 py-1 text-[12px] text-ink-700">
                        {g}
                        <button onClick={() => setEditGuests(editGuests.filter((x) => x !== g))} className="cursor-pointer text-ink-400 hover:text-red-500">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    <input
                      value={editGuestInput}
                      onChange={(e) => setEditGuestInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault()
                          const email = editGuestInput.trim()
                          if (email && email.includes("@") && !editGuests.includes(email)) {
                            setEditGuests([...editGuests, email])
                            setEditGuestInput("")
                          }
                        }
                      }}
                      onBlur={() => {
                        const email = editGuestInput.trim()
                        if (email && email.includes("@") && !editGuests.includes(email)) {
                          setEditGuests([...editGuests, email])
                          setEditGuestInput("")
                        }
                      }}
                      placeholder={editGuests.length === 0 ? "email@esempio.com" : ""}
                      className="min-w-[120px] flex-1 bg-transparent px-1 py-1 text-[12.5px] text-ink-900 outline-none placeholder:text-ink-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Note</label>
                  <textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    placeholder="Aggiungi dettagli…"
                    rows={3}
                    className="w-full resize-none rounded-[10px] border border-border-1 bg-surface p-3 text-[13px] text-ink-900 outline-none placeholder:text-ink-400 focus:border-[#111111] focus:ring-2 focus:ring-[#111111]/20"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    onClick={() => setDetailEditMode(false)}
                    className="h-9 cursor-pointer rounded-[999px] border border-border-1 px-4 text-[13px] font-medium text-ink-600 transition-colors hover:bg-surface-2"
                  >
                    Annulla
                  </button>
                  <button
                    disabled={isSavingEdit}
                    onClick={() => {
                      startSavingEdit(async () => {
                        await updateCalendarEvent(selectedEvent.id, {
                          title: editTitle.trim(),
                          description: editDescription,
                          startDateTime: new Date(editStart).toISOString(),
                          endDateTime: new Date(editEnd).toISOString(),
                          guests: editGuests,
                        })
                        setDetailEditMode(false)
                        closePopover()
                        refreshEvents()
                      })
                    }}
                    className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[999px] bg-[#111111] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#111111]/90 disabled:opacity-50"
                  >
                    {isSavingEdit ? "Salvataggio..." : "Salva modifiche"}
                  </button>
                </div>
              </div>
            ) : (
              /* ── View mode ── */
              <>
                <div className="mb-4 flex items-center gap-2 text-[12.5px] text-ink-500">
                  <Clock className="h-3.5 w-3.5 text-ink-400" />
                  {formatEventTime(selectedEvent.start, selectedEvent.end, selectedEvent.allDay)}
                </div>

                {selectedEvent.attendees.length > 0 && (
                  <div className="mb-4">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                      <Users className="h-3 w-3" />
                      Partecipanti
                    </div>
                    <div className="space-y-1.5">
                      {selectedEvent.attendees.map((a) => (
                        <div key={a.email} className="flex items-center gap-2">
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-2 text-[9px] font-bold text-ink-500">
                            {(a.name ?? a.email).charAt(0).toUpperCase()}
                          </div>
                          <span className="text-[12.5px] text-ink-600">{a.name ?? a.email}</span>
                          {a.status === "accepted" && <span className="text-[10px] text-green">&#10003;</span>}
                          {a.status === "declined" && <span className="text-[10px] text-red-500">&#10007;</span>}
                          {a.status === "tentative" && <span className="text-[10px] text-amber-500">?</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedEvent.autoscuola && (
                  <div className="mb-4">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                      <Building className="h-3 w-3" />
                      Autoscuola
                    </div>
                    <Link
                      href={`/autoscuola/${selectedEvent.autoscuola.id}`}
                      className="flex items-center gap-2 rounded-[8px] bg-surface-2 px-3 py-2 text-[13px] font-medium text-[#111111] transition-colors hover:bg-[#111111]/10"
                    >
                      <Building className="h-3.5 w-3.5" />
                      {selectedEvent.autoscuola.name}
                    </Link>
                    {selectedEvent.autoscuola.phone && (
                      <a
                        href={`tel:${selectedEvent.autoscuola.phone}`}
                        className="mt-1.5 flex items-center gap-2 rounded-[8px] bg-surface-2 px-3 py-2 text-[13px] font-semibold text-ink-700 transition-colors hover:bg-border-2"
                      >
                        <Phone className="h-3.5 w-3.5 text-ink-500" />
                        {selectedEvent.autoscuola.phone}
                      </a>
                    )}
                  </div>
                )}

                {selectedEvent.description && (
                  <p className="mb-4 rounded-[8px] bg-surface-2 p-2.5 text-[12px] leading-relaxed text-ink-600">
                    {selectedEvent.description.slice(0, 200)}
                  </p>
                )}

                {/* RSVP buttons */}
                {showRsvp && (
                  <div className="mb-4">
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                      Parteciperai?
                    </div>
                    <div className="flex gap-1.5">
                      {([
                        { status: "accepted" as const, label: "Si", activeColor: "bg-green/15 text-green border-green/30", activeBorder: "border-green/30" },
                        { status: "declined" as const, label: "No", activeColor: "bg-red-50 text-red-500 border-red-200", activeBorder: "border-red-200" },
                        { status: "tentative" as const, label: "Forse", activeColor: "bg-amber-50 text-amber-600 border-amber-200", activeBorder: "border-amber-200" },
                      ] as const).map((opt) => {
                        const isActive = selfAttendee?.status === opt.status
                        return (
                          <button
                            key={opt.status}
                            disabled={isRsvpPending}
                            onClick={() => handleRsvp(selectedEvent.id, opt.status)}
                            className={`h-8 cursor-pointer rounded-[999px] border px-4 text-[12px] font-semibold transition-all disabled:opacity-50 ${
                              isActive
                                ? opt.activeColor
                                : "border-border-1 text-ink-500 hover:bg-surface-2"
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  {selectedEvent.meetLink && (
                    <a href={selectedEvent.meetLink} target="_blank" rel="noopener noreferrer"
                      className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[999px] bg-[#111111] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#111111]/90">
                      <Video className="h-3.5 w-3.5" /> Partecipa
                    </a>
                  )}
                  {selectedEvent.htmlLink && (
                    <a href={selectedEvent.htmlLink} target="_blank" rel="noopener noreferrer"
                      className="flex h-8 cursor-pointer items-center gap-1.5 rounded-[999px] border border-border-1 px-3.5 text-[12px] font-medium text-ink-600 transition-colors hover:bg-surface-2">
                      <ExternalLink className="h-3.5 w-3.5" /> Apri
                    </a>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Draft popover — no mask, floating next to draft block */}
      {draft && draftPopoverPos && (() => {
        const popoverTop = Math.max(8, (dragOffset?.y ?? 0) + draftPopoverPos.top)
        return (
        <div
          ref={draftPopoverRef}
          className="fixed z-50 w-[400px] max-w-[calc(100vw-16px)] [@media(max-height:785px)]:max-h-[calc(100dvh-16px)] [@media(max-height:785px)]:overflow-y-auto rounded-[20px] border border-border-1 bg-surface shadow-xl"
          style={{
            top: popoverTop,
            left: Math.max(8, Math.min(
              (dragOffset?.x ?? 0) + draftPopoverPos.left,
              window.innerWidth - 420
            )),
          }}
        >
          {/* Drag handle bar */}
          <div
            className="flex cursor-grab items-center justify-center rounded-t-[20px] py-2 active:cursor-grabbing"
            onMouseDown={(e) => {
              e.preventDefault()
              isDraggingPopover.current = true
              const startX = e.clientX
              const startY = e.clientY
              const startOffsetX = dragOffset?.x ?? 0
              const startOffsetY = dragOffset?.y ?? 0

              function onMove(ev: MouseEvent) {
                if (!isDraggingPopover.current) return
                setDragOffset({
                  x: startOffsetX + (ev.clientX - startX),
                  y: startOffsetY + (ev.clientY - startY),
                })
              }
              function onUp() {
                isDraggingPopover.current = false
                document.removeEventListener("mousemove", onMove)
                document.removeEventListener("mouseup", onUp)
              }
              document.addEventListener("mousemove", onMove)
              document.addEventListener("mouseup", onUp)
            }}
          >
            <div className="h-1 w-8 rounded-full bg-ink-300/50" />
          </div>

          <div className="px-6 pb-6">
            {/* Header */}
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-ink-900">Nuovo meeting</h2>
              <button
                onClick={clearDraft}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-surface-2 hover:text-ink-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

          <div className="flex flex-col gap-4">
            {/* Owner selector */}
            {salesUsers.length > 0 && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Calendario di</label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDraftForUser(null)}
                    className="rounded-[999px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors"
                    style={{
                      backgroundColor: !draftForUser ? "#111111" : "#f7f7f7",
                      color: !draftForUser ? "white" : "#6a6a6a",
                    }}
                  >
                    {currentUser?.name?.split(" ")[0] ?? "Tu"} (tu)
                  </button>
                  {salesUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setDraftForUser(u.id)}
                      className="rounded-[999px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors"
                      style={{
                        backgroundColor: draftForUser === u.id ? (u.color ?? "#6a6a6a") : "#f7f7f7",
                        color: draftForUser === u.id ? "white" : "#6a6a6a",
                      }}
                    >
                      {u.name.split(" ")[0]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Preset pills */}
            <div>
              <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Tipo evento</label>
              <div className="flex flex-wrap gap-1.5">
                {EVENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => applyPreset(preset.id, draft)}
                    className={`h-7 cursor-pointer rounded-[999px] border px-3 text-[11.5px] font-semibold transition-all ${
                      draftPreset === preset.id
                        ? "border-[#111111] bg-[#111111]/10 text-[#111111]"
                        : "border-border-1 text-ink-500 hover:bg-surface-2"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Autoscuola combobox */}
            <div ref={autoscuolaDropdownRef} className="relative">
              <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Autoscuola</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
                <input
                  value={draftAutoscuolaText}
                  onChange={(e) => handleAutoscuolaTextChange(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !showAutoscuolaDropdown) handleDraftSubmit() }}
                  placeholder="Nome autoscuola (facoltativo)"
                  className={`h-[38px] w-full rounded-[10px] border bg-surface pl-9 pr-3 text-[13px] text-ink-900 outline-none placeholder:text-ink-400 focus:border-[#111111] focus:ring-2 focus:ring-[#111111]/20 ${
                    draftAutoscuola ? "border-[#111111]/40" : "border-border-1"
                  }`}
                />
                {draftAutoscuola && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-[4px] bg-[#111111]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#111111]">
                    Collegata
                  </span>
                )}
              </div>
              {showAutoscuolaDropdown && (
                <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-[200px] overflow-y-auto rounded-[12px] border border-border-1 bg-surface shadow-lg">
                  {autoscuolaResults.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => handleSelectAutoscuola(r)}
                      className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-surface-2"
                    >
                      <Building className="h-3.5 w-3.5 shrink-0 text-ink-400" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-ink-900">{r.name}</p>
                        <p className="text-[11px] text-ink-400">{r.town}, {r.province}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Title — only shown for "custom" preset */}
            {draftPreset === "custom" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Titolo</label>
                <input
                  ref={draftTitleRef}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) handleDraftSubmit() }}
                  placeholder="Meeting con…"
                  className="h-[38px] w-full rounded-[10px] border border-border-1 bg-surface px-3 text-[13px] text-ink-900 outline-none placeholder:text-ink-400 focus:border-[#111111] focus:ring-2 focus:ring-[#111111]/20"
                />
              </div>
            )}

            {/* Date/time */}
            <div className="grid grid-cols-2 gap-3">
              <DateTimePicker
                label="Inizio"
                value={toLocalISOString(new Date(draft.start))}
                onChange={(v) => {
                  const newStart = new Date(v.replace("T", " "))
                  const oldDuration = new Date(draft.end).getTime() - new Date(draft.start).getTime()
                  setDraft({
                    ...draft,
                    start: newStart.toISOString(),
                    end: new Date(newStart.getTime() + oldDuration).toISOString(),
                  })
                }}
              />
              <DateTimePicker
                label="Fine"
                value={toLocalISOString(new Date(draft.end))}
                onChange={(v) => {
                  setDraft({ ...draft, end: new Date(v.replace("T", " ")).toISOString() })
                }}
              />
            </div>

            {/* Follow-up hint */}
            {draftPreset === "follow_up" && (
              <p className="rounded-[10px] bg-amber-50 px-3 py-2 text-[12px] text-amber-700">
                Il follow-up verrà creato come attività su Google Calendar{draftAutoscuola ? "" : " — seleziona un'autoscuola"}.
              </p>
            )}

            {/* Guests — hidden for follow-up */}
            {draftPreset !== "follow_up" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Ospiti</label>
                <div className="flex flex-wrap gap-1.5 rounded-[10px] border border-border-1 bg-surface p-2">
                  {draftGuests.map((g) => (
                    <span key={g} className="flex items-center gap-1 rounded-[6px] bg-surface-2 px-2 py-1 text-[12px] text-ink-700">
                      {g}
                      <button onClick={() => setDraftGuests(draftGuests.filter((x) => x !== g))} className="cursor-pointer text-ink-400 hover:text-red-500">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    value={draftGuestInput}
                    onChange={(e) => setDraftGuestInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault()
                        const email = draftGuestInput.trim()
                        if (email && email.includes("@") && !draftGuests.includes(email)) {
                          setDraftGuests([...draftGuests, email])
                          setDraftGuestInput("")
                        }
                      }
                    }}
                    onBlur={() => {
                      const email = draftGuestInput.trim()
                      if (email && email.includes("@") && !draftGuests.includes(email)) {
                        setDraftGuests([...draftGuests, email])
                        setDraftGuestInput("")
                      }
                    }}
                    placeholder={draftGuests.length === 0 ? "email@esempio.com" : ""}
                    className="min-w-[120px] flex-1 bg-transparent px-1 py-1 text-[12.5px] text-ink-900 outline-none placeholder:text-ink-400"
                  />
                </div>
              </div>
            )}

            {/* Meet link toggle — hidden for follow-up */}
            {draftPreset !== "follow_up" && (
              <label className="flex cursor-pointer items-center gap-3">
                <div
                  onClick={() => setDraftMeetLink(!draftMeetLink)}
                  className="flex h-5 w-9 items-center rounded-full p-0.5 transition-colors"
                  style={{ backgroundColor: draftMeetLink ? "#111111" : "#dddddd" }}
                >
                  <div
                    className="h-4 w-4 rounded-full bg-white shadow transition-transform"
                    style={{ transform: draftMeetLink ? "translateX(16px)" : "translateX(0)" }}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <Video className="h-3.5 w-3.5 text-ink-500" />
                  <span className="text-[13px] font-medium text-ink-700">Crea link Google Meet</span>
                </div>
              </label>
            )}

            {/* Notes — hidden for follow-up */}
            {draftPreset !== "follow_up" && (
              <div>
                <label className="mb-1.5 block text-[12.5px] font-medium text-ink-700">Note (opzionale)</label>
                <textarea
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Aggiungi dettagli…"
                  rows={3}
                  className="w-full resize-none rounded-[10px] border border-border-1 bg-surface p-3 text-[13px] text-ink-900 outline-none placeholder:text-ink-400 focus:border-[#111111] focus:ring-2 focus:ring-[#111111]/20"
                />
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={clearDraft}
                className="h-9 cursor-pointer rounded-[999px] border border-border-1 px-4 text-[13px] font-medium text-ink-600 transition-colors hover:bg-surface-2"
              >
                Annulla
              </button>
              <button
                onClick={handleDraftSubmit}
                disabled={isPending || (draftPreset === "follow_up" && !draftAutoscuola)}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-[999px] bg-[#111111] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#111111]/90 disabled:opacity-50"
              >
                {isPending ? "Creazione..." : draftPreset === "follow_up" ? "Crea follow-up" : "Crea evento"}
              </button>
            </div>
          </div>
          </div>
        </div>
        )
      })()}

    </div>
  )
}

function toLocalISOString(date: Date) {
  const pad = (n: number) => n.toString().padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatEventTime(start: string, end: string, allDay: boolean) {
  if (allDay) {
    return new Date(start).toLocaleDateString("it-IT", {
      weekday: "long",
      day: "numeric",
      month: "long",
    })
  }
  const s = new Date(start)
  const e = new Date(end)
  const dateStr = s.toLocaleDateString("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
  })
  const startTime = s.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })
  const endTime = e.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })
  return `${dateStr} · ${startTime} – ${endTime}`
}
