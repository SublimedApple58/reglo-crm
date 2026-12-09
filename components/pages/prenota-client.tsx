"use client"

import Link from "next/link"
import { useMemo, useState, useTransition } from "react"
import { bookDemo, refreshSlots } from "@/lib/actions/booking"
import { type DaySlots, bookingLabel, parseBooking } from "@/lib/booking"
import { FIELD, FOCUS, Icon, PATHS, Pending, type Person, SalesAvatar, SelectMenu, shortName } from "@/components/sales-ui"

// Pagine pubbliche di prenotazione (/prenota e /prenota/<nome>), per telefono e computer.
// Bianco e nero come il resto del CRM: una colonna, tre passi (con chi, quando, i vostri dati).

type BookingPerson = Person & { slug: string; slots: DaySlots[] }
type Province = { code: string; name: string }

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"]
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]

function dayParts(day: string) {
  const d = new Date(`${day}T00:00:00.000Z`)
  return { weekday: WEEKDAYS[d.getUTCDay()], date: d.getUTCDate(), month: MONTHS[d.getUTCMonth()] }
}

function firstSlot(slots: DaySlots[]) {
  const first = slots[0]
  if (!first) return "Nessun orario libero"
  const { weekday, date, month } = dayParts(first.day)
  return `Primo orario libero: ${weekday.toLowerCase()} ${date} ${month}, ${first.times[0]}`
}

const EMPTY = { name: "", autoscuola: "", province: "", town: "", phone: "", email: "", notes: "", website: "" }

const ENTER = "animate-in fade-in slide-in-from-bottom-1 duration-200 ease-out"

