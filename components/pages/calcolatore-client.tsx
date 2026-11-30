"use client"

import { useState, useSyncExternalStore } from "react"
import { countWorkdays, holidayNote, PARAMS, RATES, reverseFunnel, WORKDAYS, type Workday } from "@/lib/calcolatore"
import hero from "./calcolatore-hero.jpg"
import s from "./calcolatore.module.css"

const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
const DAY_LABELS: Record<Workday, string> = { 1: "Lun", 2: "Mar", 3: "Mer", 4: "Gio", 5: "Ven" }

// In italiano il punto delle migliaia va forzato sui numeri di quattro cifre
function num(value: number) {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")
}
function eur(value: number) {
  return `${num(value)} €`
}
const oneDecimal = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 })

// ── Giorni di lavoro, ricordati su questo browser ────────────────────
const DAYS_KEY = "reglo-rfm-giorni"
const listeners = new Set<() => void>()
// Vale anche quando il browser blocca localStorage
let daysFallback: string | null = null

function readDays() {
  try {
    return localStorage.getItem(DAYS_KEY) ?? daysFallback
  } catch {
    return daysFallback
  }
}

function saveDays(days: Record<Workday, boolean>) {
  daysFallback = JSON.stringify(days)
  try {
    localStorage.setItem(DAYS_KEY, daysFallback)
  } catch {
    // resta valido finché la pagina è aperta
  }
  listeners.forEach((notify) => notify())
}

function subscribeDays(notify: () => void) {
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
  }
}

function parseDays(raw: string | null) {
  const days: Record<Workday, boolean> = { 1: true, 2: true, 3: true, 4: true, 5: true }
  try {
    const saved = raw ? JSON.parse(raw) : null
    for (const day of WORKDAYS) if (typeof saved?.[day] === "boolean") days[day] = saved[day]
  } catch {
    // valore salvato non leggibile: tutti i giorni attivi
  }
  return days
}

