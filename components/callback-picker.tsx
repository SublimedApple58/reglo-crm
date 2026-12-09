"use client"

import { useId, useState } from "react"
import { CloseButton, Dialog, FOCUS, Icon, PATHS, Pending } from "@/components/sales-ui"
import { CALLBACK_CONTACTS, type CallbackContact, callbackWall, clampTimePart, defaultCallback } from "@/lib/callback"
import { MONTHS_IT } from "@/lib/constants"
import { wallFromInstant } from "@/lib/rome-time"

// «Prossimo richiamo» (specifiche, sezione 5), misure di Main.dc.html e Dettaglio.dc.html, 1:1.
// Un solo pezzo per scheda, Pipeline e Focus: Titolare/Receptionist, calendario del mese, ore e minuti, Conferma.

const WEEKDAYS = ["LUN", "MAR", "MER", "GIO", "VEN", "SAB", "DOM"]
const RED = "#e0301e"
const ROUND =
  "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[color:var(--c-ffffff)] text-[color:var(--c-222222)] shadow-[inset_0_0_0_1px_var(--c-dddddd)] transition-colors duration-150 hover:bg-[color:var(--c-f0f0f0)]"
const TIME =
  "h-10 w-14 rounded-[12px] bg-[color:var(--c-ffffff)] text-center text-[15px] text-[color:var(--c-111111)] tabular-nums shadow-[inset_0_0_0_1px_var(--c-dddddd)] outline-none transition-shadow duration-150 focus:shadow-[inset_0_0_0_1.5px_var(--c-111111)]"

const pad = (n: number) => String(n).padStart(2, "0")
const nowWall = () => wallFromInstant(new Date())

/** Titolare / Receptionist: ne è sempre attivo uno. */
export function ContactSwitch({
  value,
  onChange,
  size = "md",
}: {
  value: CallbackContact
  onChange: (value: CallbackContact) => void
  size?: "sm" | "md"
}) {
  return (
    <div role="radiogroup" aria-label="Con chi parlare" className="grid grid-cols-2 gap-2">
      {CALLBACK_CONTACTS.map((c) => {
        const on = value === c.id
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(c.id)}
            className={`cursor-pointer rounded-full font-semibold transition-colors duration-150 ${
              size === "sm" ? "h-10 px-3.5 text-[13px]" : "h-11 text-[14px]"
            } ${on ? "bg-[color:var(--c-111111)] text-[color:var(--c-on-ink)]" : "bg-[color:var(--c-ffffff)] text-[color:var(--c-222222)] shadow-[inset_0_0_0_1px_var(--c-dddddd)] hover:bg-[color:var(--c-f7f7f7)]"} ${FOCUS}`}
          >
            {c.label}
          </button>
        )
      })}
    </div>
  )
}

