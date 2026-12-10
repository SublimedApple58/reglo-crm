"use client"

import { useEffect, useId, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { bookDemo, refreshRescheduleSlots, refreshSlots, rescheduleBooking } from "@/lib/actions/booking"
import { addDays } from "@/lib/availability"
import { type DaySlots, type Duration, DURATIONS, bookingLabel, parseBooking } from "@/lib/booking"
import { FOCUS, Icon, PATHS, Pending, type Person, SalesAvatar } from "@/components/sales-ui"
import { DemoCard } from "@/components/pages/prenota-demo-client"
import dynamic from "next/dynamic"
import type { Country } from "@/components/phone-country"

// Prefissi e bandiere di tutti i paesi: caricati solo al passo del modulo
const PhoneCountry = dynamic(() => import("@/components/phone-country"), {
  ssr: false,
  loading: () => (
    <span className="flex h-full w-[64px] shrink-0 items-center justify-center border-r border-[#e1e1e1]">
      <ItalyFlag />
    </span>
  ),
})

// Pagine pubbliche di prenotazione (/prenota e /prenota/<nome>), per telefono e computer.
// Copia della scheda Cal.com scelta da Gabriele (9/12/2026), misure prese dal suo screenshot:
// colonne 280 / 480 / 280, chi siamo (logo e foto attaccati), mese, orari del giorno.
// Pagina del team: orari di Aurora e Gabriele uniti, il prospect non sceglie con chi (decide il server).
// «Qualsiasi orario»: anche fuori dagli orari liberi, e allora arriva come richiesta da confermare.
// Con `reschedule` è il «Riprogramma» di una demo già fissata (/prenota/demo/<token>/riprogramma):
// solo gli orari liberi del suo venditore, «Orario precedente» barrato, al posto del modulo il motivo.

type ByDuration = Record<Duration, DaySlots[]>
type Province = { code: string; name: string }

const EMPTY = { name: "", autoscuola: "", province: "", phone: "", email: "", notes: "", guests: "", website: "" }
const PRIVACY_URL = "https://www.reglo.it/privacy-policy"
const ENTER = "animate-in fade-in duration-200 ease-out"
const MONTH_NAMES = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
const GRID_DAYS = ["LUN", "MAR", "MER", "GIO", "VEN", "SAB", "DOM"]
const SHORT_DAYS = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"]
const CALENDAR_X = ["M13 21h-7a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v6.5", "M16 3v4", "M8 3v4", "M4 11h16", "M22 22l-5 -5", "M17 22l5 -5"]
const GLOBE = ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M3.6 9h16.8", "M3.6 15h16.8", "M11.5 3a17 17 0 0 0 0 18", "M12.5 3a17 17 0 0 1 0 18"]
const INFO = ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M12 9h.01", "M11 12h1v4h1"]
const MONTHS_SHORT = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]
/** Righe della vista Settimana: tutte le mezz'ore del giorno come Cal.com, alte 28 px (57 px l'ora). */
const ROWS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`)
const ROW = 28
/** Tratteggio delle ore non prenotabili, come Cal.com. */
const HATCH = { backgroundColor: "#f7f7f7", backgroundImage: "repeating-linear-gradient(135deg, transparent 0 7px, #e3e3e3 7px 8px)" }
export type View = "month" | "week" | "column"
const VIEWS: { id: View; label: string; icon: string[] }[] = [
  { id: "month", label: "Mese", icon: ["M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z", "M16 3v4", "M8 3v4", "M4 11h16"] },
  { id: "week", label: "Settimana", icon: ["M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z", "M3 9h18", "M3 15h18", "M9 3v18", "M15 3v18"] },
  { id: "column", label: "Colonne", icon: ["M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z", "M9 3v18", "M15 3v18"] },
]
export const CARD = "rounded-[12px] bg-white shadow-[inset_0_0_0_1px_#e5e5e5]"
export const TITLE = "Analisi Strategica Autoscuola"
const DESCRIPTION =
  "In questa consulenza analizzeremo come funziona oggi la tua autoscuola, capiremo dove si perdono tempo e opportunità e ti mostreremo interventi pratici per semplificare i processi e migliorare i risultati."

/** Ora italiana, «YYYY-MM-DD HH:mm». */
const nowRome = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" }).format(new Date())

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
export function longDate(day: string) {
  const d = new Date(`${day}T00:00:00.000Z`)
  return `${LONG_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** «09:30» + 45 minuti = «10:15». */
export function addClock(t: string, minutes: number) {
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
  layout = "month",
  reschedule,
}: {
  layout?: View
  reschedule?: { token: string; from: string; minutes: Duration }
  slug: string
  people: Person[]
  slots: ByDuration
  any: ByDuration
  provinces: Province[]
}) {
  const [slotsBy, setSlotsBy] = useState(initialSlots)
  const [viewChoice, setView] = useState<View>(layout)
  const [wide, setWide] = useState(true)
  const [weekStart, setWeekStart] = useState("")
  const router = useRouter()
  const [minutes, setMinutes] = useState<Duration>(reschedule?.minutes ?? 45)
  const [reason, setReason] = useState("")
  const [anyTime, setAnyTime] = useState(false)
  const [h12, setH12] = useState(false)
  const [day, setDay] = useState("")
  const [month, setMonth] = useState("")
  const [time, setTime] = useState("")
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState("")
  const [done, setDone] = useState<{ start: string; email: string; salesName: string } | null>(null)
  const [showGuests, setShowGuests] = useState(false)
  const [country, setCountry] = useState<Country>({ code: "IT", dial: "39" })
  const [consent, setConsent] = useState(false)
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
  // Settimana e Colonne solo da computer: sul telefono resta il Mese
  const view: View = wide ? viewChoice : "month"
  const weekFrom = weekStart || activeDay?.day || today
  const lastDay = any[minutes].at(-1)?.day ?? ""

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)")
    const update = () => setWide(mq.matches)
    update()
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [])

  // Settimana: si apre già scorsa a un'ora prima del primo orario della settimana (come Cal.com)
  const weekKey = `${viewChoice}|${weekStart}|${minutes}|${anyTime}`
  useEffect(() => {
    if (view !== "week") return
    const days = new Set(Array.from({ length: 7 }, (_, i) => addDays(weekFrom, i)))
    const firstTime = shown.filter((d) => days.has(d.day)).flatMap((d) => d.times).sort()[0] ?? "09:00"
    const hour = Math.max(0, Number(firstTime.slice(0, 2)) - 1)
    const row = document.getElementById(`riga-${String(hour).padStart(2, "0")}:00`)
    const grid = document.getElementById("griglia")
    if (row && grid) grid.scrollTop = row.offsetTop - 12
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekKey, view])

  function chooseView(v: View) {
    setView(v)
    const url = new URL(window.location.href)
    if (v === "month") url.searchParams.delete("vista")
    else url.searchParams.set("vista", v === "week" ? "settimana" : "colonne")
    window.history.replaceState(null, "", url)
  }
  const start = activeDay && time ? `${activeDay.day}T${time}` : ""
  const isRequest = !!start && !freeSet.has(start)
  const provinceOptions = useMemo(() => provinces.map((p) => ({ value: p.code, label: p.name })), [provinces])

  function set<K extends keyof typeof EMPTY>(key: K, value: string) {
    setError("")
    setForm((f) => ({ ...f, [key]: value }))
  }

  function submitReschedule(e: React.FormEvent) {
    e.preventDefault()
    if (!reschedule || !start || isPending) return
    setError("")
    startTransition(async () => {
      const result = await rescheduleBooking(reschedule.token, start, minutes, reason)
      if (result.ok) {
        router.push(`/prenota/demo/${reschedule.token}`)
        return
      }
      setError(result.error)
      if ("taken" in result && result.taken) {
        const fresh = await refreshRescheduleSlots(reschedule.token)
        if (fresh) setSlotsBy(fresh)
        setTime("")
      }
    })
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!start || isPending) return
    // Fuori dall'Italia il numero porta il prefisso davanti
    const phone = country.code === "IT" || !form.phone.trim() ? form.phone : `+${country.dial} ${form.phone.trim().replace(/^\+\d+\s*/, "")}`
    const input = { ...form, phone, consent, slug, start, minutes, request: isRequest }
    const check = parseBooking(input, Object.fromEntries(provinces.map((p) => [p.code, p.name])))
    if (typeof check === "string") {
      setError(check)
      return
    }
    setError("")
    startTransition(async () => {
      const result = await bookDemo(input)
      if (result.ok) {
        // Demo fissata: la sua pagina, con Riprogramma e Annulla (come Cal.com)
        if (result.token) {
          router.push(`/prenota/demo/${result.token}`)
          return
        }
        setDone({ start, email: check.email, salesName: result.salesName })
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
          {reschedule && (
            <div className="flex items-start gap-2 text-[14px] leading-5 font-medium text-[#222222]">
              <Icon paths={CALENDAR_X} size={16} className="mt-0.5 shrink-0 text-[#6a6a6a]" />
              <span>
                Orario precedente
                <span className="block font-normal text-[#6a6a6a] line-through first-letter:uppercase">{longDate(reschedule.from.slice(0, 10))}</span>
                <span className="block font-normal text-[#6a6a6a] line-through tabular-nums">{clock(reschedule.from.slice(11, 16), h12)}</span>
              </span>
            </div>
          )}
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
          {reschedule && (
            <BigRow icon={<Icon paths={CALENDAR_X} size={18} className="text-[#6a6a6a]" />}>
              <span className="block">Orario precedente</span>
              <span className="block text-[#6a6a6a] line-through first-letter:uppercase">{longDate(reschedule.from.slice(0, 10))}</span>
              <span className="block text-[#6a6a6a] line-through tabular-nums">{clock(reschedule.from.slice(11, 16), h12)}</span>
            </BigRow>
          )}
          <BigRow icon={<Icon paths={PATHS.clock} size={18} className="text-[#6a6a6a]" />}>{minutes} min</BigRow>
          <BigRow icon={<MeetMark />}>Google Meet</BigRow>
          <BigRow icon={<Icon paths={GLOBE} size={18} className="text-[#6a6a6a]" />}>Europe/Rome</BigRow>
        </div>
      )}
    </div>
  )

  if (done) {
    return (
      <Shell white>
        <DemoCard
          view={{
            token: null,
            state: "request",
            start: done.start,
            minutes,
            name: form.name.trim(),
            email: done.email,
            guests: [],
            autoscuola: form.autoscuola.trim(),
            meetLink: null,
            sales: { name: done.salesName, email: "", slug: null },
            cancelReason: null,
            cancelledBy: "",
          }}
          footer="Per qualsiasi cosa rispondete all’email che vi abbiamo mandato."
        />
      </Shell>
    )
  }

  // Riprogramma, passo 2: il nuovo orario a sinistra, il motivo a destra (come Cal.com)
  if (start && reschedule) {
    return (
      <Shell>
        <form
          key="reschedule"
          onSubmit={submitReschedule}
          noValidate
          aria-label="Conferma il nuovo orario"
          className={`mx-auto grid w-full max-w-[867px] lg:grid-cols-[388px_1fr] ${CARD} ${ENTER}`}
        >
          <div className="border-b border-[#e5e5e5] p-7 lg:border-r lg:border-b-0">{info(false)}</div>
          <div className="flex flex-col p-7">
            <label className="block">
              <Label>Motivo della riprogrammazione</Label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                placeholder="Fateci sapere perché spostate la demo"
                className={`block h-[81px] w-full resize-y px-3.5 py-2 text-[16px] leading-[23px] text-[#111111] outline-none placeholder:text-[#8a8a8a] ${BOX}`}
              />
            </label>
            <div className="mt-auto pt-9">
              {error && (
                <p role="alert" className={`mb-3 text-[14px] font-medium text-[#c13515] ${ENTER}`}>
                  {error}
                </p>
              )}
              <div className="flex items-center justify-end gap-3">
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
                  <Pending show={isPending}>Riprogramma</Pending>
                </button>
              </div>
            </div>
          </div>
        </form>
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
              <div className="relative">
                <Label required>Numero di telefono</Label>
                <span className={`flex h-9 overflow-hidden ${BOX}`}>
                  <PhoneCountry value={country} onChange={setCountry} />
                  <span className="pl-3.5 text-[16px] leading-9 text-[#8a8a8a] tabular-nums">+{country.dial}</span>
                  <input
                    type="tel"
                    autoComplete="tel-national"
                    inputMode="tel"
                    aria-label="Numero di telefono"
                    value={form.phone}
                    onChange={(e) => set("phone", e.target.value)}
                    className="h-full min-w-0 flex-1 bg-transparent pr-3.5 pl-1.5 text-[16px] text-[#111111] outline-none"
                  />
                </span>
              </div>
              <Field label="Autoscuola" autoComplete="organization" value={form.autoscuola} onChange={(v) => set("autoscuola", v)} />
              <div>
                <Label>Provincia</Label>
                <Combo label="Provincia" placeholder="Scrivi per cercare" value={form.province} options={provinceOptions} onChange={(v) => set("province", v)} />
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
            <label className="mt-8 flex cursor-pointer items-start gap-3 text-[14px] leading-5 text-[#4a4a4a]">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="peer sr-only" />
              <span
                aria-hidden="true"
                className={`mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#111111] ${
                  consent ? "bg-[#111111] text-white" : "bg-white shadow-[inset_0_0_0_1.5px_#cfcfcf]"
                }`}
              >
                {consent && <Icon paths={PATHS.check} size={13} stroke={3} />}
              </span>
              <span>
                Acconsento al trattamento dei dati personali per comunicazioni da Reglo in conformità con la{" "}
                <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className="text-[#111111] underline underline-offset-2">
                  privacy policy
                </a>{" "}
                di Reglo.
              </span>
            </label>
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

  // Passo 1: durata, giorno e ora. Tre viste come Cal.com: Mese (scheda), Settimana (griglia oraria),
  // Colonne (gli orari di più giorni affiancati). Settimana e Colonne solo da computer.
  const [y, m] = shownMonth.split("-").map(Number)
  const dayDate = activeDay ? new Date(`${activeDay.day}T00:00:00.000Z`) : null
  const arrow = (on: boolean) =>
    `flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors duration-150 ${FOCUS} ${
      on ? "cursor-pointer text-[#222222] hover:bg-[#f3f3f3]" : "cursor-default text-[#cfcfcf]"
    }`

  function pickTime(d: string, t: string) {
    setDay(d)
    setTime(t)
    setError("")
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const monthNav = (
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
  )

  const monthGrid = (
    <>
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
                setWeekStart(cell)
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
              {cell === today && <span aria-hidden="true" className={`absolute top-[calc(50%+9px)] h-1 w-1 rounded-full ${selected ? "bg-white" : "bg-[#111111]"}`} />}
            </button>
          )
        })}
      </div>
    </>
  )

  const hourToggle = (
    <Toggle
      label="Formato dell’ora"
      value={h12 ? "12" : "24"}
      options={[
        { value: "12", label: "12h" },
        { value: "24", label: "24 ore" },
      ]}
      onChange={(v) => setH12(v === "12")}
    />
  )

  const viewSwitch = (
    <div role="radiogroup" aria-label="Vista" className="hidden rounded-[8px] p-[2px] shadow-[inset_0_0_0_1px_#e5e5e5] lg:flex">
      {VIEWS.map((v) => {
        const on = v.id === view
        return (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={v.label}
            title={v.label}
            onClick={() => chooseView(v.id)}
            className={`flex h-[27px] w-8 cursor-pointer items-center justify-center rounded-[6px] transition-colors duration-150 ${FOCUS} ${
              on ? "bg-white text-[#111111] shadow-[inset_0_0_0_1.5px_#4a4a4a]" : "text-[#8a8a8a] hover:text-[#222222]"
            }`}
          >
            <Icon paths={v.icon} size={16} />
          </button>
        )
      })}
    </div>
  )

  const anyBar = reschedule ? null : (
    <div className="flex h-11 shrink-0 items-center gap-3 rounded-[8px] px-3 shadow-[inset_0_0_0_1px_#e5e5e5]">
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
          className="pointer-events-none absolute top-6 right-0 z-30 w-[220px] rounded-[8px] bg-[#111111] px-3 py-2 text-[13px] leading-[18px] text-white opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100"
        >
          Mostra anche gli orari fuori disponibilità: la prenotazione arriva come richiesta e ti confermiamo noi l’orario.
        </span>
      </span>
    </div>
  )

  const slotButton = (d: string, t: string, extra = "") => {
    const isFree = freeSet.has(`${d}T${t}`)
    return (
      <button
        key={`${d}${t}`}
        type="button"
        aria-label={`${bookingLabel(`${d}T${t}`)}${isFree ? "" : ", su richiesta"}`}
        onClick={() => pickTime(d, t)}
        className={`flex h-[37px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[8px] text-[14px] font-semibold tabular-nums shadow-[inset_0_0_0_1px_#e0e0e0] transition-shadow duration-150 hover:shadow-[inset_0_0_0_1px_#111111] ${FOCUS} ${
          isFree ? "text-[#111111]" : "text-[#6a6a6a]"
        } ${extra}`}
      >
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${isFree ? "bg-[#3B8EFD]" : "shadow-[inset_0_0_0_1.5px_#b5b5b5]"}`} />
        {clock(t, h12)}
      </button>
    )
  }

  const emptyState = (
    <div className="flex h-full flex-col items-start justify-center gap-4">
      <p className="m-0 text-[15px] leading-6 text-[#222222]">Nelle prossime settimane non ci sono orari liberi.</p>
      {!reschedule && <button type="button" onClick={() => setAnyTime(true)} className={`h-10 cursor-pointer rounded-[8px] bg-[#111111] px-4 text-[14px] font-semibold text-white ${FOCUS}`}>
        Chiedi un orario
      </button>}
    </div>
  )

  if (view !== "month") {
    // Settimana e Colonne: a tutta pagina, colonna di sinistra con il mese sotto
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekFrom, i))
    const shownByDay = new Map(shown.map((d) => [d.day, new Set(d.times)]))
    const columns = weekDays.filter((d) => shownByDay.has(d))
    const first = new Date(`${weekDays[0]}T00:00:00.000Z`)
    const last = new Date(`${weekDays[6]}T00:00:00.000Z`)
    const range =
      first.getUTCMonth() === last.getUTCMonth()
        ? `${MONTHS_SHORT[first.getUTCMonth()]} ${first.getUTCDate()}- ${last.getUTCDate()},`
        : `${MONTHS_SHORT[first.getUTCMonth()]} ${first.getUTCDate()} – ${MONTHS_SHORT[last.getUTCMonth()]} ${last.getUTCDate()},`
    const canPrev = weekFrom > today
    const canNext = !!lastDay && weekDays[6] < lastDay
    const nowWall = nowRome()
    const nowTop = (() => {
      const [hh, mm] = nowWall.slice(11, 16).split(":").map(Number)
      return ((hh * 60 + mm) / 30) * ROW
    })()
    const todayIndex = weekDays.indexOf(nowWall.slice(0, 10))

    return (
      <div key={`view-${view}`} className={`flex h-screen overflow-hidden bg-white leading-[normal] text-[#222222] ${ENTER}`}>
        <aside className="h-screen w-[412px] shrink-0 overflow-y-auto border-r border-[#e5e5e5] px-6 pt-6 pb-8">
          {info(true)}
          <div className="mt-12">
            {monthNav}
            {monthGrid}
          </div>
        </aside>
        <main className="flex h-screen min-w-0 flex-1 flex-col">
          <header className="z-20 flex h-[67px] shrink-0 items-center gap-6 border-b border-[#e5e5e5] bg-white px-5">
            <h2 className="m-0 text-[16px] leading-5 font-semibold text-[#111111] tabular-nums">
              {range} <span className="font-medium text-[#6a6a6a]">{last.getUTCFullYear()}</span>
            </h2>
            <div className="flex gap-1">
              <button type="button" aria-label="Settimana precedente" disabled={!canPrev} onClick={() => setWeekStart(addDays(weekFrom, -7) < today ? today : addDays(weekFrom, -7))} className={arrow(canPrev)}>
                <Icon paths={PATHS.left} size={16} />
              </button>
              <button type="button" aria-label="Settimana successiva" disabled={!canNext} onClick={() => setWeekStart(addDays(weekFrom, 7))} className={arrow(canNext)}>
                <Icon paths={PATHS.right} size={16} />
              </button>
            </div>
            <div className="ml-auto flex items-center gap-3">
              {hourToggle}
              {viewSwitch}
            </div>
          </header>

          {view === "week" ? (
            <div className="flex min-h-0 flex-1 flex-col">
              {anyBar ? <div className="shrink-0 px-6 pt-3.5 pb-6">{anyBar}</div> : <div className="h-3.5 shrink-0" />}
              <div className="grid shrink-0 grid-cols-[62px_repeat(7,1fr)] border-b border-[#e5e5e5] bg-white [scrollbar-gutter:stable]">
                <span />
                {weekDays.map((d) => {
                  const dd = new Date(`${d}T00:00:00.000Z`)
                  return (
                    <span key={d} className="flex h-10 items-center justify-center gap-2 text-[12px] font-medium tracking-[0.8px] text-[#4a4a4a] uppercase tabular-nums">
                      {SHORT_DAYS[dd.getUTCDay()]} <span className={d === today ? "font-semibold text-[#111111]" : ""}>{dd.getUTCDate()}</span>
                    </span>
                  )
                })}
              </div>
              <div id="griglia" className="relative grid min-h-0 flex-1 grid-cols-[62px_repeat(7,1fr)] overflow-y-auto pt-3 [scrollbar-gutter:stable]">
                <div>
                  {ROWS.map((t) => (
                    <div key={t} id={`riga-${t}`} style={{ height: ROW }} className="relative">
                      {t.endsWith(":00") && t !== "00:00" && (
                        <span className="absolute -top-[8px] right-2 text-[13px] leading-4 text-[#6a6a6a] tabular-nums">{clock(t, h12)}</span>
                      )}
                    </div>
                  ))}
                </div>
                {weekDays.map((d) => {
                  const times = shownByDay.get(d)
                  return (
                    <div key={d} className="border-l border-[#e5e5e5]">
                      {ROWS.map((t) => {
                        const open = !!times?.has(t)
                        const free = freeSet.has(`${d}T${t}`)
                        const line = t.endsWith(":00") && t !== "00:00" ? "border-t border-[#e5e5e5]" : ""
                        return open ? (
                          <button
                            key={t}
                            type="button"
                            aria-label={`${bookingLabel(`${d}T${t}`)}${free ? "" : ", su richiesta"}`}
                            onClick={() => pickTime(d, t)}
                            style={{ height: ROW, ...(free ? {} : HATCH) }}
                            className={`group block w-full cursor-pointer ${line} ${FOCUS}`}
                          >
                            <span className="m-px flex h-[calc(100%-2px)] items-center justify-center rounded-[6px] bg-[#111111] text-[12px] font-semibold text-white tabular-nums opacity-0 transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100">
                              {clock(t, h12)}
                            </span>
                          </button>
                        ) : (
                          <div key={t} aria-hidden="true" style={{ height: ROW, ...HATCH }} className={line} />
                        )
                      })}
                    </div>
                  )
                })}
                {todayIndex >= 0 && nowTop !== null && (
                  <div aria-hidden="true" className="pointer-events-none absolute right-0 left-[62px] h-px bg-[#111111]" style={{ top: nowTop + 12 }}>
                    <span className="absolute -top-[8px] -left-[54px] bg-white px-0.5 text-[13px] leading-4 font-medium text-[#111111] tabular-nums">{clock(nowWall.slice(11, 16), h12)}</span>
                    <span className="absolute -top-[4px] left-0 h-[9px] w-px bg-[#111111]" />
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8">
              <div className="grid gap-4 pt-4 pb-3" style={{ gridTemplateColumns: `repeat(${Math.max(columns.length, 1)}, minmax(0, 1fr))` }}>
                {columns.map((d) => {
                  const dd = new Date(`${d}T00:00:00.000Z`)
                  return (
                    <span key={d} className="text-center text-[12px] font-medium tracking-[0.6px] text-[#4a4a4a] uppercase tabular-nums">
                      {SHORT_DAYS[dd.getUTCDay()]} {dd.getUTCDate()}
                    </span>
                  )
                })}
              </div>
              {anyBar}
              <div className="mt-3 border-t border-[#e5e5e5]" />
              {columns.length === 0 ? (
                <p className="mt-8 text-[15px] text-[#222222]">In questi giorni non ci sono orari liberi: passa alla settimana dopo o accendi «Qualsiasi orario».</p>
              ) : (
                <div key={`${weekFrom}-${minutes}-${anyTime}`} className={`mt-4 grid gap-4 ${ENTER}`} style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
                  {columns.map((d) => (
                    <div key={d} className="flex flex-col gap-2">
                      {[...(shownByDay.get(d) ?? [])].map((t) => slotButton(d, t))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    )
  }

  return (
    <Shell>
      <div className="mx-auto mb-3 hidden w-full max-w-[1040px] justify-end lg:flex">{viewSwitch}</div>
      <section
        key="pick"
        className={`mx-auto grid w-full max-w-[1040px] lg:h-[528px] lg:grid-cols-[280px_480px_280px] ${CARD} ${ENTER}`}
        aria-label="Prenota una demo"
      >
        <div className="border-b border-[#e5e5e5] p-6 lg:overflow-y-auto lg:border-r lg:border-b-0">{info(true)}</div>

        <div className="border-b border-[#e5e5e5] p-5 lg:border-b-0">
          {shown.length === 0 ? (
            emptyState
          ) : (
            <>
              {monthNav}
              {monthGrid}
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
            {hourToggle}
          </div>
          {anyBar && <div className="mt-4">{anyBar}</div>}
          <div className="mt-3 border-t border-[#e5e5e5]" />
          {activeDay && (
            <div
              key={`${activeDay.day}-${minutes}-${anyTime}`}
              aria-label="Ora"
              className={`mt-3 grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1 lg:overflow-y-auto lg:p-px lg:pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${ENTER}`}
            >
              {activeDay.times.map((t) => slotButton(activeDay.day, t))}
            </div>
          )}
        </div>
      </section>
    </Shell>
  )
}

/** Il quadratino a colori di Google Meet, come nell'ispirazione. */
export function MeetMark() {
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

export function Shell({ children, white = false }: { children: React.ReactNode; white?: boolean }) {
  return (
    <div className={`flex min-h-screen flex-col ${white ? "bg-white" : "bg-[#f9f9f9]"} leading-[normal] text-[#222222]`}>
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

/**
 * Campo con ricerca (Provincia): si scrive per trovare, frecce e Invio per scegliere. Menu con lo
 * stesso raggio e bordo dei campi, come la scheda (Gabriele, 10/12/2026).
 */
function Combo({ label, placeholder, value, options, onChange }: { label: string; placeholder: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const chosen = options.find((o) => o.value === value)
  const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const q = plain(query.trim())
  const shown = q ? options.filter((o) => plain(o.label).includes(q) || o.value.toLowerCase() === q) : options

  function choose(v: string) {
    onChange(v)
    setOpen(false)
    setQuery("")
  }

  return (
    <div className="relative">
      <span className={`flex h-9 items-center ${BOX}`}>
        <input
          role="combobox"
          aria-controls={listId}
          aria-label={label}
          aria-expanded={open}
          aria-autocomplete="list"
          value={open ? query : (chosen?.label ?? "")}
          placeholder={open && chosen ? chosen.label : placeholder}
          onFocus={() => {
            setOpen(true)
            setActive(0)
          }}
          onBlur={() => {
            setOpen(false)
            setQuery("")
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              setOpen(true)
              setActive((i) => Math.min(i + 1, shown.length - 1))
            } else if (e.key === "ArrowUp") {
              e.preventDefault()
              setActive((i) => Math.max(i - 1, 0))
            } else if (e.key === "Enter" && open) {
              e.preventDefault()
              if (shown[active]) choose(shown[active].value)
            } else if (e.key === "Escape") {
              setOpen(false)
              setQuery("")
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-[16px] text-[#111111] outline-none placeholder:text-[#8a8a8a]"
        />
        {value && !open ? (
          <button type="button" aria-label="Togli la provincia" onClick={() => onChange("")} className={`mr-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-[6px] text-[#8a8a8a] hover:bg-[#f3f3f3] hover:text-[#111111] ${FOCUS}`}>
            <Icon paths={PATHS.x} size={14} />
          </button>
        ) : (
          <Icon paths={PATHS.down} size={16} className="mr-3 shrink-0 text-[#6a6a6a]" />
        )}
      </span>
      {open && (
        <ul id={listId} role="listbox" className="animate-in fade-in absolute top-[calc(100%+4px)] left-0 z-30 max-h-[232px] w-full overflow-y-auto rounded-[10px] bg-white p-1 shadow-[0_0_0_1px_#e1e1e1,0_12px_32px_-12px_rgba(0,0,0,0.18)] duration-150">
          {shown.length === 0 && <li className="px-3 py-2 text-[14px] text-[#6a6a6a]">Nessuna provincia trovata</li>}
          {shown.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(o.value)
              }}
              className={`flex h-9 cursor-pointer items-center justify-between rounded-[6px] px-2.5 text-[15px] text-[#111111] ${i === active ? "bg-[#f3f3f3]" : ""}`}
            >
              {o.label}
              {o.value === value && <Icon paths={PATHS.check} size={15} stroke={2.2} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
