"use client"

import { useMemo, useState, useTransition } from "react"
import { bookDemo, refreshSlots } from "@/lib/actions/booking"
import { type DaySlots, type Duration, DURATIONS, bookingLabel, parseBooking } from "@/lib/booking"
import { FOCUS, Icon, PATHS, Pending, type Person, SalesAvatar, SelectMenu } from "@/components/sales-ui"

// Pagine pubbliche di prenotazione (/prenota e /prenota/<nome>), per telefono e computer.
// Copia della scheda Cal.com scelta da Gabriele (9/12/2026), misure prese dal suo screenshot:
// colonne 280 / 480 / 280, chi siamo (logo e foto attaccati), mese, orari del giorno.
// Pagina del team: orari di Aurora e Gabriele uniti, il prospect non sceglie con chi (decide il server).
// «Qualsiasi orario»: anche fuori dagli orari liberi, e allora arriva come richiesta da confermare.

type ByDuration = Record<Duration, DaySlots[]>
type Province = { code: string; name: string }

const EMPTY = { name: "", autoscuola: "", province: "", town: "", phone: "", email: "", notes: "", guests: "", website: "" }
const ENTER = "animate-in fade-in duration-200 ease-out"
const MONTH_NAMES = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
const GRID_DAYS = ["LUN", "MAR", "MER", "GIO", "VEN", "SAB", "DOM"]
const SHORT_DAYS = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"]
const GLOBE = ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M3.6 9h16.8", "M3.6 15h16.8", "M11.5 3a17 17 0 0 0 0 18", "M12.5 3a17 17 0 0 1 0 18"]
const INFO = ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M12 9h.01", "M11 12h1v4h1"]
const CARD = "rounded-[12px] bg-white shadow-[inset_0_0_0_1px_#e5e5e5]"
const TITLE = "Analisi Strategica Autoscuola"
const DESCRIPTION =
  "In questa consulenza analizzeremo come funziona oggi la tua autoscuola, capiremo dove si perdono tempo e opportunità e ti mostreremo interventi pratici per semplificare i processi e migliorare i risultati."

/** Oggi in Italia, «YYYY-MM-DD». */
const todayRome = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date())

/** Celle del mese «YYYY-MM», da lunedì: null per i giorni prima dell'1. */
function monthCells(month: string) {
  const [y, m] = month.split("-").map(Number)
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)]
}

const LONG_DAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"]

/** «venerdì 11 dicembre 2026». */
function longDate(day: string) {
  const d = new Date(`${day}T00:00:00.000Z`)
  return `${LONG_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** «09:30» + 45 minuti = «10:15». */
function addClock(t: string, minutes: number) {
  const [h, m] = t.split(":").map(Number)
  const total = h * 60 + m + minutes
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`
}

