"use client"

import Link from "next/link"
import { useMemo, useState, useTransition } from "react"
import { bookDemo, refreshSlots } from "@/lib/actions/booking"
import { type DaySlots, bookingLabel, parseBooking } from "@/lib/booking"
import { FIELD, FOCUS, Icon, PATHS, Pending, type Person, SalesAvatar, SelectMenu, shortName } from "@/components/sales-ui"

// Pagine pubbliche di prenotazione (/prenota e /prenota/<nome>), per telefono e computer.
// Bianco e nero come il resto del CRM, impostazione scelta da Gabriele (9/12/2026): scheda a tre colonne
// (chi siamo e con chi, mese, orari del giorno), poi i dati con il riepilogo a sinistra, poi la conferma.

type BookingPerson = Person & { slug: string; slots: DaySlots[] }
type Province = { code: string; name: string }

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"]
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]

function dayParts(day: string) {
  const d = new Date(`${day}T00:00:00.000Z`)
  return { weekday: WEEKDAYS[d.getUTCDay()], date: d.getUTCDate(), month: MONTHS[d.getUTCMonth()] }
}

const EMPTY = { name: "", autoscuola: "", province: "", town: "", phone: "", email: "", notes: "", website: "" }

const ENTER = "animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out"
const MONTH_NAMES = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
const GRID_DAYS = ["LUN", "MAR", "MER", "GIO", "VEN", "SAB", "DOM"]
const GLOBE = ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M3.6 9h16.8", "M3.6 15h16.8", "M11.5 3a17 17 0 0 0 0 18", "M12.5 3a17 17 0 0 1 0 18"]
const CARD = "rounded-[24px] bg-white shadow-[inset_0_0_0_1px_#e3e3e3]"

/** Oggi in Italia, «YYYY-MM-DD». */
const todayRome = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date())

/** Celle del mese «YYYY-MM», da lunedì: null per i giorni fuori mese. */
function monthCells(month: string) {
  const [y, m] = month.split("-").map(Number)
  const first = new Date(Date.UTC(y, m - 1, 1))
  const lead = (first.getUTCDay() + 6) % 7
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ]
}

function MetaRow({ icon, children }: { icon: string[]; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 text-[15px] leading-[22px] text-[#222222]">
      <Icon paths={icon} size={18} className="mt-0.5 shrink-0 text-[#6a6a6a]" />
      <span>{children}</span>
    </div>
  )
}

function Brand() {
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#111111]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/reglo-logo.png" alt="" width={24} height={24} className="h-6 w-6 invert" />
    </span>
  )
}

