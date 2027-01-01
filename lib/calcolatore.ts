// Calcolo del Calcolatore (Gabriele): dal guadagno netto risale alle chiamate da fare.
// Le percentuali sono quelle vere degli ultimi tre mesi chiusi (Gabriele, 1/1/2027; realParams, dati in
// lib/rates.ts); PARAMS sono le stime di partenza, usate finché i dati sono pochi. Contratto medio, fisso e tasse
// restano valori fissi. COMMISSION_TIERS (pagina Commissioni, rimossa) segue un vecchio schema a percentuale unica.

export const PARAMS = {
  /** Contratto annuale medio, in euro */
  contract: 1016,
  /** Fisso netto al mese, in euro */
  fixed: 920,
  /** Rispondono, su 100 chiamate */
  answer: 80,
  /** Fissano un appuntamento, su 100 risposte */
  set: 7,
  /** Si presentano, su 100 appuntamenti */
  show: 60,
  /** Firmano, su 100 demo */
  close: 25,
  /** Restano in tasca, su 100 € di provvigione */
  net: 70,
}

export type Params = typeof PARAMS
export type RateId = "answer" | "set" | "show" | "close"

/** Quanti sono successi (`done`) su quanti possibili (`of`), per ogni passaggio. */
export type RateCounts = Record<RateId, { done: number; of: number }>

/** Sotto questi numeri la percentuale vera ballerebbe troppo: resta la stima. */
export const MIN_SAMPLE: Record<RateId, number> = { answer: 100, set: 100, show: 20, close: 20 }

/** Le stime sostituite dalle percentuali vere dove i dati bastano; `real` dice quali. */
export function realParams(counts: RateCounts): { params: Params; real: RateId[] } {
  const params: Params = { ...PARAMS }
  const real: RateId[] = []
  for (const id of Object.keys(MIN_SAMPLE) as RateId[]) {
    const { done, of } = counts[id]
    if (of < MIN_SAMPLE[id] || done <= 0) continue
    const percent = Math.min(100, (done / of) * 100)
    params[id] = percent < 10 ? Math.round(percent * 10) / 10 : Math.round(percent)
    real.push(id)
  }
  return { params, real }
}

/** Scaglioni progressivi sull'incassato del mese: fino a 1.500 €, fino a 4.000 €, oltre */
export const RATES = [0.1, 0.2, 0.35]

/** Lunedì–venerdì, con i numeri di Date.getDay() */
export const WORKDAYS = [1, 2, 3, 4, 5] as const
export type Workday = (typeof WORKDAYS)[number]

// Festività nazionali più 29 giugno, 24 e 31 dicembre, come nel file
const HOLIDAYS = ["1-1", "1-6", "4-25", "5-1", "6-2", "6-29", "8-15", "11-1", "12-8", "12-24", "12-25", "12-26", "12-31"]
// Mesi (da 0) in cui cade almeno una festività fissa
const HOLIDAY_MONTHS = new Set(HOLIDAYS.map((h) => Number(h.split("-")[0]) - 1))

function incomeFromGross(gross: number) {
  const first = 1500 * RATES[0]
  const second = first + 2500 * RATES[1]
  if (gross <= first) return gross / RATES[0]
  if (gross <= second) return 1500 + (gross - first) / RATES[1]
  return 4000 + (gross - second) / RATES[2]
}

function easterMonday(y: number) {
  const a = y % 19
  const b = Math.floor(y / 100)
  const c = y % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(y, month - 1, day + 1)
}

/** Giorni lavorativi del mese nei giorni della settimana scelti, festività escluse */
export function countWorkdays(year: number, month: number, selected: Record<Workday, boolean>) {
  const monday = easterMonday(year)
  const last = new Date(year, month + 1, 0).getDate()
  let days = 0
  for (let day = 1; day <= last; day++) {
    const weekday = new Date(year, month, day).getDay()
    if (weekday < 1 || weekday > 5 || !selected[weekday as Workday]) continue
    if (HOLIDAYS.includes(`${month + 1}-${day}`)) continue
    if (month === monday.getMonth() && day === monday.getDate()) continue
    days++
  }
  return days
}

export function hasHolidays(year: number, month: number) {
  return HOLIDAY_MONTHS.has(month) || easterMonday(year).getMonth() === month
}

/** Prima si moltiplica e poi si divide: così i decimali non fanno scattare un'unità in più. */
const per100 = (value: number, percent: number) => Math.ceil((value * 100) / percent)

/** Dal netto in più del fisso a tutti i passaggi, ognuno arrotondato per eccesso */
export function reverseFunnel(goal: number, params: Params = PARAMS) {
  const gross = (Math.max(goal, 0) * 100) / params.net
  const income = incomeFromGross(gross)
  const deals = Math.ceil(income / params.contract)
  const demos = per100(deals, params.close)
  const appointments = per100(demos, params.show)
  const answers = per100(appointments, params.set)
  const calls = per100(answers, params.answer)
  return { gross, income, deals, demos, appointments, answers, calls }
}