/** «09:30» oppure «9:30am». */
function clock(t: string, h12: boolean) {
  if (!h12) return t
  const [h, m] = t.split(":").map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`
}

/** Due o tre opzioni in una capsula grigia, quella scelta in bianco (durata, 12h / 24 ore). */
function Toggle<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-[8px] bg-[#f3f3f3] p-[2px]">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`h-[25px] cursor-pointer rounded-[6px] px-2 text-[14px] leading-none tabular-nums transition-colors duration-150 ${FOCUS} ${
              on ? "bg-white font-medium text-[#111111] shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_rgba(0,0,0,0.04)]" : "text-[#8a8a8a] hover:text-[#222222]"
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Logo Reglo e foto del team, attaccati come in Cal.com. */
function Faces({ people }: { people: Person[] }) {
  return (
    <div className="flex items-center">
      <span className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full bg-[#111111] ring-2 ring-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/reglo-logo.png" alt="" width={22} height={22} className="h-[22px] w-[22px] invert" />
      </span>
      {people.map((p, i) => (
        <span key={p.id} className="-ml-2.5 flex rounded-full ring-2 ring-white" style={{ zIndex: 9 - i }}>
          <SalesAvatar person={p} size={40} />
        </span>
      ))}
    </div>
  )
}

function MetaRow({ icon, children }: { icon: string[] | React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-6 items-center gap-2 text-[14px] leading-5 font-medium text-[#222222]">
      {Array.isArray(icon) ? <Icon paths={icon} size={16} className="shrink-0 text-[#6a6a6a]" /> : icon}
      {children}
    </div>
  )
}

export function PrenotaClient({
  slug,
  people,
  slots: initialSlots,
  any,
  provinces,
}: {
  slug: string
  people: Person[]
  slots: ByDuration
  any: ByDuration
  provinces: Province[]
}) {
  const [slotsBy, setSlotsBy] = useState(initialSlots)
  const [minutes, setMinutes] = useState<Duration>(45)
  const [anyTime, setAnyTime] = useState(false)
  const [h12, setH12] = useState(false)
  const [day, setDay] = useState("")
  const [month, setMonth] = useState("")
  const [time, setTime] = useState("")
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState("")
  const [done, setDone] = useState<{ when: string; email: string; meetLink: string | null; request: boolean; salesName: string } | null>(null)
  const [showGuests, setShowGuests] = useState(false)
  const [isPending, startTransition] = useTransition()

  const free = slotsBy[minutes]
  const shown = anyTime ? any[minutes] : free
  const freeSet = useMemo(() => new Set(free.flatMap((d) => d.times.map((t) => `${d.day}T${t}`))), [free])
  const openDays = useMemo(() => new Set(shown.map((d) => d.day)), [shown])
  const activeDay = shown.find((d) => d.day === day) ?? shown[0] ?? null
  const months = useMemo(() => [...new Set(shown.map((d) => d.day.slice(0, 7)))], [shown])
  const today = todayRome()
  const shownMonth = months.includes(month) ? month : (activeDay?.day.slice(0, 7) ?? today.slice(0, 7))
  const monthIndex = months.indexOf(shownMonth)
  const start = activeDay && time ? `${activeDay.day}T${time}` : ""
  const isRequest = !!start && !freeSet.has(start)
  const provinceOptions = useMemo(
    () => [{ value: "", label: "Provincia", muted: true }, ...provinces.map((p) => ({ value: p.code, label: p.name }))],
    [provinces]
  )

  function set<K extends keyof typeof EMPTY>(key: K, value: string) {
    setError("")
    setForm((f) => ({ ...f, [key]: value }))
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!start || isPending) return
    const input = { ...form, slug, start, minutes, request: isRequest }
    const check = parseBooking(input, Object.fromEntries(provinces.map((p) => [p.code, p.name])))
    if (typeof check === "string") {
      setError(check)
      return
    }
    setError("")
    startTransition(async () => {
      const result = await bookDemo(input)
      if (result.ok) {
        setDone({ when: result.when, email: check.email, meetLink: result.meetLink, request: result.request, salesName: result.salesName })
        window.scrollTo({ top: 0, behavior: "smooth" })
        return
      }
      setError(result.error)
      if (result.taken) {
        const fresh = await refreshSlots(slug)
        if (fresh) setSlotsBy(fresh)
        setTime("")
      }
    })
  }


  // Colonna di sinistra: chi siamo, cosa si fa, quanto dura. Nel passo 1 come la scheda Cal.com del
  // calendario, nel passo 2 come quella del modulo (più larga, testo e righe più grandi).
  const info = (editable: boolean) => (
    <div>
      <Faces people={people} />
      <p className={`mt-2 font-medium text-[#6a6a6a] ${editable ? "text-[14px] leading-5" : "text-[15px] leading-[22px]"}`}>Reglo Srl</p>
      <h1 className="mt-1 text-[20px] leading-[25px] font-semibold text-[#111111]">{TITLE}</h1>
      <p className={`mt-3 text-[#4a4a4a] ${editable ? "text-[14px] leading-5" : "text-[15px] leading-[23px]"}`}>{DESCRIPTION}</p>
      {editable ? (
        <div className="mt-8 flex flex-col gap-3">
          <MetaRow icon={PATHS.clock}>
            <span className="flex items-center gap-2">
              <Toggle
                label="Durata"
                value={minutes}
                options={DURATIONS.map((d) => ({ value: d, label: String(d) }))}
                onChange={(v) => {
                  setMinutes(v)
                  setTime("")
                }}
              />
              <span className="font-normal text-[#6a6a6a]">min</span>
            </span>
          </MetaRow>
          <MetaRow icon={<MeetMark />}>Google Meet</MetaRow>
          <MetaRow icon={GLOBE}>Europe/Rome</MetaRow>
        </div>
      ) : (
        <div className="mt-9 flex flex-col gap-[18px] text-[15px] leading-[23px] text-[#222222]">
          <BigRow icon={<Icon paths={PATHS.calendar} size={18} className="text-[#6a6a6a]" />}>
            <span className="block">{longDate(start.slice(0, 10))}</span>
            <span className="block tabular-nums">
              {clock(start.slice(11, 16), h12)}–{clock(addClock(start.slice(11, 16), minutes), h12)}
            </span>
          </BigRow>
          <BigRow icon={<Icon paths={PATHS.clock} size={18} className="text-[#6a6a6a]" />}>{minutes} min</BigRow>
          <BigRow icon={<MeetMark />}>Google Meet</BigRow>
          <BigRow icon={<Icon paths={GLOBE} size={18} className="text-[#6a6a6a]" />}>Europe/Rome</BigRow>
        </div>
      )}
    </div>
  )

  if (done) {
    return (
      <Shell>
        <section key="done" className={`mx-auto w-full max-w-[600px] ${CARD} ${ENTER}`} aria-live="polite">
          <div className="flex flex-col items-center px-6 pt-10 pb-8 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#111111] text-white">
              <Icon paths={done.request ? PATHS.clock : PATHS.check} size={22} stroke={2.4} />
            </span>
            <h1 className="mt-5 text-[20px] leading-[25px] font-semibold text-[#111111]">
              {done.request ? "Richiesta inviata" : "La demo è in programma"}
            </h1>
            <p className="mt-2 max-w-[440px] text-[14px] leading-5 text-[#6a6a6a]">
              {done.request ? (
                "Questo orario è fuori dai nostri orari liberi: vi contattiamo a breve per confermarlo o proporvene uno vicino."
              ) : (
                <>
                  Vi abbiamo mandato l’invito di Google Calendar a <strong className="font-semibold text-[#222222]">{done.email}</strong>:
                  accettatelo così vi resta in agenda.
                </>
              )}
            </p>
          </div>
          <dl className="mx-6 grid grid-cols-[88px_1fr] gap-x-4 gap-y-4 border-t border-[#efefef] py-7 text-[14px] leading-5 sm:mx-10 sm:grid-cols-[120px_1fr]">
            <dt className="font-medium text-[#6a6a6a]">Cosa</dt>
            <dd className="m-0 text-[#111111]">
              {TITLE}
              {form.autoscuola.trim() ? ` · ${form.autoscuola.trim()}` : ""}
            </dd>
            <dt className="font-medium text-[#6a6a6a]">Quando</dt>
            <dd className="m-0 text-[#111111]">
              <span className="block first-letter:uppercase">{done.when}</span>
              <span className="text-[#6a6a6a]">{minutes} minuti{done.request ? ", da confermare" : ""}</span>
            </dd>
            <dt className="font-medium text-[#6a6a6a]">Chi</dt>
            <dd className="m-0 text-[#111111]">
              {done.salesName || "Reglo"}
              <span className="block text-[#6a6a6a]">{form.name.trim()}</span>
            </dd>
            <dt className="font-medium text-[#6a6a6a]">Dove</dt>
            <dd className="m-0">
              {done.meetLink ? (
                <a href={done.meetLink} target="_blank" rel="noreferrer" className={`font-semibold text-[#111111] underline underline-offset-2 ${FOCUS}`}>
                  Google Meet
                </a>
              ) : (
                <span className="text-[#111111]">Google Meet{done.request ? "" : ", il link è nell’invito"}</span>
              )}
            </dd>
          </dl>
          <p className="m-0 border-t border-[#efefef] px-6 py-5 text-center text-[14px] text-[#6a6a6a]">
            Dovete spostarla? Rispondete all’email o all’invito: la sistemiamo noi.
          </p>
        </section>
      </Shell>
    )
  }

  // Passo 2: i vostri dati, copia del modulo Cal.com (colonne 388 / 479)
  if (start) {
    return (
      <Shell>
        <form
          key="form"
          onSubmit={submit}
          noValidate
          aria-label="I vostri dati"
          className={`mx-auto grid w-full max-w-[867px] lg:grid-cols-[388px_1fr] ${CARD} ${ENTER}`}
        >
          <div className="border-b border-[#e5e5e5] p-7 lg:border-r lg:border-b-0">{info(false)}</div>
          <div className="p-7">
            {isRequest && (
              <p className="mb-5 rounded-[10px] bg-[#f3f3f3] px-3.5 py-2.5 text-[14px] leading-5 text-[#222222]">
                Questo orario è fuori dai nostri orari liberi: arriva come richiesta e ti confermiamo noi.
              </p>
            )}
            <div className="grid gap-4">
              <Field label="Il tuo nome" autoComplete="name" value={form.name} onChange={(v) => set("name", v)} />
              <Field label="Indirizzo email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={(v) => set("email", v)} />
              <label className="block">
                <Label required>Numero di telefono</Label>
                <span className={`flex h-9 overflow-hidden ${BOX}`}>
                  <span className="flex w-[52px] shrink-0 items-center justify-center border-r border-[#e1e1e1]">
                    <ItalyFlag />
                  </span>
                  <span className="pl-3.5 text-[16px] leading-9 text-[#8a8a8a] tabular-nums">+39</span>
                  <input
                    type="tel"
                    autoComplete="tel-national"
                    inputMode="tel"
                    value={form.phone}
                    onChange={(e) => set("phone", e.target.value)}
                    className="h-full min-w-0 flex-1 bg-transparent pr-3.5 pl-1.5 text-[16px] text-[#111111] outline-none"
                  />
                </span>
              </label>
              <Field label="Autoscuola" autoComplete="organization" value={form.autoscuola} onChange={(v) => set("autoscuola", v)} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label required>Provincia</Label>
                  <SelectMenu
                    label="Provincia"
                    value={form.province}
                    options={provinceOptions}
                    onChange={(v) => set("province", v)}
                    side="up"
                    check
                    buttonClass="h-9 w-full gap-2 rounded-[10px] pr-3 pl-3.5 text-[16px] font-normal"
                  />
                </div>
                <Field label="Città" autoComplete="address-level2" value={form.town} onChange={(v) => set("town", v)} />
              </div>
              <label className="block">
                <Label>Note aggiuntive</Label>
                <textarea
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  maxLength={600}
                  placeholder="Si prega di condividere tutto ciò che aiuterà a preparare il nostro incontro."
                  className={`block h-[81px] w-full resize-y px-3.5 py-2 text-[16px] leading-[23px] text-[#111111] outline-none placeholder:text-[#8a8a8a] ${BOX}`}
                />
              </label>
              {showGuests ? (
                <label className={`block ${ENTER}`}>
                  <Label>Ospiti</Label>
                  <input
                    type="text"
                    inputMode="email"
                    autoComplete="off"
                    value={form.guests}
                    onChange={(e) => set("guests", e.target.value)}
                    placeholder="Email, separate da una virgola"
                    className={`h-9 w-full px-3.5 text-[16px] text-[#111111] outline-none placeholder:text-[#8a8a8a] ${BOX}`}
                  />
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowGuests(true)}
                  className={`flex h-6 w-fit cursor-pointer items-center gap-2 rounded-[6px] text-[16px] font-medium text-[#111111] ${FOCUS}`}
                >
                  <Icon paths={USER_PLUS} size={18} className="text-[#4a4a4a]" />
                  Aggiungi ospiti
                </button>
              )}
              {/* Campo trappola per i bot: invisibile alle persone */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={form.website}
                onChange={(e) => set("website", e.target.value)}
                className="absolute -left-[9999px] h-px w-px opacity-0"
              />
            </div>
            <p className="mt-9 text-[14px] leading-[18px] text-[#6a6a6a]">
              Reglo Srl usa questi dati solo per organizzare l’incontro e ricontattarti. <span className="text-[#111111]">Niente newsletter.</span>
            </p>
            {error && (
              <p role="alert" className={`mt-3 text-[14px] font-medium text-[#c13515] ${ENTER}`}>
                {error}
              </p>
            )}
            <div className="mt-4 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setTime("")
                  setError("")
                }}
                disabled={isPending}
                className={`h-9 cursor-pointer rounded-[10px] px-3 text-[16px] font-medium text-[#111111] transition-colors duration-150 hover:bg-[#f3f3f3] ${FOCUS}`}
              >
                Indietro
              </button>
              <button
                type="submit"
                disabled={isPending}
                aria-busy={isPending}
                className={`h-9 cursor-pointer rounded-[10px] bg-[#111111] px-3.5 text-[16px] font-medium text-white transition-colors duration-150 enabled:hover:bg-[#2b2b2b] disabled:cursor-default ${FOCUS}`}
              >
                <Pending show={isPending}>{isRequest ? "Invia richiesta" : "Conferma"}</Pending>
              </button>
            </div>
          </div>
        </form>
      </Shell>
    )
  }

  // Passo 1: durata, giorno e ora
  const [y, m] = shownMonth.split("-").map(Number)
  const dayDate = activeDay ? new Date(`${activeDay.day}T00:00:00.000Z`) : null
  const arrow = (on: boolean) =>
    `flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors duration-150 ${FOCUS} ${
      on ? "cursor-pointer text-[#222222] hover:bg-[#f3f3f3]" : "cursor-default text-[#cfcfcf]"
    }`

  return (
    <Shell>
      <section
        key="pick"
        className={`mx-auto grid w-full max-w-[1040px] lg:h-[528px] lg:grid-cols-[280px_480px_280px] ${CARD} ${ENTER}`}
        aria-label="Prenotate una demo"
      >
        <div className="border-b border-[#e5e5e5] p-6 lg:overflow-y-auto lg:border-r lg:border-b-0">{info(true)}</div>

        <div className="border-b border-[#e5e5e5] p-5 lg:border-b-0">
          {shown.length === 0 ? (
            <div className="flex h-full flex-col items-start justify-center gap-4">
              <p className="m-0 text-[15px] leading-6 text-[#222222]">Nelle prossime settimane non ci sono orari liberi.</p>
              <button
                type="button"
                onClick={() => setAnyTime(true)}
                className={`h-10 cursor-pointer rounded-[8px] bg-[#111111] px-4 text-[14px] font-semibold text-white ${FOCUS}`}
              >
                Chiedete un orario
              </button>
            </div>
          ) : (
            <>
              <div className="flex h-7 items-center justify-between">
                <h2 className="m-0 text-[16px] leading-5 font-semibold text-[#111111]">
                  {MONTH_NAMES[m - 1]} <span className="font-medium text-[#6a6a6a]">{y}</span>
                </h2>
                <div className="flex gap-1">
                  <button type="button" aria-label="Mese precedente" disabled={monthIndex <= 0} onClick={() => setMonth(months[monthIndex - 1])} className={arrow(monthIndex > 0)}>
                    <Icon paths={PATHS.left} size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="Mese successivo"
                    disabled={monthIndex < 0 || monthIndex >= months.length - 1}
                    onClick={() => setMonth(months[monthIndex + 1])}
                    className={arrow(monthIndex >= 0 && monthIndex < months.length - 1)}
                  >
                    <Icon paths={PATHS.right} size={16} />
                  </button>
                </div>
              </div>
              <div className="mt-[22px] grid grid-cols-7 gap-1 text-center">
                {GRID_DAYS.map((d) => (
                  <span key={d} className="h-5 text-[12px] leading-5 font-medium tracking-[1px] text-[#222222]">
                    {d}
                  </span>
                ))}
              </div>
              <div className="mt-[14px] grid grid-cols-7 gap-1">
                {monthCells(shownMonth).map((cell, i) => {
                  if (!cell) return <span key={`e${i}`} />
                  const open = openDays.has(cell)
                  const selected = open && cell === activeDay?.day
                  return (
                    <button
                      key={cell}
                      type="button"
                      disabled={!open}
                      aria-pressed={selected}
                      aria-label={bookingLabel(`${cell}T00:00`).replace(" alle 00:00", "")}
                      onClick={() => {
                        setDay(cell)
                        setError("")
                        // Sul telefono gli orari stanno sotto il calendario: li porta in vista
                        if (window.innerWidth < 1024) {
                          requestAnimationFrame(() => document.getElementById("orari")?.scrollIntoView({ behavior: "smooth", block: "start" }))
                        }
                      }}
                      className={`relative flex aspect-square items-center justify-center rounded-[8px] text-[15px] tabular-nums transition-colors duration-150 ${FOCUS} ${
                        selected
                          ? "bg-[#111111] font-medium text-white"
                          : open
                            ? "cursor-pointer bg-[#e8e8e8] font-medium text-[#111111] hover:shadow-[inset_0_0_0_1px_#111111]"
                            : "cursor-default text-[#6a6a6a]"
                      }`}
                    >
                      {Number(cell.slice(8))}
                      {cell === today && (
                        <span aria-hidden="true" className={`absolute top-[calc(50%+9px)] h-1 w-1 rounded-full ${selected ? "bg-white" : "bg-[#111111]"}`} />
                      )}
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>

        <div id="orari" className="flex min-h-0 scroll-mt-4 flex-col p-5 lg:border-l lg:border-[#e5e5e5] lg:pb-0">
          <div className="flex h-[29px] items-center justify-between">
            <h2 className="m-0 text-[16px] leading-5 font-semibold text-[#111111]">
              {dayDate ? (
                <>
                  {SHORT_DAYS[dayDate.getUTCDay()]} <span className="font-medium text-[#6a6a6a] tabular-nums">{dayDate.getUTCDate()}</span>
                </>
              ) : (
                "Orari"
              )}
            </h2>
            <Toggle
              label="Formato dell’ora"
              value={h12 ? "12" : "24"}
              options={[
                { value: "12", label: "12h" },
                { value: "24", label: "24 ore" },
              ]}
              onChange={(v) => setH12(v === "12")}
            />
          </div>

          <div className="mt-4 flex h-11 shrink-0 items-center gap-3 rounded-[8px] px-3 shadow-[inset_0_0_0_1px_#e5e5e5]">
            <button
              type="button"
              role="switch"
              aria-checked={anyTime}
              aria-label="Qualsiasi orario"
              onClick={() => {
                setAnyTime((v) => !v)
                setTime("")
              }}
              className={`relative h-[18px] w-[31px] shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${FOCUS} ${anyTime ? "bg-[#111111]" : "bg-[#e5e5e5]"}`}
            >
              <span
                className={`absolute top-[2px] left-[2px] h-[14px] w-[14px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)] transition-transform duration-200 ${
                  anyTime ? "translate-x-[13px]" : ""
                }`}
              />
            </button>
            <span className="flex-1 text-[14px] font-medium text-[#222222]">Qualsiasi orario</span>
            <span className="group relative flex">
              <button type="button" aria-label="Cosa vuol dire" className={`flex cursor-help rounded-full text-[#6a6a6a] ${FOCUS}`}>
                <Icon paths={INFO} size={16} />
              </button>
              <span
                role="tooltip"
                className="pointer-events-none absolute top-6 right-0 z-20 w-[220px] rounded-[8px] bg-[#111111] px-3 py-2 text-[13px] leading-[18px] text-white opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100"
              >
                Mostra anche gli orari fuori disponibilità: la prenotazione arriva come richiesta e vi confermiamo noi l’orario.
              </span>
            </span>
          </div>

          <div className="mt-3 border-t border-[#e5e5e5]" />

          {activeDay && (
            <div
              key={`${activeDay.day}-${minutes}-${anyTime}`}
              role="radiogroup"
              aria-label="Ora"
              className={`mt-3 grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1 lg:overflow-y-auto lg:p-px lg:pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${ENTER}`}
            >
              {activeDay.times.map((t) => {
                const isFree = freeSet.has(`${activeDay.day}T${t}`)
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={false}
                    aria-label={`${t}${isFree ? "" : ", su richiesta"}`}
                    onClick={() => {
                      setTime(t)
                      setError("")
                      window.scrollTo({ top: 0, behavior: "smooth" })
                    }}
                    className={`flex h-[37px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[8px] text-[14px] font-semibold tabular-nums shadow-[inset_0_0_0_1px_#e0e0e0] transition-shadow duration-150 hover:shadow-[inset_0_0_0_1px_#111111] ${FOCUS} ${
                      isFree ? "text-[#111111]" : "text-[#6a6a6a]"
                    }`}
                  >
                    <span aria-hidden="true" className={`h-2 w-2 rounded-full ${isFree ? "bg-[#22c98a]" : "shadow-[inset_0_0_0_1.5px_#b5b5b5]"}`} />
                    {clock(t, h12)}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </section>
    </Shell>
  )
}

/** Il quadratino a colori di Google Meet, come nell'ispirazione. */
function MeetMark() {
  return (
    <svg width="16" height="13" viewBox="0 0 87.5 72" aria-hidden="true" className="shrink-0">
      <path fill="#00832d" d="M49.5 36l8.53 9.75 11.47 7.33 2-17.02-2-16.64-11.69 6.44z" />
      <path fill="#0066da" d="M0 51.5V66c0 3.315 2.685 6 6 6h14.5l3-10.96-3-9.54-9.95-3z" />
      <path fill="#e94235" d="M20.5 0L0 20.5l10.55 3 9.95-3 2.95-9.41z" />
      <path fill="#2684fc" d="M20.5 20.5H0v31h20.5z" />
      <path fill="#00ac47" d="M82.6 8.68L69.5 19.42v33.66l13.16 10.79c1.97 1.54 4.85.135 4.85-2.37V11c0-2.535-2.945-3.925-4.91-2.32zM49.5 36v15.5h-29V72h43c3.315 0 6-2.685 6-6V53.08z" />
      <path fill="#ffba00" d="M63.5 0h-43v20.5h29V36l20-16.57V6c0-3.315-2.685-6-6-6z" />
    </svg>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f9f9f9] leading-[normal] text-[#222222]">
      <main className="flex flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-14">
        {children}
        {/* Firma sotto la scheda, come «Cal.com» nell'ispirazione */}
        <p className="m-0 mt-8 text-center text-[22px] leading-none font-bold tracking-[-0.6px] text-[#111111]">
          Reglo Srl<sup className="ml-px align-super text-[11px] font-semibold tracking-normal">®</sup>
        </p>
      </main>
    </div>
  )
}

/** Riquadro dei campi del modulo: bordo sottile e un filo d'ombra sotto, come Cal.com. */
const BOX = "rounded-[10px] bg-white shadow-[inset_0_0_0_1px_#e1e1e1,0_1px_2px_rgba(0,0,0,0.05)] focus-within:shadow-[inset_0_0_0_1.5px_#111111] focus:shadow-[inset_0_0_0_1.5px_#111111] transition-shadow duration-150"
const USER_PLUS = ["M6 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0", "M3 21v-2a4 4 0 0 1 4 -4h6a4 4 0 0 1 4 4v2", "M19 8v6", "M16 11h6"]

function Label({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <span className="mb-2.5 block text-[16px] leading-5 font-medium text-[#111111]">
      {children}
      {required && <span className="ml-1 text-[#c13515]">*</span>}
    </span>
  )
}

function BigRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="flex h-[23px] w-[18px] shrink-0 items-center justify-center">{icon}</span>
      <div>{children}</div>
    </div>
  )
}

function ItalyFlag() {
  return (
    <svg width="20" height="14" viewBox="0 0 3 2" aria-hidden="true" className="rounded-[2px]">
      <path fill="#009246" d="M0 0h1v2H0z" />
      <path fill="#fff" d="M1 0h1v2H1z" />
      <path fill="#ce2b37" d="M2 0h1v2H2z" />
    </svg>
  )
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  inputMode,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  autoComplete?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
}) {
  return (
    <label className="block">
      <Label required>{label}</Label>
      <input
        type={type}
        value={value}
        autoComplete={autoComplete}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)}
        className={`h-9 w-full px-3.5 text-[16px] text-[#111111] outline-none ${BOX}`}
      />
    </label>
  )
}