export function PrenotaClient({ people: initial, provinces, team }: { people: BookingPerson[]; provinces: Province[]; team: boolean }) {
  const [people, setPeople] = useState(initial)
  const [personId, setPersonId] = useState(team && initial.length > 1 ? "" : (initial[0]?.id ?? ""))
  const [day, setDay] = useState("")
  const [time, setTime] = useState("")
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState("")
  const [done, setDone] = useState<{ when: string; email: string; meetLink: string | null } | null>(null)
  const [isPending, startTransition] = useTransition()

  const person = people.find((p) => p.id === personId) ?? null
  const slots = useMemo(() => person?.slots ?? [], [person])
  const activeDay = slots.find((d) => d.day === day) ?? slots[0] ?? null
  const provinceOptions = useMemo(
    () => [{ value: "", label: "Provincia", muted: true }, ...provinces.map((p) => ({ value: p.code, label: p.name }))],
    [provinces]
  )

  function choosePerson(id: string) {
    setPersonId(id)
    setDay("")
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

  return (
    <div className="min-h-screen bg-white leading-[normal] text-[#222222]">
      <div className="mx-auto max-w-[640px] px-5 pt-8 pb-16 sm:pt-14">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white shadow-[inset_0_0_0_1px_#dddddd]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/reglo-logo.png" alt="" width={22} height={22} className="h-[22px] w-[22px]" />
          </span>
          <span className="text-[17px] font-bold tracking-[-0.2px] text-[#111111]">Reglo</span>
        </div>

        {done ? (
          <section key="done" className={`mt-12 ${ENTER}`} aria-live="polite">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#111111] text-white">
              <Icon paths={PATHS.check} size={26} stroke={2.4} />
            </span>
            <h1 className="mt-6 text-[28px] leading-[34px] font-bold tracking-[-0.3px] text-[#111111]">Demo confermata</h1>
            <p className="mt-3 text-[16px] leading-6 text-[#222222]">
              Ci vediamo <strong className="font-semibold text-[#111111]">{done.when}</strong>
              {person ? ` con ${person.name.split(" ")[0]}` : ""}. Vi abbiamo mandato l’invito di Google Calendar a{" "}
              <strong className="font-semibold text-[#111111]">{done.email}</strong>: accettatelo così vi resta in agenda.
            </p>
            {done.meetLink && (
              <a
                href={done.meetLink}
                target="_blank"
                rel="noreferrer"
                className={`mt-8 inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-colors duration-150 hover:bg-[#f0f0f0] ${FOCUS}`}
              >
                Link della videochiamata
              </a>
            )}
          </section>
        ) : (
          <>
            <h1 className="mt-10 text-[28px] leading-[34px] font-bold tracking-[-0.3px] text-[#111111] sm:text-[32px] sm:leading-[38px]">
              {person && !team ? `Prenotate una demo con ${person.name.split(" ")[0]}` : "Prenotate una demo di Reglo"}
            </h1>
            <p className="mt-2 text-[16px] leading-6 text-[#6a6a6a]">45 minuti in videochiamata su Google Meet.</p>

            {people.length === 0 && (
              <p className="mt-10 text-[16px] leading-6 text-[#222222]">
                In questo momento non ci sono orari liberi. Riprovate nei prossimi giorni oppure scriveteci a{" "}
                <a href="mailto:support@reglo.it" className={`font-semibold underline ${FOCUS}`}>
                  support@reglo.it
                </a>
                .
              </p>
            )}

            {team && people.length > 0 && (
              <section className="mt-10" aria-labelledby="chi">
                <h2 id="chi" className="text-[17px] font-semibold text-[#111111]">
                  Con chi volete parlare
                </h2>
                <div role="radiogroup" aria-labelledby="chi" className="mt-3 grid gap-2">
                  {people.map((p) => {
                    const selected = p.id === personId
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => choosePerson(p.id)}
                        className={`flex min-h-[68px] cursor-pointer items-center gap-3.5 rounded-[18px] px-4 py-3 text-left transition-shadow duration-200 ${FOCUS} ${
                          selected ? "shadow-[inset_0_0_0_2px_#111111]" : "shadow-[inset_0_0_0_1px_#dddddd] hover:shadow-[inset_0_0_0_1px_#b5b5b5]"
                        }`}
                      >
                        <SalesAvatar person={p} size={44} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[16px] font-semibold text-[#111111]">{shortName(p, others)}</span>
                          <span className="mt-0.5 block truncate text-[13px] text-[#6a6a6a]">{firstSlot(p.slots)}</span>
                        </span>
                        <span
                          aria-hidden="true"
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
                            selected ? "bg-[#111111] text-white" : "shadow-[inset_0_0_0_1.5px_#c9c9c9]"
                          }`}
                        >
                          {selected && <Icon paths={PATHS.check} size={14} stroke={2.6} />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            {person && slots.length === 0 && (
              <p key={`empty-${person.id}`} className={`mt-10 text-[16px] leading-6 text-[#222222] ${ENTER}`}>
                {person.name.split(" ")[0]} non ha orari liberi nelle prossime settimane.{" "}
                {team ? (
                  "Scegliete un’altra persona."
                ) : (
                  <Link href="/prenota" className={`font-semibold underline ${FOCUS}`}>
                    Vedete gli orari del team
                  </Link>
                )}
              </p>
            )}

            {person && activeDay && (
              <section key={`when-${person.id}`} className={`mt-10 ${ENTER}`} aria-labelledby="quando">
                <h2 id="quando" className="text-[17px] font-semibold text-[#111111]">
                  Quando
                </h2>
                <div role="radiogroup" aria-label="Giorno" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                  {slots.map((d) => {
                    const { weekday, date, month } = dayParts(d.day)
                    const selected = d.day === activeDay.day
                    return (
                      <button
                        key={d.day}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={bookingLabel(`${d.day}T00:00`).replace(" alle 00:00", "")}
                        onClick={() => {
                          setDay(d.day)
                          setTime("")
                        }}
                        className={`flex h-[78px] w-[64px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-[18px] transition-colors duration-200 ${FOCUS} ${
                          selected ? "bg-[#111111] text-white" : "text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] hover:bg-[#f5f5f5]"
                        }`}
                      >
                        <span className={`text-[12px] font-medium ${selected ? "text-white/70" : "text-[#6a6a6a]"}`}>{weekday}</span>
                        <span className="mt-0.5 text-[20px] leading-6 font-bold">{date}</span>
                        <span className={`text-[12px] ${selected ? "text-white/70" : "text-[#6a6a6a]"}`}>{month}</span>
                      </button>
                    )
                  })}
                </div>

                <div key={activeDay.day} role="radiogroup" aria-label="Ora" className={`mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 ${ENTER}`}>
                  {activeDay.times.map((t) => {
                    const selected = t === time
                    return (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setTime(t)
                          setError("")
                        }}
                        className={`h-11 cursor-pointer rounded-full text-[15px] font-semibold tabular-nums transition-colors duration-200 ${FOCUS} ${
                          selected ? "bg-[#111111] text-white" : "text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] hover:bg-[#f5f5f5]"
                        }`}
                      >
                        {t}
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            {person && activeDay && time && (
              <form key="form" onSubmit={submit} noValidate className={`mt-10 ${ENTER}`} aria-labelledby="dati">
                <h2 id="dati" className="text-[17px] font-semibold text-[#111111]">
                  I vostri dati
                </h2>
                <p className="mt-1 text-[14px] text-[#6a6a6a] first-letter:uppercase">{bookingLabel(`${activeDay.day}T${time}`)}</p>
                <div className="mt-4 grid gap-3">
                  <Field label="Nome e cognome" autoComplete="name" value={form.name} onChange={(v) => set("name", v)} />
                  <Field label="Autoscuola" autoComplete="organization" value={form.autoscuola} onChange={(v) => set("autoscuola", v)} />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                <button
                  type="submit"
                  disabled={isPending}
                  aria-busy={isPending}
                  className={`mt-6 flex h-[52px] w-full cursor-pointer items-center justify-center rounded-full bg-[#111111] text-[16px] font-semibold text-white transition-colors duration-150 enabled:hover:bg-[#2b2b2b] disabled:cursor-default ${FOCUS}`}
                >
                  <Pending show={isPending}>Conferma la demo</Pending>
                </button>
              </form>
            )}
          </>
        )}
      </div>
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
