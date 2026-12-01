"use client"

import { useId, useState, useTransition } from "react"
import { createCalendarEvent } from "@/lib/actions/calendar"
import { setFollowUp } from "@/lib/actions/autoscuole"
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

// «Nuovo meeting» della scheda autoscuola, alle misure del file di design (Dettaglio.dc.html).
// Crea l'evento su Google Calendar; il tipo «Follow up» passa invece da setFollowUp (15 minuti, niente ospiti).

const LABEL = "text-[14px] font-semibold text-[#222222]"
const chip = (on: boolean) =>
  `h-[38px] cursor-pointer rounded-full px-4 text-[14px] font-semibold transition-colors duration-150 ${FOCUS} ${
    on ? "bg-[#111111] text-white" : "bg-white text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] hover:bg-[#f0f0f0]"
  }`

export function MeetingDialog({
  autoscuola,
  colleagues,
  currentUserName,
  googleConnected,
  onClose,
}: {
  autoscuola: { id: string; name: string; email: string | null }
  colleagues: { id: string; name: string }[]
  currentUserName: string
  googleConnected: boolean
  onClose: () => void
}) {
  const titleId = useId()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const [forUser, setForUser] = useState<string | null>(null)
  const [preset, setPreset] = useState<EventPresetId>("custom")
  const [title, setTitle] = useState("")
  const [start, setStart] = useState(() => nextQuarter())
  const [end, setEnd] = useState(() => addMinutes(nextQuarter(), 60))
  const [guests, setGuests] = useState<string[]>(autoscuola.email ? [autoscuola.email] : [])
  const [guestDraft, setGuestDraft] = useState("")
  const [addMeetLink, setAddMeetLink] = useState(true)
  const [notes, setNotes] = useState("")

  const isFollowUp = preset === "follow_up"

  if (!googleConnected) {
    return (
      <Dialog labelledBy={titleId} onClose={onClose} className="w-[500px]">
        <h2 id={titleId} className="sr-only">
          Collega Google Calendar
        </h2>
        <GoogleConnectCard callbackUrl={`/autoscuola/${autoscuola.id}`} />
      </Dialog>
    )
  }

  function applyPreset(id: EventPresetId) {
    const next = EVENT_PRESETS.find((p) => p.id === id)!
    const previous = EVENT_PRESETS.find((p) => p.id === preset)!
    const fill = (template: string) => template.replace("{autoscuola}", autoscuola.name)
    setError("")
    setPreset(id)
    setAddMeetLink(next.meet)
    setEnd(addMinutes(start, next.duration))
    // Il titolo scritto a mano resta; quello del tipo precedente si sostituisce
    if (!title.trim() || title === fill(previous.titleTemplate)) setTitle(fill(next.titleTemplate))
  }

  function changeStart(value: string) {
    const minutes = (storedFromWall(end).getTime() - storedFromWall(start).getTime()) / 60_000
    setStart(value)
    setEnd(addMinutes(value, Math.max(15, minutes)))
  }

  function withDraft() {
    const email = guestDraft.trim().replace(/,$/, "")
    return email.includes("@") && !guests.includes(email) ? [...guests, email] : guests
  }

  function addGuest() {
    if (guestDraft.trim() && !guestDraft.includes("@")) return
    setGuests(withDraft())
    setGuestDraft("")
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isPending) return
    setError("")
    if (!isFollowUp && end <= start) {
      setError("La fine deve essere dopo l’inizio.")
      return
    }
    startTransition(async () => {
      try {
        if (isFollowUp) {
          await setFollowUp(autoscuola.id, start)
        } else {
          await createCalendarEvent({
            title: title.trim() || `Meeting con ${autoscuola.name}`,
            description: notes.trim() || undefined,
            startDateTime: instantFromWall(start).toISOString(),
            endDateTime: instantFromWall(end).toISOString(),
            guests: withDraft(),
            addMeetLink,
            autoscuolaId: autoscuola.id,
            forUserId: forUser ?? undefined,
          })
        }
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
          <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.2px] text-[#111111]">
            Nuovo meeting
          </h2>
          <CloseButton onClick={onClose} disabled={isPending} />
        </div>

        {/* Il follow up si crea sempre sul proprio calendario */}
        {colleagues.length > 0 && !isFollowUp && (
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
                {p.id === "follow_up" ? "Follow up" : p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className={LABEL}>Autoscuola</span>
          <div className="flex h-11 items-center gap-2.5 rounded-[14px] bg-[#f7f7f7] pr-2 pl-4">
            <Icon paths={PATHS.building} size={18} className="text-[#6a6a6a]" />
            <span className="min-w-0 flex-1 truncate text-[15px] text-[#222222]">{autoscuola.name}</span>
            <span className="rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-[#222222] shadow-[inset_0_0_0_1px_#dddddd]">
              Collegata
            </span>
          </div>
        </div>

        {!isFollowUp && (
          <label className="flex flex-col gap-2">
            <span className={LABEL}>Titolo</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`Meeting con ${autoscuola.name}`}
              className={FIELD}
            />
          </label>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <DateTimeField label={isFollowUp ? "Quando" : "Inizio"} value={start} onChange={changeStart} />
          {!isFollowUp && <DateTimeField label="Fine" side="right" value={end} onChange={setEnd} />}
        </div>

        {isFollowUp ? (
          <p className="text-[14px] leading-[1.5] text-[#6a6a6a]">
            Dura 15 minuti, va sul tuo Google Calendar e sposta l’autoscuola in «Follow up».
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <span className={LABEL}>Ospiti</span>
              <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-[14px] px-2 py-1.5 shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-150 focus-within:shadow-[inset_0_0_0_1.5px_#111111]">
                {guests.map((g) => (
                  <span
                    key={g}
                    className="inline-flex h-[30px] max-w-full items-center gap-1 rounded-full bg-[#f0f0f0] pr-1 pl-3 text-[14px] text-[#222222]"
                  >
                    <span className="truncate">{g}</span>
                    <button
                      type="button"
                      onClick={() => setGuests(guests.filter((x) => x !== g))}
                      aria-label={`Togli ${g}`}
                      className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#6a6a6a] hover:text-[#111111] ${FOCUS}`}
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
                  className="h-[30px] min-w-[180px] flex-1 bg-transparent px-1.5 text-[14px] text-[#222222] outline-none placeholder:text-[#9a9a9a]"
                />
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={addMeetLink}
              onClick={() => setAddMeetLink((v) => !v)}
              className={`flex cursor-pointer items-center gap-3 rounded-[8px] text-left text-[15px] text-[#222222] ${FOCUS}`}
            >
              <SwitchTrack on={addMeetLink} />
              <span className="flex items-center gap-2">
                <Icon paths={PATHS.video} size={18} className="text-[#6a6a6a]" />
                Crea link Google Meet
              </span>
            </button>

            <label className="flex flex-col gap-2">
              <span className={LABEL}>
                Note <span className="font-medium text-[#8a8a8a]">(facoltative)</span>
              </span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Aggiungi dettagli per l'invito"
                className="min-h-[88px] w-full resize-y rounded-[14px] bg-white px-4 py-3 text-[15px] leading-[1.5] text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-shadow duration-150 outline-none placeholder:text-[#9a9a9a] focus:shadow-[inset_0_0_0_1.5px_#111111]"
              />
            </label>
          </>
        )}

        {error && (
          <p role="alert" className="text-[14px] font-medium text-[#c13515]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={isPending} className={`h-12 px-[22px] text-[15px] ${OUTLINE_BUTTON}`}>
            Annulla
          </button>
          <button type="submit" disabled={isPending} aria-busy={isPending} className={`h-12 px-[22px] text-[15px] ${SOLID_BUTTON}`}>
            <Pending show={isPending}>{isFollowUp ? "Crea follow up" : "Crea evento"}</Pending>
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/** Solo il nome; con un omonimo nome e cognome, come nel file («Gabriele Torta», «Aurora»). */
function calendarLabel(name: string, all: string[]) {
  const first = name.split(" ")[0]
  return all.filter((n) => n.split(" ")[0] === first).length > 1 ? name : first
}