// ── Pagina ───────────────────────────────────────────────────────────
export function CalcolatoreClient({ initialMonth }: { initialMonth: { year: number; month: number } }) {
  const [{ year, month }, setMonth] = useState(initialMonth)
  const [goalText, setGoalText] = useState("580")
  const [daily, setDaily] = useState(false)
  const selected = parseDays(useSyncExternalStore(subscribeDays, readDays, () => null))

  function shiftMonth(delta: number) {
    setMonth((m) => {
      const index = m.year * 12 + m.month + delta
      return { year: Math.floor(index / 12), month: index % 12 }
    })
  }

  const goal = Number.parseFloat(goalText) || 0
  const days = countWorkdays(year, month, selected)
  const weekDays = WORKDAYS.filter((day) => selected[day]).length
  const note = holidayNote(year, month)
  const monthName = MONTHS[month]
  const { netCommission, gross, income, deals, demos, appointments, answers, calls } = reverseFunnel(goal)

  const perDay = Math.max(days, 1)
  const roundedUp = (value: number) => `Arrotondato per eccesso: ${num(Math.ceil(value / perDay - 1e-9))}`
  const sub =
    goal <= 0
      ? "Scrivi quanto vuoi guadagnare in più del fisso."
      : !days
        ? "Scegli almeno un giorno in cui lavori."
        : daily
          ? `In media al giorno, su ${days} giorni lavorativi a ${monthName}.`
          : `A ${monthName}, su ${days} giorni lavorativi.`

  const ladder = [
    ["Provvigione netta da fare", eur(netCommission), `Quello che vuoi in più dei ${eur(PARAMS.fixed)} di fisso`],
    ["Provvigione lorda", eur(gross), `In tasca arriva circa il ${PARAMS.net}% del lordo`],
    ["Incassato da portare", eur(income), `Scaglioni ${RATES.map((r) => Math.round(r * 100)).join(", ")}% sull'incassato del mese`],
    ["Contratti da chiudere", num(deals), `Contratto annuale medio da ${eur(PARAMS.contract)}`],
    ["Demo da fare", num(demos), `Firmano ${PARAMS.close} su 100 demo`],
    ["Appuntamenti da fissare", num(appointments), `Si presentano ${PARAMS.show} su 100`],
    ["Risposte", num(answers), `Fissano ${PARAMS.set} su 100 di chi risponde`],
    ["Chiamate", num(calls), `Rispondono ${PARAMS.answer} su 100 chiamate`],
  ]

  const params = [
    ["Contratto annuale medio", eur(PARAMS.contract)],
    ["Fisso netto al mese, su 12 mensilità", eur(PARAMS.fixed)],
    ["Rispondono, su 100 chiamate", PARAMS.answer],
    ["Fissano un appuntamento, su 100 risposte", PARAMS.set],
    ["Si presentano, su 100 appuntamenti", PARAMS.show],
    ["Firmano, su 100 demo", PARAMS.close],
    ["Ti restano in tasca, su 100 € di provvigione", eur(PARAMS.net)],
  ]

  return (
    <div className={s.root}>
      <div className={s.body}>
        <div className={s.wrap}>
          <header>
            <div className={s.hero}>
              <img src={hero.src} alt="Stretta di mano sopra un contratto con la penna" />
            </div>
            <h1>Reverse funnel math</h1>
            <p className={s.lead}>Parti da quanto vuoi guadagnare. Il calcolo risale fino alle chiamate da fare.</p>
          </header>

          <form className={s.form} autoComplete="off" onSubmit={(e) => e.preventDefault()}>
            <fieldset>
              <legend>
                <span className={s.n}>1</span> Mese
              </legend>
              <div className={s.stepper}>
                <button type="button" aria-label="Mese precedente" onClick={() => shiftMonth(-1)}>
                  ‹
                </button>
                <span aria-live="polite">
                  {monthName.charAt(0).toUpperCase() + monthName.slice(1)} {year}
                </span>
                <button type="button" aria-label="Mese successivo" onClick={() => shiftMonth(1)}>
                  ›
                </button>
              </div>
              <p className={s.hint}>
                {days} giorni lavorativi a {monthName}.{" "}
                {note ? `Già tolti in automatico: ${note}.` : "Nessuna festività questo mese."}
              </p>
            </fieldset>

            <fieldset>
              <legend>
                <span className={s.n}>2</span> Quanto vuoi guadagnare in più del fisso
              </legend>
              <div className={s.money}>
                <span>€</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="50"
                  value={goalText}
                  onChange={(e) => setGoalText(e.target.value)}
                  aria-label="Netto in più del fisso, al mese"
                />
              </div>
              <p className={s.hint}>
                Fisso <b>{eur(PARAMS.fixed)}</b> + provvigioni <b>{eur(goal)}</b> = <b>{eur(PARAMS.fixed + goal)}</b> netti
                in tasca al mese.
              </p>
            </fieldset>

            <fieldset>
              <legend>
                <span className={s.n}>3</span> I giorni in cui lavori
              </legend>
              <div className={`${s.chips} ${s.days}`}>
                {WORKDAYS.map((day) => (
                  <label key={day} className={s.chip}>
                    <input
                      type="checkbox"
                      checked={selected[day]}
                      onChange={(e) => saveDays({ ...selected, [day]: e.target.checked })}
                    />
                    <span>{DAY_LABELS[day]}</span>
                  </label>
                ))}
              </div>
              <p className={s.hint}>
                {weekDays ? `Lavori ${weekDays} ${weekDays === 1 ? "giorno" : "giorni"} a settimana.` : "Scegli almeno un giorno."}
              </p>
            </fieldset>
          </form>

          <section className={s.result} aria-live="polite">
            <div className={s.rtop}>
              <span className={s.k}>Appuntamenti da fissare</span>
              <div className={s.seg} role="radiogroup" aria-label="Periodo">
                <label>
                  <input type="radio" name="periodo" checked={daily} onChange={() => setDaily(true)} />
                  <span>Giorno</span>
                </label>
                <label>
                  <input type="radio" name="periodo" checked={!daily} onChange={() => setDaily(false)} />
                  <span>Mese</span>
                </label>
              </div>
            </div>
            <span className={s.big}>{daily ? oneDecimal.format(appointments / perDay) : num(appointments)}</span>
            {daily && <p className={s.round}>{roundedUp(appointments)}</p>}
            <p className={s.sub}>{sub}</p>
            <div className={`${s.duo} ${s.one}`}>
              <div>
                <b>{daily ? oneDecimal.format(calls / perDay) : num(calls)}</b>
                <small>{daily ? "chiamate da fare al giorno" : "chiamate da fare nel mese"}</small>
                {daily && <small className={s.round}>{roundedUp(calls)}</small>}
              </div>
            </div>
            <div className={s.fixedrow}>
              <span>Contratti da chiudere nel mese</span>
              <b>{num(deals)}</b>
            </div>
          </section>

          <div className={s.sep} />

          <section className={s.ladderSec} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h2>Come ci arriviamo</h2>
            <ol className={s.ladder}>
              {ladder.map(([label, value, why]) => (
                <li key={label}>
                  <span className={s.lbl}>{label}</span>
                  <span className={s.v}>{value}</span>
                  <span className={s.why}>{why}</span>
                </li>
              ))}
            </ol>
          </section>

          <details>
            <summary>
              <span className={s.lnk}>Scopri come funziona</span>
            </summary>
            <ul className={s.plist}>
              {params.map(([label, value]) => (
                <li key={label}>
                  <span>{label}</span>
                  <b>{value}</b>
                </li>
              ))}
            </ul>
            <div className={s.tbl}>
              <table>
                <thead>
                  <tr>
                    <th>Incassato del mese</th>
                    <th>Provvigione</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Fino a 1.500 €</td>
                    <td>10%</td>
                  </tr>
                  <tr>
                    <td>Da 1.500 a 4.000 €</td>
                    <td>20%</td>
                  </tr>
                  <tr>
                    <td>Oltre 4.000 €</td>
                    <td>35%</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className={s.foot}>
              La provvigione si calcola su quanto incassi tu nel mese, senza IVA, partendo dal valore annuale dei contratti
              che chiudi. Ti spetta quando il cliente paga. Gli scaglioni sono progressivi: ogni percentuale vale solo sulla
              parte di incassato che rientra in quella fascia. Il fisso è di 920 € netti al mese, su 12 mensilità. Sulla
              provvigione si pagano tasse e contributi: su ogni 100 € di provvigione a te ne arrivano circa 70.
            </p>
          </details>
        </div>
      </div>
    </div>
  )
}
