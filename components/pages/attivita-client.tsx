"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { signIn } from "next-auth/react"
import { completeGoogleTask, uncompleteGoogleTask, createGoogleTask } from "@/lib/actions/calendar"
import type { GoogleTask } from "@/lib/actions/calendar"

const VIEWS = ["Da fare", "Completate", "Scadute", "Tutte"] as const
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]
const MONTHS_LONG = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"]
const WEEKDAYS = ["L", "M", "M", "G", "V", "S", "D"]

// Scala comune con Profilo e Accesso: contenuto 720px, margini 28/28/48, titolo 28px,
// titoli di sezione 17px, testi 15px, campi 44px. Il resto è attivita.dc.html, 1:1.
const RING = "shadow-[inset_0_0_0_1px_#dddddd]"
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"

// Trasformazione selettore ↔ barra «nuova attività» (attivita-morph.html): i due strati stanno
// nella stessa capsula. Chi esce parte subito, chi entra aspetta 140ms.
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)"

function morphLayer(visible: boolean, fade: number): React.CSSProperties {
  const delay = visible ? 140 : 0
  return {
    opacity: visible ? 1 : 0,
    transform: visible ? "none" : "scale(0.98)",
    filter: visible ? "blur(0)" : "blur(4px)",
    pointerEvents: visible ? "auto" : "none",
    transition: `opacity ${fade}ms ease ${delay}ms, transform 450ms ${EASE}, filter ${fade}ms ease ${delay}ms`,
    willChange: "opacity, transform, filter",
  }
}

// ── Date «YYYY-MM-DD», senza fusi orari ──────────────────────────────
// Google Tasks salva solo il giorno della scadenza (mezzanotte UTC).
function todayInRome() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date())
}

function toIso(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
}

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number)
  return { year, month: month - 1, day }
}

function addDays(date: string, days: number) {
  const { year, month, day } = parts(date)
  return toIso(year, month, day + days)
}

function nextMonday(date: string) {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
  return addDays(date, 7 - weekday)
}

function shortDate(date: string) {
  const { month, day } = parts(date)
  return `${day} ${MONTHS[month]}`
}

function dueDay(task: GoogleTask) {
  return task.due ? task.due.slice(0, 10) : null
}

function parseFollowUp(task: GoogleTask): { name: string; autoscuolaId: string | null } | null {
  const title = task.title.match(/^Follow-up con (.+?)(?:\s*\(\d{2}:\d{2}\))?$/)
  if (!title) return null
  return { name: title[1], autoscuolaId: task.notes?.match(/\/autoscuola\/([^\s]+)/)?.[1] ?? null }
}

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

