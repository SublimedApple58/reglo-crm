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

// Misure del design (attivita.dc.html) × 0,75, per stare alla scala del CRM.
// Testi mai sotto 10,5px. Colori, forme e disposizione sono quelli del design.
const RING = "shadow-[inset_0_0_0_1px_#dddddd]"
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"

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

function Icon({ children, size = 13.5, strokeWidth = 1.9 }: { children: React.ReactNode; size?: number; strokeWidth?: number }) {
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
  const arrow = `flex h-6.75 w-6.75 cursor-pointer items-center justify-center rounded-full bg-white text-[#222222] transition-colors duration-150 hover:bg-[#f5f5f5] active:bg-[#ebebeb] ${RING} ${FOCUS}`

  return (
    <div
      ref={rootRef}
      className="relative"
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
        className={`flex h-8.25 cursor-pointer items-center gap-1.5 rounded-full bg-[#f5f5f5] pr-[13.5px] pl-3 text-[11.25px] font-medium whitespace-nowrap text-[#222222] transition-[background-color,box-shadow] duration-150 hover:bg-[#ebebeb] active:bg-[#e0e0e0] aria-expanded:shadow-[inset_0_0_0_1.5px_#111111] ${FOCUS}`}
      >
        <span className="text-[#6a6a6a]">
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
          className={`absolute top-[calc(100%+9px)] left-0 z-20 w-[240px] max-w-[calc(100vw-54px)] origin-top-left rounded-[21px] bg-white p-3 duration-150 ease-out sm:right-0 sm:left-auto sm:origin-top-right ${RING} ${isOpen ? "animate-in fade-in zoom-in-95" : "pointer-events-none animate-out fade-out zoom-out-95 fill-mode-forwards"}`}
        >
          <div className="mb-[10.5px] flex gap-[4.5px]">
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                aria-pressed={q.date === value}
                onClick={() => pick(q.date)}
                className={`h-[25.5px] cursor-pointer rounded-full px-[10.5px] text-[10.5px] font-semibold transition-colors duration-150 ${FOCUS} ${q.date === value ? "bg-[#111111] text-white hover:bg-[#2b2b2b]" : "bg-[#f5f5f5] text-[#222222] hover:bg-[#ebebeb] active:bg-[#e0e0e0]"}`}
              >
                {q.label}
              </button>
            ))}
          </div>
          <div className="mb-1.5 flex items-center justify-between">
            <button type="button" aria-label="Mese precedente" onClick={() => shiftMonth(-1)} className={arrow}>
              <Icon size={12}>
                <path d="M15 6l-6 6l6 6" />
              </Icon>
            </button>
            <span aria-live="polite" className="text-[11.25px] font-semibold text-[#111111]">
              {MONTHS_LONG[month.month]} {month.year}
            </span>
            <button type="button" aria-label="Mese successivo" onClick={() => shiftMonth(1)} className={arrow}>
              <Icon size={12}>
                <path d="M9 6l6 6l-6 6" />
              </Icon>
            </button>
          </div>
          <div className="grid grid-cols-7 gap-[1.5px] text-center">
            {WEEKDAYS.map((w, i) => (
              <span key={i} aria-hidden="true" className="h-5.25 text-[10.5px] leading-5.25 font-semibold text-[#8a8a8a]">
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
                  className={`mx-auto h-[28.5px] w-full max-w-[28.5px] cursor-pointer rounded-full text-[10.5px] transition-colors duration-[120ms] ${FOCUS} ${tone}`}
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
function ViewTabs({ view, onChange }: { view: number; onChange: (view: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null)
  const start = useRef<{ x: number; moved: boolean } | null>(null)
  const count = VIEWS.length
  const clamp = (i: number) => Math.min(Math.max(i, 0), count - 1)

  // Posizione del cursore come frazione della larghezza utile (3,75px di margine per lato)
  function fraction(el: HTMLElement, clientX: number) {
    const rect = el.getBoundingClientRect()
    const inner = rect.width - 7.5
    const x = Math.min(Math.max(clientX - rect.left - 3.75 - inner / count / 2, 0), inner - inner / count)
    return x / inner
  }

  const position = drag ?? view / count
  const live = drag === null ? view : clamp(Math.round(drag * count))

  return (
    <div
      role="tablist"
      aria-label="Vista attività"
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
      className={`relative mt-5.25 grid touch-pan-y grid-cols-4 rounded-full bg-[#f5f5f5] p-[3.75px] select-none ${drag === null ? "cursor-grab" : "cursor-grabbing"}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[3.75px] bottom-[3.75px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
        style={{
          left: `calc(3.75px + (100% - 7.5px) * ${position})`,
          width: `calc((100% - 7.5px) / ${count})`,
          transition: drag === null ? "left 250ms cubic-bezier(0.33, 1, 0.68, 1)" : "none",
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
          className={`relative z-[1] h-[31.5px] cursor-[inherit] rounded-full text-[11.25px] transition-colors duration-200 ${FOCUS} ${i === live ? "font-semibold text-[#111111]" : "font-medium text-[#8a8a8a] hover:text-[#222222]"}`}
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
    <div className="flex items-start gap-[13.5px] py-[10.5px] sm:pl-4.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={isDone}
        aria-label={`Segna come completata: ${title}`}
        disabled={disabled}
        onClick={onToggle}
        className={`mt-[1.5px] flex h-5.25 w-5.25 shrink-0 cursor-pointer items-center justify-center rounded-full text-white transition-[background-color,box-shadow] duration-150 disabled:cursor-default ${FOCUS} ${isDone ? "bg-[#111111] enabled:hover:bg-[#2b2b2b]" : "bg-white shadow-[inset_0_0_0_1.5px_#d4d4d4] enabled:hover:shadow-[inset_0_0_0_1.5px_#111111] enabled:active:bg-[#ebebeb]"}`}
      >
        {isDone && (
          <Icon size={10.5} strokeWidth={3}>
            <path d="M5 12l5 5l10 -10" />
          </Icon>
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div className={`text-[15px] leading-[1.3] font-medium break-words ${isDone ? "text-[#8a8a8a] line-through" : "text-[#111111]"}`}>
          {followUp?.autoscuolaId ? (
            <>
              Follow-up con{" "}
              <Link
                href={`/autoscuola/${followUp.autoscuolaId}`}
                className={`rounded-[3px] underline decoration-[#d4d4d4] decoration-[1.5px] underline-offset-[3px] transition-colors duration-150 hover:decoration-[#111111] active:text-[#6a6a6a] ${FOCUS}`}
              >
                {followUp.name}
              </Link>
            </>
          ) : (
            title
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.25 gap-y-[4.5px] text-[11.25px] leading-[14.25px]">
          <span
            className={`rounded-[4.5px] px-[7.5px] py-0.75 leading-[14.25px] font-medium ${isOverdue ? "bg-[#fde8e8] text-[#c11a1a]" : isDone ? "bg-[#f0f0f0] text-[#6a6a6a]" : "bg-[#f0f0f0] text-[#222222]"}`}
          >
            {tag}
          </span>
          {phone && (
            <a
              href={`tel:${phone}`}
              className={`rounded-[3px] font-medium text-[#222222] underline-offset-[3px] transition-colors duration-150 hover:underline active:text-[#6a6a6a] ${FOCUS}`}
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

  function resetForm(open: boolean) {
    setShowForm(open)
    setNewTitle("")
    setNewDue(today)
    setCreateError(false)
  }

  function handleCreate() {
    const title = newTitle.trim()
    if (!title || isCreating) return
    setCreateError(false)
    startCreating(async () => {
      try {
        const id = await createGoogleTask({ title, dueDate: new Date(`${newDue}T09:00:00`).toISOString() })
        if (!id) throw new Error("Attività non creata")
        resetForm(false)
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
      <div className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-[660px] flex-col px-5.25 pt-6 pb-9 md:min-h-dvh">
        <h1 className="text-[21px] font-bold tracking-[-0.225px] text-[#111111]">Le mie attività</h1>
        <div className="flex flex-1 flex-col items-center justify-center pb-[90px] text-center">
          <h2 className="text-[15px] font-medium text-[#111111]">Collega Google Calendar</h2>
          <p className="mt-1.5 max-w-[300px] text-[11.25px] text-[#6a6a6a]">
            Per visualizzare le tue attività e follow-up, collega il tuo account Google.
          </p>
          <button
            type="button"
            onClick={() => signIn("google", { callbackUrl: "/attivita" })}
            className={`mt-4.5 h-8.25 cursor-pointer rounded-full bg-[#111111] px-4.5 text-[11.25px] font-semibold text-white transition-colors duration-150 hover:bg-[#2b2b2b] active:bg-[#444444] ${FOCUS}`}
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
    <div className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-[660px] flex-col px-5.25 pt-6 pb-9 md:min-h-dvh">
      <div className="flex items-center gap-3">
        <h1 className="min-w-0 flex-1 text-[21px] font-bold tracking-[-0.225px] text-[#111111]">Le mie attività</h1>
        <button
          ref={plusRef}
          type="button"
          aria-expanded={showForm}
          aria-label={plusLabel}
          title={plusLabel}
          onClick={() => resetForm(!showForm)}
          className={`flex h-[39px] w-[39px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#111111] text-white transition-colors duration-150 hover:bg-[#2b2b2b] active:bg-[#444444] ${FOCUS}`}
        >
          <span className={`transition-transform duration-200 ease-[cubic-bezier(0.33,1,0.68,1)] ${showForm ? "rotate-45" : ""}`}>
            <Icon size={16.5} strokeWidth={2.2}>
              <path d="M12 5v14" />
              <path d="M5 12h14" />
            </Icon>
          </span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleCreate()
          }}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return
            resetForm(false)
            plusRef.current?.focus()
          }}
          className={`relative z-10 mt-3.75 flex flex-wrap items-center gap-1.5 rounded-[22.5px] bg-white p-1.5 duration-150 ease-out animate-in fade-in slide-in-from-top-2 ${RING}`}
        >
          <label className="flex h-8.25 min-w-0 flex-[1_1_100%] sm:flex-[1_1_195px] items-center rounded-full bg-[#f5f5f5] px-[13.5px] transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_1.5px_#111111]">
            <span className="sr-only">Titolo attività</span>
            <input
              type="text"
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Cosa devi fare?"
              className="min-w-0 flex-1 border-0 bg-transparent text-[11.25px] text-[#222222] outline-none placeholder:text-[#757575]"
            />
          </label>
          <DuePicker value={newDue} today={today} onChange={setNewDue} />
          <button
            type="submit"
            disabled={!canCreate || isCreating}
            aria-busy={isCreating}
            className={`relative h-8.25 rounded-full px-4.5 text-[11.25px] font-semibold text-white transition-colors duration-150 max-sm:ml-auto ${FOCUS} ${canCreate ? "bg-[#111111] enabled:cursor-pointer enabled:hover:bg-[#2b2b2b] enabled:active:bg-[#444444]" : "cursor-default bg-[#d4d4d4]"}`}
          >
            <span className={isCreating ? "opacity-0" : ""}>Crea</span>
            {isCreating && (
              <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center gap-0.75">
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    className="h-[4.5px] w-[4.5px] animate-pulse rounded-full bg-white"
                    style={{ animationDelay: `${delay}ms`, animationDuration: "900ms" }}
                  />
                ))}
              </span>
            )}
          </button>
        </form>
      )}
      {createError && (
        <p role="alert" className="mt-2.25 px-[19.5px] text-[11.25px] text-[#c11a1a]">
          Attività non creata. Riprova.
        </p>
      )}

      <ViewTabs view={view} onChange={setView} />

      <div id="elenco-attivita" role="tabpanel" aria-labelledby={`vista-${view}`} className="flex flex-1 flex-col">
        {groups.map((group) => (
          <section key={group.title} className="mt-6">
            <h2 className="mb-1.5 text-[10.5px] leading-[12.75px] font-semibold tracking-[0.45px] text-[#8a8a8a] uppercase">{group.title}</h2>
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
          <div className="flex min-h-[180px] flex-1 items-center justify-center pb-[90px]">
            <p className="text-center text-[11.25px] text-[#6a6a6a]">Nessuna attività in questa vista.</p>
          </div>
        )}
      </div>
    </div>
  )
}