export function PrenotaClient({ people: initial, provinces, team }: { people: BookingPerson[]; provinces: Province[]; team: boolean }) {
  const [people, setPeople] = useState(initial)
  // Pagina del team: parte da chi ha il primo orario libero
  const [personId, setPersonId] = useState(() => {
    const withSlots = initial.filter((p) => p.slots.length)
    withSlots.sort((a, b) => `${a.slots[0].day}T${a.slots[0].times[0]}`.localeCompare(`${b.slots[0].day}T${b.slots[0].times[0]}`))
    return (withSlots[0] ?? initial[0])?.id ?? ""
  })
  const [day, setDay] = useState("")
  const [month, setMonth] = useState("")
  const [time, setTime] = useState("")
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState("")
  const [done, setDone] = useState<{ when: string; email: string; meetLink: string | null } | null>(null)
  const [isPending, startTransition] = useTransition()

  const person = people.find((p) => p.id === personId) ?? null
  const slots = useMemo(() => person?.slots ?? [], [person])
  const activeDay = slots.find((d) => d.day === day) ?? slots[0] ?? null
  const months = useMemo(() => [...new Set(slots.map((d) => d.day.slice(0, 7)))], [slots])
  const shownMonth = months.includes(month) ? month : (activeDay?.day.slice(0, 7) ?? todayRome().slice(0, 7))
  const monthIndex = months.indexOf(shownMonth)
  const free = useMemo(() => new Set(slots.map((d) => d.day)), [slots])
  const today = todayRome()
  const provinceOptions = useMemo(
    () => [{ value: "", label: "Provincia", muted: true }, ...provinces.map((p) => ({ value: p.code, label: p.name }))],
    [provinces]
  )
  const first = person?.name.split(" ")[0] ?? ""
  const title = team ? "Demo di Reglo" : `Demo con ${first}`

  function choosePerson(id: string) {
    setPersonId(id)
    setDay("")
    setMonth("")
    setTime("")
    setError("")
  }

  function set<K extends keyof typeof EMPTY>(key: K, value: string) {
    setError("")
    setForm((f) => ({ ...f, [key]: value }))
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!person || !activeDay || !time || isPending) return
    const input = { ...form, slug: person.slug, start: `${activeDay.day}T${time}` }
    const check = parseBooking(input, Object.fromEntries(provinces.map((p) => [p.code, p.name])))
    if (typeof check === "string") {
      setError(check)
      return
    }
    setError("")
    startTransition(async () => {
      const result = await bookDemo(input)
      if (result.ok) {
        setDone({ when: result.when, email: check.email, meetLink: result.meetLink })
        window.scrollTo({ top: 0, behavior: "smooth" })
        return
      }
      setError(result.error)
      if (result.taken) {
        const fresh = await refreshSlots(person.slug)
        setPeople((all) => all.map((p) => (p.id === person.id ? { ...p, slots: fresh } : p)))
        setTime("")
      }
    })
  }

  const others = people.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar }))
  const whenLabel = activeDay && time ? bookingLabel(`${activeDay.day}T${time}`) : ""

  // Colonna di sinistra: chi siamo, cosa si fa, quanto dura
  const info = (
    <div className="flex flex-col gap-5">
      <div>
        <Brand />
        <p className="mt-3 text-[15px] text-[#6a6a6a]">Reglo</p>
        <h1 className="mt-1 text-[24px] leading-[30px] font-bold tracking-[-0.3px] text-[#111111]">{title}</h1>
        <p className="mt-3 text-[15px] leading-[23px] text-[#4a4a4a]">
          In videochiamata vi mostriamo come Reglo gestisce guide, istruttori, allievi e pagamenti della vostra autoscuola, e
          rispondiamo alle vostre domande.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        {time && activeDay && (
          <MetaRow icon={PATHS.calendar}>
            <span className="block first-letter:uppercase">{whenLabel}</span>
          </MetaRow>
        )}
        {time && team && person && <MetaRow icon={PATHS.user}>Con {person.name}</MetaRow>}
        <MetaRow icon={PATHS.clock}>45 min</MetaRow>
        <MetaRow icon={PATHS.video}>Google Meet</MetaRow>
        <MetaRow icon={GLOBE}>Ora italiana</MetaRow>
      </div>
    </div>
  )

  if (done) {
    return (
      <Shell>
        <section key="done" className={`mx-auto w-full max-w-[640px] overflow-hidden ${CARD} ${ENTER}`} aria-live="polite">
          <div className="flex flex-col items-center bg-[#f7f7f7] px-6 pt-10 pb-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#111111] shadow-[inset_0_0_0_1px_#dddddd]">
              <Icon paths={PATHS.check} size={26} stroke={2.4} />
            </span>
            <h1 className="mt-5 text-[26px] leading-[32px] font-bold tracking-[-0.3px] text-[#111111]">La demo è in programma</h1>
            <p className="mt-2 max-w-[440px] text-[15px] leading-[23px] text-[#6a6a6a]">
              Vi abbiamo mandato l’invito di Google Calendar a <strong className="font-semibold text-[#222222]">{done.email}</strong>:
              accettatelo così vi resta in agenda.
            </p>
          </div>
          <dl className="grid grid-cols-[96px_1fr] gap-x-4 gap-y-5 px-6 py-8 text-[15px] leading-[22px] sm:grid-cols-[140px_1fr] sm:px-10">
            <dt className="font-medium text-[#6a6a6a]">Cosa</dt>
            <dd className="m-0 text-[#111111]">Demo di Reglo{form.autoscuola.trim() ? ` per ${form.autoscuola.trim()}` : ""}</dd>
            <dt className="font-medium text-[#6a6a6a]">Quando</dt>
            <dd className="m-0 text-[#111111] first-letter:uppercase">{done.when}</dd>
            <dt className="font-medium text-[#6a6a6a]">Chi</dt>
            <dd className="m-0 text-[#111111]">
              {person?.name}
              <span className="block text-[#6a6a6a]">{form.name.trim()}</span>
            </dd>
            <dt className="font-medium text-[#6a6a6a]">Dove</dt>
            <dd className="m-0">
              {done.meetLink ? (
                <a href={done.meetLink} target="_blank" rel="noreferrer" className={`font-semibold text-[#111111] underline underline-offset-2 ${FOCUS}`}>
                  Google Meet
                </a>
              ) : (
                <span className="text-[#111111]">Google Meet, il link è nell’invito</span>
              )}
            </dd>
          </dl>
          <p className="m-0 border-t border-[#efefef] px-6 py-5 text-center text-[14px] text-[#6a6a6a]">
            Dovete spostarla? Rispondete all’invito o scriveteci: la sistemiamo noi.
          </p>
        </section>
      </Shell>
    )
  }

  if (people.length === 0) {
    return (
      <Shell>
        <section className={`mx-auto w-full max-w-[560px] p-8 ${CARD}`}>
          <Brand />
          <h1 className="mt-5 text-[24px] font-bold tracking-[-0.3px] text-[#111111]">Demo di Reglo</h1>
          <p className="mt-3 text-[16px] leading-6 text-[#222222]">
            In questo momento non ci sono orari liberi. Riprovate nei prossimi giorni oppure scriveteci a{" "}
            <a href="mailto:support@reglo.it" className={`font-semibold underline ${FOCUS}`}>
              support@reglo.it
            </a>
            .
          </p>
        </section>
      </Shell>
    )
  }

  // Passo 2: i vostri dati, con il riepilogo a sinistra
  if (person && activeDay && time) {
    return (
      <Shell>
        <form
          key="form"
          onSubmit={submit}
          noValidate
          aria-labelledby="dati"
          className={`mx-auto grid w-full max-w-[900px] lg:grid-cols-[340px_1fr] ${CARD} ${ENTER}`}
        >
          <div className="border-b border-[#efefef] p-6 sm:p-8 lg:border-r lg:border-b-0">{info}</div>
          <div className="p-6 sm:p-8">
            <h2 id="dati" className="sr-only">
              I vostri dati
            </h2>
            <div className="grid gap-4">
              <Field label="Nome e cognome" autoComplete="name" value={form.name} onChange={(v) => set("name", v)} />
              <Field label="Autoscuola" autoComplete="organization" value={form.autoscuola} onChange={(v) => set("autoscuola", v)} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block text-[14px] font-medium text-[#222222]">Provincia</span>
                  <SelectMenu label="Provincia" value={form.province} options={provinceOptions} onChange={(v) => set("province", v)} side="up" check />
                </div>
                <Field label="Città" autoComplete="address-level2" value={form.town} onChange={(v) => set("town", v)} />
              </div>
              <Field label="Telefono" type="tel" autoComplete="tel" inputMode="tel" value={form.phone} onChange={(v) => set("phone", v)} />
              <Field label="Email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={(v) => set("email", v)} />
              <label className="block">
                <span className="mb-1.5 block text-[14px] font-medium text-[#222222]">
                  Note <span className="font-normal text-[#8a8a8a]">(facoltative)</span>
                </span>
                <textarea
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  maxLength={600}
                  rows={3}
                  placeholder="Quanti istruttori siete, cosa usate oggi, cosa volete vedere"
                  className={`${FIELD} h-auto resize-none py-3 leading-[22px]`}
                />
              </label>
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
            {error && (
              <p role="alert" className={`mt-4 text-[14px] font-medium text-[#c13515] ${ENTER}`}>
                {error}
              </p>
            )}
            <div className="mt-7 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setTime("")
                  setError("")
                }}
                disabled={isPending}
                className={`h-11 cursor-pointer rounded-full px-5 text-[15px] font-semibold text-[#222222] transition-colors duration-150 hover:bg-[#f0f0f0] ${FOCUS}`}
              >
                Indietro
              </button>
              <button
                type="submit"
                disabled={isPending}
                aria-busy={isPending}
                className={`h-11 cursor-pointer rounded-full bg-[#111111] px-6 text-[15px] font-semibold text-white transition-colors duration-150 enabled:hover:bg-[#2b2b2b] disabled:cursor-default ${FOCUS}`}
              >
                <Pending show={isPending}>Conferma</Pending>
              </button>
            </div>
          </div>
        </form>
      </Shell>
    )
  }

  // Passo 1: con chi, giorno e ora
  const [y, m] = shownMonth.split("-").map(Number)
  const arrow = (on: boolean) =>
    `flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-150 ${FOCUS} ${
      on ? "cursor-pointer text-[#222222] hover:bg-[#f0f0f0]" : "cursor-default text-[#cfcfcf]"
    }`

  return (
    <Shell>
      <section
        key="pick"
        className={`mx-auto grid w-full max-w-[1100px] lg:grid-cols-[300px_1fr_270px] ${CARD} ${ENTER}`}
        aria-label="Prenotate una demo"
      >
        <div className="border-b border-[#efefef] p-6 sm:p-8 lg:border-r lg:border-b-0">
          {info}
          {team && people.length > 1 && (
            <div className="mt-7">
              <h2 id="chi" className="text-[14px] font-semibold text-[#222222]">
                Con chi volete parlare
              </h2>
              <div role="radiogroup" aria-labelledby="chi" className="mt-2.5 grid gap-1.5">
                {people.map((p) => {
                  const selected = p.id === personId
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => choosePerson(p.id)}
                      className={`flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[14px] px-3 py-2 text-left transition-shadow duration-200 ${FOCUS} ${
                        selected ? "shadow-[inset_0_0_0_2px_#111111]" : "shadow-[inset_0_0_0_1px_#dddddd] hover:shadow-[inset_0_0_0_1px_#b5b5b5]"
                      }`}
                    >
                      <SalesAvatar person={p} size={32} />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[#111111]">{shortName(p, others)}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="border-b border-[#efefef] p-6 sm:p-8 lg:border-b-0">
          {person && slots.length === 0 ? (
            <p className="m-0 text-[16px] leading-6 text-[#222222]">
              {first} non ha orari liberi nelle prossime settimane.{" "}
              {team ? (
                "Scegliete un’altra persona."
              ) : (
                <Link href="/prenota" className={`font-semibold underline ${FOCUS}`}>
                  Vedete gli orari del team
                </Link>
              )}
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 className="m-0 text-[18px] font-semibold text-[#111111]">
                  {MONTH_NAMES[m - 1]} <span className="font-normal text-[#6a6a6a]">{y}</span>
                </h2>
                <div className="flex gap-1">
                  <button
                    type="button"
                    aria-label="Mese precedente"
                    disabled={monthIndex <= 0}
                    onClick={() => setMonth(months[monthIndex - 1])}
                    className={arrow(monthIndex > 0)}
                  >
                    <Icon paths={PATHS.left} size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Mese successivo"
                    disabled={monthIndex < 0 || monthIndex >= months.length - 1}
                    onClick={() => setMonth(months[monthIndex + 1])}
                    className={arrow(monthIndex >= 0 && monthIndex < months.length - 1)}
                  >
                    <Icon paths={PATHS.right} size={18} />
                  </button>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-7 gap-1.5 text-center sm:gap-2">
                {GRID_DAYS.map((d) => (
                  <span key={d} className="pb-2 text-[12px] font-semibold tracking-[0.6px] text-[#6a6a6a]">
                    {d}
                  </span>
                ))}
                {monthCells(shownMonth).map((cell, i) => {
                  if (!cell) return <span key={`e${i}`} />
                  const open = free.has(cell)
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
                      className={`relative flex aspect-square items-center justify-center rounded-[12px] text-[15px] tabular-nums transition-colors duration-150 ${FOCUS} ${
                        selected
                          ? "bg-[#111111] font-semibold text-white"
                          : open
                            ? "cursor-pointer bg-[#f0f0f0] font-semibold text-[#111111] hover:bg-[#e4e4e4]"
                            : "cursor-default text-[#a3a3a3]"
                      }`}
                    >
                      {Number(cell.slice(8))}
                      {cell === today && (
                        <span
                          aria-hidden="true"
                          className={`absolute bottom-[18%] h-1 w-1 rounded-full ${selected ? "bg-white" : "bg-[#111111]"}`}
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>

        {person && activeDay && (
          <div id="orari" className="scroll-mt-4 p-6 sm:p-8 lg:border-l lg:border-[#efefef]">
            <h2 className="m-0 text-[18px] font-semibold text-[#111111]">
              {dayParts(activeDay.day).weekday.toLowerCase()} <span className="tabular-nums">{dayParts(activeDay.day).date}</span>
            </h2>
            <div
              key={`${person.id}-${activeDay.day}`}
              role="radiogroup"
              aria-label="Ora"
              className={`mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:max-h-[440px] lg:grid-cols-1 lg:overflow-y-auto lg:p-px ${ENTER}`}
            >
              {activeDay.times.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={false}
                  onClick={() => {
                    setTime(t)
                    setError("")
                    window.scrollTo({ top: 0, behavior: "smooth" })
                  }}
                  className={`h-11 shrink-0 cursor-pointer rounded-full text-[15px] font-semibold text-[#222222] tabular-nums shadow-[inset_0_0_0_1px_#dddddd] transition-colors duration-150 hover:bg-[#111111] hover:text-white ${FOCUS}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f7f7f7] leading-[normal] text-[#222222]">
      <main className="flex flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-14">{children}</main>
      <p className="m-0 pb-8 text-center text-[15px] font-bold tracking-[-0.2px] text-[#111111]">Reglo</p>
    </div>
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
      <span className="mb-1.5 block text-[14px] font-medium text-[#222222]">{label}</span>
      <input type={type} value={value} autoComplete={autoComplete} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} className={FIELD} />
    </label>
  )
}
