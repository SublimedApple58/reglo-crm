"use client"

import { useEffect, useId, useState, useTransition } from "react"
import { createCalendarEvent } from "@/lib/actions/calendar"
import { cleanEmail, cleanEmails, isEmail } from "@/lib/email-address"
import { searchAutoscuole } from "@/lib/actions/autoscuole"
import { EVENT_PRESETS, type EventPresetId } from "@/lib/constants"
import { addMinutes, instantFromWall, nextQuarter, storedFromWall } from "@/lib/rome-time"
import { GoogleConnectCard } from "@/components/google-connect-card"
import { DateTimeField } from "@/components/date-time-popover"
import {
  CloseButton,
  Dialog,
  FIELD,
  FOCUS,
  Icon,
  OUTLINE_BUTTON,
  PATHS,
  Pending,
  SOLID_BUTTON,
  SwitchTrack,
} from "@/components/sales-ui"

// Finestra «Fissa l'appuntamento» / «Nuovo meeting» / «Nuovo evento» (NuovoAppuntamento.dc.html, specifiche sezione 7),
// una sola per scheda, Pipeline, Calendario (e Focus). Crea l'evento su Google Calendar; per Demo e Post demo
// il server crea anche il follow up 24 ore prima, e una Demo sposta l'autoscuola in Appuntamento.
// Il campo Autoscuola c'è solo se l'autoscuola non è già collegata (dal Calendario).

export const DURATIONS = [30, 45, 60] as const

type Linked = { id: string; name: string; email: string | null }

const LABEL = "text-[14px] font-semibold text-[color:var(--c-222222)]"
const chip = (on: boolean) =>
  `h-[38px] cursor-pointer rounded-full px-4 text-[14px] font-semibold transition-colors duration-150 ${FOCUS} ${
    on ? "bg-[color:var(--c-111111)] text-[color:var(--c-on-ink)]" : "bg-[color:var(--c-ffffff)] text-[color:var(--c-222222)] shadow-[inset_0_0_0_1px_var(--c-dddddd)] hover:bg-[color:var(--c-f0f0f0)]"
  }`