// ── Scelta della scadenza ────────────────────────────────────────────
function DuePicker({ value, today, onChange }: { value: string; today: string; onChange: (date: string) => void }) {
  const [status, setStatus] = useState<"closed" | "open" | "closing">("closed")
  const [month, setMonth] = useState(() => parts(value))
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const isOpen = status === "open"
  const tomorrow = addDays(today, 1)

  useEffect(() => {
    if (!isOpen) return
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setStatus("closing")
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [isOpen])

  function close() {
    setStatus("closing")
    triggerRef.current?.focus({ preventScroll: true })
  }

  function pick(date: string) {
    onChange(date)
    close()
  }

  function shiftMonth(delta: number) {
    setMonth((m) => parts(toIso(m.year, m.month + delta, 1)))
  }

  const leading = (new Date(Date.UTC(month.year, month.month, 1)).getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate()
  const quick = [
    { label: "Oggi", date: today },
    { label: "Domani", date: tomorrow },
    { label: "Lunedì", date: nextMonday(today) },
  ]
  const arrow = `flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-[#222222] transition-colors duration-150 hover:bg-[#f5f5f5] active:bg-[#ebebeb] ${RING} ${FOCUS}`

  return (
    <div
      ref={rootRef}
      // Sotto sm il calendario si allinea alla barra intera, così resta nello schermo
      className="sm:relative"
      onBlur={(e) => {
        // Uscendo con Tab il calendario si chiude, così non riappare alla prossima apertura
        if (isOpen && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setStatus("closing")
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !isOpen) return
        // Esc chiude solo il calendario, non tutto il modulo
        e.stopPropagation()
        close()
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => {
          if (isOpen) return close()
          setMonth(parts(value))
          setStatus("open")
        }}
        className={`flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[#f5f5f5] px-3.5 text-[15px] font-medium whitespace-nowrap sm:pr-[18px] sm:pl-4 text-[#222222] transition-[background-color,box-shadow] duration-150 hover:bg-[#ebebeb] active:bg-[#e0e0e0] aria-expanded:shadow-[inset_0_0_0_1.5px_#111111] ${FOCUS}`}
      >
        <span className="text-[#6a6a6a] max-sm:hidden">
          <Icon>
            <path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z" />
            <path d="M16 3v4" />
            <path d="M8 3v4" />
            <path d="M4 11h16" />
          </Icon>
        </span>
        <span className="sr-only">Scadenza: </span>
        {value === today ? "Oggi" : value === tomorrow ? "Domani" : shortDate(value)}
      </button>

      {status !== "closed" && (
        <div
          role="dialog"
          aria-label="Scegli la scadenza"
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && status === "closing") setStatus("closed")
          }}
          className={`absolute top-[calc(100%+12px)] right-0 z-20 w-[320px] max-w-[calc(100vw-72px)] origin-top-right rounded-[28px] bg-white p-4 duration-150 ease-out ${RING} ${isOpen ? "animate-in fade-in zoom-in-95" : "pointer-events-none animate-out fade-out zoom-out-95 fill-mode-forwards"}`}
        >
          <div className="mb-3.5 flex gap-1.5">
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                aria-pressed={q.date === value}
                onClick={() => pick(q.date)}
                className={`h-[34px] cursor-pointer rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-150 ${FOCUS} ${q.date === value ? "bg-[#111111] text-white hover:bg-[#2b2b2b]" : "bg-[#f5f5f5] text-[#222222] hover:bg-[#ebebeb] active:bg-[#e0e0e0]"}`}
              >
                {q.label}
              </button>
            ))}
          </div>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Mese precedente" onClick={() => shiftMonth(-1)} className={arrow}>
              <Icon size={16}>
                <path d="M15 6l-6 6l6 6" />
              </Icon>
            </button>
            <span aria-live="polite" className="text-[15px] font-semibold text-[#111111]">
              {MONTHS_LONG[month.month]} {month.year}
            </span>
            <button type="button" aria-label="Mese successivo" onClick={() => shiftMonth(1)} className={arrow}>
              <Icon size={16}>
                <path d="M9 6l6 6l-6 6" />
              </Icon>
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAYS.map((w, i) => (
              <span key={i} aria-hidden="true" className="h-7 text-[12px] leading-7 font-semibold text-[#8a8a8a]">
                {w}
              </span>
            ))}
            {Array.from({ length: leading }, (_, i) => (
              <span key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const date = toIso(month.year, month.month, i + 1)
              const tone =
                date === value
                  ? "bg-[#111111] font-semibold text-white hover:bg-[#2b2b2b]"
                  : date === today
                    ? "font-semibold text-[#111111] shadow-[inset_0_0_0_1px_#111111] hover:bg-[#f0f0f0] active:bg-[#e6e6e6]"
                    : `font-medium hover:bg-[#f0f0f0] active:bg-[#e6e6e6] ${date < today ? "text-[#b5b5b5]" : "text-[#222222]"}`
              return (
                <button
                  key={date}
                  type="button"
                  aria-label={`${i + 1} ${MONTHS_LONG[month.month]}`}
                  aria-pressed={date === value}
                  onClick={() => pick(date)}
                  className={`mx-auto h-[38px] w-full max-w-[38px] cursor-pointer rounded-full text-[14px] transition-colors duration-[120ms] ${FOCUS} ${tone}`}
                >
                  {i + 1}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Selettore della vista: si tocca o si trascina ────────────────────
function ViewTabs({ view, visible, onChange }: { view: number; visible: boolean; onChange: (view: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null)
  const start = useRef<{ x: number; moved: boolean } | null>(null)
  const count = VIEWS.length
  const clamp = (i: number) => Math.min(Math.max(i, 0), count - 1)

  // Posizione del cursore come frazione della larghezza utile (5px di margine per lato)
  function fraction(el: HTMLElement, clientX: number) {
    const rect = el.getBoundingClientRect()
    const inner = rect.width - 10
    const x = Math.min(Math.max(clientX - rect.left - 5 - inner / count / 2, 0), inner - inner / count)
    return x / inner
  }

  const position = drag ?? view / count
  const live = drag === null ? view : clamp(Math.round(drag * count))

  return (
    <div
      role="tablist"
      aria-label="Vista attività"
      inert={!visible}
      style={morphLayer(visible, 260)}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, moved: false }
      }}
      onPointerMove={(e) => {
        const s = start.current
        if (!s) return
        if (!s.moved) {
          if (Math.abs(e.clientX - s.x) < 4) return
          // Rilasciato fuori dal selettore prima di iniziare a trascinare
          if (e.buttons === 0) {
            start.current = null
            return
          }
          e.currentTarget.setPointerCapture(e.pointerId)
          s.moved = true
        }
        setDrag(fraction(e.currentTarget, e.clientX))
      }}
      onPointerUp={(e) => {
        const moved = start.current?.moved
        start.current = null
        if (!moved) return
        onChange(clamp(Math.round(fraction(e.currentTarget, e.clientX) * count)))
        setDrag(null)
      }}
      onPointerCancel={() => {
        start.current = null
        setDrag(null)
      }}
      onKeyDown={(e) => {
        const next =
          e.key === "ArrowRight" ? view + 1 : e.key === "ArrowLeft" ? view - 1 : e.key === "Home" ? 0 : e.key === "End" ? count - 1 : null
        if (next === null) return
        e.preventDefault()
        onChange(clamp(next))
        e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[clamp(next)]?.focus()
      }}
      className={`absolute inset-0 grid touch-pan-y grid-cols-4 rounded-full p-[5px] select-none ${drag === null ? "cursor-grab" : "cursor-grabbing"}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[5px] bottom-[5px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
        style={{
          left: `calc(5px + (100% - 10px) * ${position})`,
          width: `calc((100% - 10px) / ${count})`,
          transition: drag === null ? `left 350ms ${EASE}` : "none",
        }}
      />
      {VIEWS.map((label, i) => (
        <button
          key={label}
          type="button"
          role="tab"
          id={`vista-${i}`}
          aria-selected={i === view}
          aria-controls="elenco-attivita"
          tabIndex={i === view ? 0 : -1}
          onClick={() => onChange(i)}
          className={`relative z-[1] h-[46px] cursor-[inherit] rounded-full text-[13px] transition-colors duration-200 sm:text-[15px] ${FOCUS} ${i === live ? "font-semibold text-[#111111]" : "font-medium text-[#8a8a8a] hover:text-[#222222]"}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

// ── Riga ─────────────────────────────────────────────────────────────
function TaskRow({
  task,
  today,
  phone,
  disabled,
  onToggle,
}: {
  task: GoogleTask
  today: string
  phone: string | null
  disabled: boolean
  onToggle: () => void
}) {
  const followUp = parseFollowUp(task)
  const title = task.title.replace(/\s*\(\d{2}:\d{2}\)$/, "")
  // Nei follow-up il nome porta già alla scheda: la riga con l'indirizzo sarebbe un doppione
  const notes = followUp?.autoscuolaId ? task.notes?.replace(/^Link CRM:.*$/m, "").trim() : task.notes
  const isDone = task.status === "completed"
  const due = dueDay(task)
  const isOverdue = !isDone && due !== null && due < today
  const tag = isDone
    ? "Completata"
    : due === null
      ? "Senza data"
      : isOverdue
        ? "Scaduta"
        : due === today
          ? "Oggi"
          : `Entro il ${shortDate(due)}`

  return (
    <div className="flex items-start gap-[18px] py-3.5 sm:pl-6">
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={`Segna come completata: ${title}`}
        disabled={disabled}
        onClick={onToggle}
        className={`mt-0.5 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-white transition-[background-color,box-shadow] duration-150 disabled:cursor-default ${FOCUS} ${isDone ? "bg-white shadow-[inset_0_0_0_2px_#94a3b8] enabled:active:bg-[#ebebeb]" : "bg-white shadow-[inset_0_0_0_2px_#d4d4d4] enabled:hover:shadow-[inset_0_0_0_2px_#111111] enabled:active:bg-[#ebebeb]"}`}
      >
        {/* Fatto = cerchio grigio con pallino blu scuro, come in Home (specifiche sezione 9) */}
        {isDone && <span aria-hidden="true" className="size-3 rounded-full bg-[#1e293b] duration-150 animate-in zoom-in-50" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className={`text-[15px] leading-[26px] font-medium break-words ${isDone ? "text-[#111111] line-through opacity-50" : "text-[#111111]"}`}>
          {followUp?.autoscuolaId ? (
            <>
              Follow-up con{" "}
              <Link
                href={`/autoscuola/${followUp.autoscuolaId}`}
                className={`rounded-[4px] underline decoration-[#d4d4d4] decoration-2 underline-offset-4 transition-colors duration-150 hover:decoration-[#111111] active:text-[#6a6a6a] ${FOCUS}`}
              >
                {followUp.name}
              </Link>
            </>
          ) : (
            title
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[15px] leading-[19px]">
          <span
            className={`rounded-[6px] px-2.5 py-1 leading-[19px] font-medium ${isOverdue ? "bg-[#fde8e8] text-[#c11a1a]" : isDone ? "bg-[#f0f0f0] text-[#6a6a6a]" : "bg-[#f0f0f0] text-[#222222]"}`}
          >
            {tag}
          </span>
          {phone && (
            <a
              href={`tel:${phone}`}
              className={`rounded-[4px] font-medium text-[#222222] underline-offset-4 transition-colors duration-150 hover:underline active:text-[#6a6a6a] ${FOCUS}`}
            >
              {phone}
            </a>
          )}
          {notes && !notes.startsWith("Link:") && (
            <span className="max-w-full truncate text-[#6a6a6a]">{notes}</span>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Pagina ───────────────────────────────────────────────────────────
export function AttivitaClient({
  tasks: initialTasks,
  googleConnected,
  phoneMap = {},
}: {
  tasks: GoogleTask[]
  googleConnected: boolean
  phoneMap?: Record<string, { name: string; phone: string | null }>
}) {
  const router = useRouter()
  const today = todayInRome()
  const [view, setView] = useState(0)
  const [toggledIds, setToggledIds] = useState<Map<string, GoogleTask["status"]>>(new Map())
  const [isPending, startTransition] = useTransition()
  const [isCreating, startCreating] = useTransition()
  const [showForm, setShowForm] = useState(false)
  const [newTitle, setNewTitle] = useState("")
  const [newDue, setNewDue] = useState(today)
  const [createError, setCreateError] = useState(false)
  const plusRef = useRef<HTMLButtonElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!showForm) return
    const timer = setTimeout(() => titleRef.current?.focus({ preventScroll: true }), 340)
    return () => clearTimeout(timer)
  }, [showForm])

  const groups = useMemo(() => {
    const tasks = initialTasks.map((t) => ({ ...t, status: toggledIds.get(t.id) ?? t.status }))
    const open = tasks
      .filter((t) => t.status === "needsAction")
      // Per scadenza; quelle senza data in fondo
      .sort((a, b) => (dueDay(a) ?? "9999").localeCompare(dueDay(b) ?? "9999"))
    const isOverdue = (t: GoogleTask) => (dueDay(t) ?? today) < today
    const overdue = { title: "Scadute", tasks: open.filter(isOverdue) }
    const upcoming = { title: "In programma", tasks: open.filter((t) => !isOverdue(t)) }
    const done = { title: "Completate", tasks: tasks.filter((t) => t.status === "completed") }
    const byView = [[overdue, upcoming], [done], [overdue], [overdue, upcoming, done]]
    return byView[view].filter((g) => g.tasks.length > 0)
  }, [initialTasks, toggledIds, view, today])

  // Si svuota all'apertura: in chiusura il testo svanisce insieme alla barra
  function toggleForm(open: boolean) {
    setShowForm(open)
    setCreateError(false)
    if (!open) return
    setNewTitle("")
    setNewDue(today)
  }

  function handleCreate() {
    const title = newTitle.trim()
    if (!title || isCreating) return
    setCreateError(false)
    startCreating(async () => {
      try {
        const id = await createGoogleTask({ title, dueDate: new Date(`${newDue}T09:00:00`).toISOString() })
        if (!id) throw new Error("Attività non creata")
        toggleForm(false)
        setView(0)
        router.refresh()
      } catch {
        setCreateError(true)
      }
    })
  }

  function handleToggle(task: GoogleTask) {
    const next = task.status === "needsAction" ? "completed" : "needsAction"
    setToggledIds((prev) => new Map(prev).set(task.id, next))
    startTransition(async () => {
      try {
        if (next === "completed") await completeGoogleTask(task.id)
        else await uncompleteGoogleTask(task.id)
      } catch {
        setToggledIds((prev) => {
          const reverted = new Map(prev)
          reverted.delete(task.id)
          return reverted
        })
      }
    })
  }

  if (!googleConnected) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-[720px] flex-col px-7 pt-7 pb-12 leading-[normal] md:min-h-dvh">
        <h1 className="text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Le mie attività</h1>
        <div className="flex flex-1 flex-col items-center justify-center pb-[120px] text-center">
          <h2 className="text-[17px] font-semibold text-[#111111]">Collega Google Calendar</h2>
          <p className="mt-2 max-w-[400px] text-[15px] text-[#6a6a6a]">
            Per visualizzare le tue attività e follow-up, collega il tuo account Google.
          </p>
          <button
            type="button"
            onClick={() => signIn("google", { callbackUrl: "/attivita" })}
            className={`mt-6 h-11 cursor-pointer rounded-full bg-[#111111] px-6 text-[15px] font-semibold text-white transition-colors duration-150 hover:bg-[#2b2b2b] active:bg-[#444444] ${FOCUS}`}
          >
            Collega Google
          </button>
        </div>
      </div>
    )
  }

  const canCreate = newTitle.trim() !== ""
  const plusLabel = showForm ? "Chiudi" : "Nuova attività"

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-[720px] flex-col px-7 pt-7 pb-12 leading-[normal] md:min-h-dvh">
      <div className="flex items-center gap-4">
        <h1 className="min-w-0 flex-1 text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Le mie attività</h1>
        <button
          ref={plusRef}
          type="button"
          aria-expanded={showForm}
          aria-label={plusLabel}
          title={plusLabel}
          onClick={() => toggleForm(!showForm)}
          className={`-my-2 flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#111111] text-white transition-colors duration-150 hover:bg-[#2b2b2b] active:bg-[#444444] ${FOCUS}`}
        >
          <span style={{ transform: showForm ? "rotate(45deg)" : "none", transition: `transform 450ms ${EASE}` }}>
            <Icon size={22} strokeWidth={2.2}>
              <path d="M12 5v14" />
              <path d="M5 12h14" />
            </Icon>
          </span>
        </button>
      </div>

      <div
        className="relative z-10 mt-7 h-14 shrink-0 rounded-full"
        style={{
          background: showForm ? "#ffffff" : "#f5f5f5",
          boxShadow: `inset 0 0 0 1px ${showForm ? "#dddddd" : "rgba(221, 221, 221, 0)"}`,
          transition: `background 450ms ${EASE}, box-shadow 450ms ${EASE}`,
        }}
      >
        <ViewTabs view={view} visible={!showForm} onChange={setView} />
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleCreate()
          }}
          onKeyDown={(e) => {
            if (e.key !== "Escape" || !showForm) return
            toggleForm(false)
            plusRef.current?.focus()
          }}
          inert={!showForm}
          aria-hidden={!showForm}
          style={morphLayer(showForm, 300)}
          className="absolute inset-0 flex items-center gap-2 p-1.5"
        >
          <label className="flex h-11 min-w-0 flex-1 items-center rounded-full bg-[#f5f5f5] px-3.5 sm:px-[18px] transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_1.5px_#111111]">
            <span className="sr-only">Titolo attività</span>
            <input
              ref={titleRef}
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Cosa devi fare?"
              className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-[#222222] outline-none placeholder:text-[#757575]"
            />
          </label>
          <DuePicker value={newDue} today={today} onChange={setNewDue} />
          <button
            type="submit"
            disabled={!canCreate || isCreating}
            aria-busy={isCreating}
            className={`relative h-11 shrink-0 rounded-full px-4 sm:px-6 text-[15px] font-semibold text-white transition-colors duration-150 ${FOCUS} ${canCreate ? "bg-[#111111] enabled:cursor-pointer enabled:hover:bg-[#2b2b2b] enabled:active:bg-[#444444]" : "cursor-default bg-[#d4d4d4]"}`}
          >
            <span className={isCreating ? "opacity-0" : ""}>Crea</span>
            {isCreating && (
              <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center gap-1">
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    className="h-1.5 w-1.5 animate-pulse rounded-full bg-white"
                    style={{ animationDelay: `${delay}ms`, animationDuration: "900ms" }}
                  />
                ))}
              </span>
            )}
          </button>
        </form>
      </div>
      {createError && (
        <p role="alert" className="mt-3 px-[26px] text-[15px] text-[#c11a1a]">
          Attività non creata. Riprova.
        </p>
      )}

      <div id="elenco-attivita" role="tabpanel" aria-labelledby={`vista-${view}`} className="flex flex-1 flex-col">
        {groups.map((group) => (
          <section key={group.title} className="mt-8">
            <h2 className="mb-2 text-[17px] font-semibold tracking-[0.6px] text-[#8a8a8a] uppercase">{group.title}</h2>
            {group.tasks.map((task) => {
              const autoscuolaId = parseFollowUp(task)?.autoscuolaId
              return (
                <TaskRow
                  key={task.id}
                  task={task}
                  today={today}
                  phone={autoscuolaId ? (phoneMap[autoscuolaId]?.phone ?? null) : null}
                  disabled={isPending}
                  onToggle={() => handleToggle(task)}
                />
              )
            })}
          </section>
        ))}
        {groups.length === 0 && (
          <div className="flex min-h-[240px] flex-1 items-center justify-center pb-[120px]">
            <p className="text-center text-[15px] text-[#6a6a6a]">Nessuna attività in questa vista.</p>
          </div>
        )}
      </div>
    </div>
  )
}