/** Calendario del mese con orario: giorni passati spenti, domenica in rosso, oggi cerchiato. */
export function CallbackCalendar({
  initial,
  onConfirm,
  isPending = false,
}: {
  /** Ora italiana "YYYY-MM-DDTHH:mm"; vuoto = oggi e l'ora successiva. */
  initial?: string | null
  onConfirm: (wall: string) => void
  isPending?: boolean
}) {
  const [today] = useState(() => nowWall().slice(0, 10))
  const [start] = useState(() =>
    initial ? { day: initial.slice(0, 10), h: initial.slice(11, 13), m: initial.slice(14, 16) } : defaultCallback(nowWall())
  )
  const [day, setDay] = useState(start.day < today ? today : start.day)
  const [h, setH] = useState(start.h)
  const [m, setM] = useState(start.m)
  const [view, setView] = useState(() => ({ y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)) - 1 }))

  const lead = (new Date(Date.UTC(view.y, view.m, 1)).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate()
  const move = (delta: number) =>
    setView((v) => {
      const n = v.m + delta
      return { y: v.y + Math.floor(n / 12), m: ((n % 12) + 12) % 12 }
    })

  return (
    <div role="group" aria-label="Scegli data e orario" className="w-full rounded-[28px] bg-[color:var(--c-ffffff)] p-4 shadow-[inset_0_0_0_1px_var(--c-dddddd)]">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => move(-1)} aria-label="Mese precedente" className={`${ROUND} ${FOCUS}`}>
          <Icon paths={["M15 6l-6 6l6 6"]} size={16} />
        </button>
        <span className="text-[15px] font-semibold text-[color:var(--c-111111)] capitalize">
          {MONTHS_IT[view.m]} {view.y}
        </span>
        <button type="button" onClick={() => move(1)} aria-label="Mese successivo" className={`${ROUND} ${FOCUS}`}>
          <Icon paths={["M9 6l6 6l-6 6"]} size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((w, i) => (
          <span
            key={w}
            className="h-7 text-[11px] leading-7 font-semibold tracking-[0.4px]"
            style={{ color: i === 6 ? RED : "var(--c-8a8a8a)" }}
          >
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`v${i}`} className="h-[38px]" />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = i + 1
          const value = `${view.y}-${pad(view.m + 1)}-${pad(d)}`
          const sel = value === day
          const isToday = value === today
          const past = value < today
          const sunday = (lead + i) % 7 === 6
          return (
            <button
              key={value}
              type="button"
              disabled={past}
              onClick={() => setDay(value)}
              aria-label={`${d} ${MONTHS_IT[view.m]}`}
              aria-pressed={sel}
              className={`mx-auto h-[38px] w-[38px] rounded-full text-[14px] transition-colors duration-150 ${FOCUS} ${
                past ? "cursor-default" : "cursor-pointer"
              } ${
                sel
                  ? "bg-[color:var(--c-111111)] font-semibold text-[color:var(--c-on-ink)]"
                  : isToday
                    ? "font-semibold text-[color:var(--c-111111)] shadow-[inset_0_0_0_1.5px_var(--c-111111)]"
                    : past
                      ? "text-[color:var(--c-c4c4c4)]"
                      : "hover:bg-[color:var(--c-f0f0f0)]"
              }`}
              style={!sel && !isToday && !past ? { color: sunday ? RED : "var(--c-222222)" } : undefined}
            >
              {d}
            </button>
          )
        })}
      </div>
      <div className="my-3 h-px bg-[color:var(--c-efefef)]" />
      <div className="flex items-center gap-2">
        <span className="flex flex-1 items-center gap-2 text-[14px] text-[color:var(--c-6a6a6a)]">
          <Icon paths={PATHS.clock} size={18} />
          Orario
        </span>
        <input
          type="text"
          inputMode="numeric"
          maxLength={2}
          aria-label="Ore"
          value={h}
          onChange={(e) => setH(clampTimePart(e.target.value, 23))}
          className={TIME}
        />
        <span className="font-semibold text-[color:var(--c-111111)]">:</span>
        <input
          type="text"
          inputMode="numeric"
          maxLength={2}
          aria-label="Minuti"
          value={m}
          onChange={(e) => setM(clampTimePart(e.target.value, 59))}
          className={TIME}
        />
      </div>
      <button
        type="button"
        onClick={() => onConfirm(callbackWall(day, h, m))}
        disabled={isPending}
        aria-busy={isPending}
        className={`mt-3.5 flex h-11 w-full cursor-pointer items-center justify-center rounded-full bg-[color:var(--c-111111)] px-5 text-[14px] font-semibold text-[color:var(--c-on-ink)] transition-colors duration-150 hover:bg-[color:var(--c-2b2b2b)] disabled:cursor-default ${FOCUS}`}
      >
        <Pending show={isPending}>Conferma</Pending>
      </button>
    </div>
  )
}

/** Finestra «Prossimo richiamo» di Pipeline (e Focus): il calendario è già aperto, la X chiude senza salvare. */
export function CallbackDialog({
  initialContact = "titolare",
  initial,
  onConfirm,
  onClose,
  isPending = false,
}: {
  initialContact?: CallbackContact
  initial?: string | null
  onConfirm: (wall: string, contact: CallbackContact) => void
  onClose: () => void
  isPending?: boolean
}) {
  const titleId = useId()
  const [contact, setContact] = useState<CallbackContact>(initialContact)
  return (
    <Dialog labelledBy={titleId} onClose={onClose} locked={isPending} className="w-[480px]">
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-[22px] font-bold tracking-[-0.2px] text-[color:var(--c-111111)]">
            Prossimo richiamo
          </h2>
          <CloseButton onClick={onClose} disabled={isPending} />
        </div>
        <ContactSwitch value={contact} onChange={setContact} />
        <CallbackCalendar initial={initial} isPending={isPending} onConfirm={(wall) => onConfirm(wall, contact)} />
      </div>
    </Dialog>
  )
}