export function MeetingDialog({
  autoscuola: linked,
  colleagues,
  currentUserName,
  googleConnected,
  onClose,
  onCreated,
  heading = "Nuovo meeting",
  initialPreset = "custom",
  initialStart,
  initialEnd,
  initialForUser = null,
  initialGuests,
  callbackUrl,
}: {
  /** Autoscuola già collegata; senza, la finestra chiede quale (facoltativa). */
  autoscuola?: Linked | null
  colleagues: { id: string; name: string }[]
  currentUserName: string
  googleConnected: boolean
  onClose: () => void
  /** Dopo la creazione (prima di onClose), con il tipo scelto: solo una Demo sposta in Appuntamento. */
  /** eventId = l'evento Google appena creato (Focus ci lega i punti dell'appuntamento). */
  onCreated?: (kind: EventPresetId, eventId: string) => void
  heading?: string
  initialPreset?: EventPresetId
  /** Ora italiana "YYYY-MM-DDTHH:mm"; vuoto = prossimo quarto d'ora. */
  initialStart?: string
  /** Fine scelta sulla griglia del Calendario; vuota = durata del tipo. */
  initialEnd?: string
  /** Calendario proposto (un collega); null = il proprio. */
  initialForUser?: string | null
  /** Ospiti già scritti (richiesta dalla campanella: il prospect e i suoi ospiti); vuoto = email dell'autoscuola. */
  initialGuests?: string[]
  callbackUrl?: string
}) {
  const [picked, setPicked] = useState<Linked | null>(null)
  const autoscuola = linked ?? picked
  const name = autoscuola?.name ?? ""
  const fill = (template: string) => (name ? template.replace("{autoscuola}", name) : template.replace(" con {autoscuola}", ""))
  const titleId = useId()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const [forUser, setForUser] = useState<string | null>(initialForUser)
  const [preset, setPreset] = useState<EventPresetId>(initialPreset)
  const [title, setTitle] = useState("")
  const [start, setStart] = useState(() => initialStart ?? nextQuarter())
  const [end, setEnd] = useState(
    () => initialEnd ?? addMinutes(initialStart ?? nextQuarter(), EVENT_PRESETS.find((p) => p.id === initialPreset)!.duration)
  )
  const [guests, setGuests] = useState<string[]>(() => cleanEmails(initialGuests ?? (linked?.email ? [linked.email] : [])))
  const [guestDraft, setGuestDraft] = useState("")
  const [addMeetLink, setAddMeetLink] = useState(true)
  const [notes, setNotes] = useState("")


  if (!googleConnected) {
    return (
      <Dialog labelledBy={titleId} onClose={onClose} className="w-[500px]">
        <h2 id={titleId} className="sr-only">
          Collega Google Calendar
        </h2>
        <GoogleConnectCard callbackUrl={callbackUrl ?? (linked ? `/autoscuola/${linked.id}` : "/calendario")} />
      </Dialog>
    )
  }

  function applyPreset(id: EventPresetId) {
    const next = EVENT_PRESETS.find((p) => p.id === id)!
    const previous = EVENT_PRESETS.find((p) => p.id === preset)!
    setError("")
    setPreset(id)
    setAddMeetLink(next.meet)
    setEnd(addMinutes(start, next.duration))
    // Il titolo scritto a mano resta; quello del tipo precedente si sostituisce
    if (!title.trim() || title === fill(previous.titleTemplate)) setTitle(fill(next.titleTemplate))
  }

  const minutes = (storedFromWall(end).getTime() - storedFromWall(start).getTime()) / 60_000

  function pickAutoscuola(next: Linked | null) {
    const current = EVENT_PRESETS.find((p) => p.id === preset)!
    if (!title.trim() || title === fill(current.titleTemplate)) setTitle("")
    setGuests((g) => {
      const kept = g.filter((x) => x !== picked?.email)
      return next?.email && !kept.includes(next.email) ? [next.email, ...kept] : kept
    })
    setPicked(next)
  }

  function changeStart(value: string) {
    const minutes = (storedFromWall(end).getTime() - storedFromWall(start).getTime()) / 60_000
    setStart(value)
    setEnd(addMinutes(value, Math.max(15, minutes)))
  }

  function withDraft() {
    const email = cleanEmail(guestDraft)
    return isEmail(email) && !guests.includes(email) ? [...guests, email] : guests
  }

  /** Testo scritto nel campo ospiti che non è un'email valida: non si aggiunge e lo si dice. */
  function draftInvalid() {
    const email = cleanEmail(guestDraft)
    return email !== "" && !isEmail(email)
  }

  function addGuest() {
    if (draftInvalid()) {
      setError(`«${guestDraft.trim()}» non è un’email valida.`)
      return
    }
    setError("")
    setGuests(withDraft())
    setGuestDraft("")
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isPending) return
    setError("")
    if (end <= start) {
      setError("La fine deve essere dopo l’inizio.")
      return
    }
    if (draftInvalid()) {
      setError(`«${guestDraft.trim()}» non è un’email valida: correggila o toglila dagli ospiti.`)
      return
    }
    startTransition(async () => {
      try {
        const created = await createCalendarEvent({
          title: title.trim() || fill(EVENT_PRESETS.find((p) => p.id === preset)!.titleTemplate),
          description: notes.trim() || undefined,
          startDateTime: instantFromWall(start).toISOString(),
          endDateTime: instantFromWall(end).toISOString(),
          guests: withDraft(),
          addMeetLink,
          autoscuolaId: autoscuola?.id,
          forUserId: forUser ?? undefined,
          kind: preset,
        })
        onCreated?.(preset, created.eventId)
        onClose()
      } catch {
        setError("L’evento non è stato creato. Controlla il collegamento con Google e riprova.")
      }
    })
  }

  const dirty = Boolean(title || notes || guestDraft)

  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} keepOpen={dirty} overflow="page" className="w-[600px]">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.2px] text-[color:var(--c-111111)]">
            {heading}
          </h2>
          <CloseButton onClick={onClose} disabled={isPending} />
        </div>

        {colleagues.length > 0 && (
          <div role="group" aria-label="Calendario di" className="flex flex-col gap-2.5">
            <span className={LABEL}>Calendario di</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!forUser} onClick={() => setForUser(null)} className={chip(!forUser)}>
                {`${currentUserName.split(" ")[0] || "Il mio"} (tu)`}
              </button>
              {colleagues.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={forUser === c.id}
                  title={c.name}
                  onClick={() => setForUser(c.id)}
                  className={chip(forUser === c.id)}
                >
                  {calendarLabel(c.name, [currentUserName, ...colleagues.map((x) => x.name)])}
                </button>
              ))}
            </div>
          </div>
        )}

        <div role="group" aria-label="Tipo di evento" className="flex flex-col gap-2.5">
          <span className={LABEL}>Tipo di evento</span>
          <div className="flex flex-wrap gap-2">
            {EVENT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={preset === p.id}
                onClick={() => applyPreset(p.id)}
                className={chip(preset === p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {!linked && <AutoscuolaField value={picked} onChange={pickAutoscuola} />}

        <label className="flex flex-col gap-2">
          <span className={LABEL}>Titolo</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={fill(EVENT_PRESETS.find((p) => p.id === preset)!.titleTemplate)}
            className={FIELD}
          />
        </label>

        <div role="group" aria-label="Durata" className="flex flex-col gap-2.5">
          <span className={LABEL}>Durata</span>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={minutes === d}
                onClick={() => setEnd(addMinutes(start, d))}
                className={chip(minutes === d)}
              >
                {d} minuti
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <DateTimeField label="Inizio" value={start} onChange={changeStart} />
          <DateTimeField label="Fine" side="right" value={end} onChange={setEnd} />
        </div>

        <>
            <div className="flex flex-col gap-2">
              <span className={LABEL}>Ospiti</span>
              <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-[14px] px-2 py-1.5 shadow-[inset_0_0_0_1px_var(--c-dddddd)] transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_1.5px_var(--c-111111)]">
                {guests.map((g) => (
                  <span
                    key={g}
                    className="inline-flex h-[30px] max-w-full items-center gap-1 rounded-full bg-[color:var(--c-f0f0f0)] pr-1 pl-3 text-[14px] text-[color:var(--c-222222)]"
                  >
                    <span className="truncate">{g}</span>
                    <button
                      type="button"
                      onClick={() => setGuests(guests.filter((x) => x !== g))}
                      aria-label={`Togli ${g}`}
                      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[color:var(--c-6a6a6a)] hover:text-[color:var(--c-111111)] ${FOCUS}`}
                    >
                      <Icon paths={PATHS.x} size={14} stroke={2} />
                    </button>
                  </span>
                ))}
                <input
                  type="email"
                  value={guestDraft}
                  onChange={(e) => setGuestDraft(e.target.value)}
                  onBlur={addGuest}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== ",") return
                    e.preventDefault()
                    addGuest()
                  }}
                  placeholder="Aggiungi email e premi Invio"
                  aria-label="Aggiungi ospite"
                  className="h-[30px] min-w-[180px] flex-1 bg-transparent px-1.5 text-[14px] text-[color:var(--c-222222)] outline-none placeholder:text-[color:var(--c-9a9a9a)]"
                />
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={addMeetLink}
              onClick={() => setAddMeetLink((v) => !v)}
              className={`flex cursor-pointer items-center gap-3 rounded-[8px] text-left text-[15px] text-[color:var(--c-222222)] ${FOCUS}`}
            >
              <SwitchTrack on={addMeetLink} color="#3b3fb0" />
              <span className="flex items-center gap-2">
                <Icon paths={PATHS.video} size={18} className="text-[color:var(--c-6a6a6a)]" />
                Crea link Google Meet
              </span>
            </button>

            <label className="flex flex-col gap-2">
              <span className={LABEL}>
                Note <span className="font-medium text-[color:var(--c-8a8a8a)]">(facoltative)</span>
              </span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Aggiungi dettagli per l'invito"
                className="min-h-[88px] w-full resize-y rounded-[14px] bg-[color:var(--c-ffffff)] px-4 py-3 text-[15px] leading-[1.5] text-[color:var(--c-222222)] shadow-[inset_0_0_0_1px_var(--c-dddddd)] transition-shadow duration-150 outline-none placeholder:text-[color:var(--c-9a9a9a)] focus:shadow-[inset_0_0_0_1.5px_var(--c-111111)]"
              />
            </label>
          </>

        {error && (
          <p role="alert" className="text-[14px] font-medium text-[color:var(--c-c13515)]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={isPending} className={`h-12 px-[22px] text-[15px] ${OUTLINE_BUTTON}`}>
            Annulla
          </button>
          <button type="submit" disabled={isPending} aria-busy={isPending} className={`h-12 px-[22px] text-[15px] ${SOLID_BUTTON}`}>
            <Pending show={isPending}>Crea evento</Pending>
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/** Autoscuola da collegare (solo dal Calendario): ricerca per nome o città, facoltativa. */
function AutoscuolaField({ value, onChange }: { value: Linked | null; onChange: (value: Linked | null) => void }) {
  const listId = useId()
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<(Linked & { town: string; province: string })[]>([])
  const [active, setActive] = useState(0)

  useEffect(() => {
    const q = query.trim()
    if (value || q.length < 2) return
    let stale = false
    const t = setTimeout(async () => {
      const rows = await searchAutoscuole(q).catch(() => [])
      if (!stale) {
        setResults(rows)
        setActive(0)
      }
    }, 200)
    return () => {
      stale = true
      clearTimeout(t)
    }
  }, [query, value])

  const shown = query.trim().length >= 2 ? results : []

  return (
    <div className="flex flex-col gap-2">
      <span className={LABEL}>
        Autoscuola <span className="font-medium text-[color:var(--c-8a8a8a)]">(facoltativa)</span>
      </span>
      <div className="relative">
        <div className="flex h-11 items-center gap-2.5 rounded-[14px] bg-[color:var(--c-f7f7f7)] pr-2 pl-4 transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_1.5px_var(--c-111111)]">
          <Icon paths={PATHS.building} size={18} className="shrink-0 text-[color:var(--c-6a6a6a)]" />
          {value ? (
            <>
              <span className="min-w-0 flex-1 truncate text-[15px] text-[color:var(--c-222222)]">{value.name}</span>
              <span className="rounded-full bg-[color:var(--c-ffffff)] px-2.5 py-1 text-[12px] font-semibold text-[color:var(--c-222222)] shadow-[inset_0_0_0_1px_var(--c-dddddd)]">
                Collegata
              </span>
              <button
                type="button"
                onClick={() => {
                  onChange(null)
                  setQuery("")
                }}
                aria-label="Scollega autoscuola"
                className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[color:var(--c-6a6a6a)] hover:text-[color:var(--c-111111)] ${FOCUS}`}
              >
                <Icon paths={PATHS.x} size={14} stroke={2} />
              </button>
            </>
          ) : (
            <input
              type="text"
              role="combobox"
              aria-expanded={shown.length > 0}
              aria-controls={listId}
              aria-label="Autoscuola"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (!shown.length) return
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault()
                  setActive((i) => (i + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length)
                } else if (e.key === "Enter") {
                  e.preventDefault()
                  onChange(shown[active])
                }
              }}
              placeholder="Cerca il nome dell'autoscuola"
              className="h-10 min-w-0 flex-1 bg-transparent text-[15px] text-[color:var(--c-222222)] outline-none placeholder:text-[color:var(--c-9a9a9a)]"
            />
          )}
        </div>
        {!value && shown.length > 0 && (
          <div
            id={listId}
            role="listbox"
            className="absolute inset-x-0 top-[calc(100%+8px)] z-30 flex max-h-[280px] flex-col overflow-y-auto rounded-[20px] bg-[color:var(--c-ffffff)] p-1.5 shadow-[inset_0_0_0_1px_var(--c-dddddd),0_16px_40px_-16px_rgba(0,0,0,0.25)]"
          >
            {shown.map((r, i) => (
              <button
                key={r.id}
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => onChange(r)}
                className={`flex cursor-pointer flex-col rounded-[14px] px-3 py-2 text-left ${i === active ? "bg-[color:var(--c-f0f0f0)]" : ""}`}
              >
                <span className="truncate text-[15px] font-medium text-[color:var(--c-111111)]">{r.name}</span>
                <span className="text-[13px] text-[color:var(--c-8a8a8a)]">{`${r.town} (${r.province})`}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** Solo il nome; con un omonimo nome e cognome, come nel file («Gabriele Torta», «Aurora»). */
function calendarLabel(name: string, all: string[]) {
  const first = name.split(" ")[0]
  return all.filter((n) => n.split(" ")[0] === first).length > 1 ? name : first
}
