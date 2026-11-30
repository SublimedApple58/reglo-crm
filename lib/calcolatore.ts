// Calcolo di calcolatore.html (Gabriele): dal guadagno netto risale alle chiamate da fare.
// I valori sono quelli del file, non del database: il CRM non ha tassi di risposta o di firma
// né il fisso, e COMMISSION_TIERS (pagina Commissioni, rimossa) segue un vecchio schema a
// percentuale unica.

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

/** Scaglioni progressivi sull'incassato del mese: fino a 1.500 €, fino a 4.000 €, oltre */
export const RATES = [0.1, 0.2, 0.35]

/** Lunedì–venerdì, con i numeri di Date.getDay() */
export const WORKDAYS = [1, 2, 3, 4, 5] as const
export type Workday = (typeof WORKDAYS)[number]

// Festività nazionali più 29 giugno, 24 e 31 dicembre, come nel file
const HOLIDAYS = ["1-1", "1-6", "4-25", "5-1", "6-2", "6-29", "8-15", "11-1", "12-8", "12-24", "12-25", "12-26", "12-31"]
const HOLIDAY_NOTES: Record<number, string> = {
  0: "1 e 6 gennaio",
  3: "25 aprile e Pasquetta",
  4: "1 maggio",
  5: "2 e 29 giugno",
  7: "15 agosto",
  10: "1 novembre",
  11: "8, 24, 25, 26 e 31 dicembre",
}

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

export function holidayNote(year: number, month: number) {
  const note = HOLIDAY_NOTES[month] ?? ""
  if (easterMonday(year).getMonth() !== month || month === 3) return note
  return note ? `${note} e Pasquetta` : "Pasquetta"
}

/** Dal netto in più del fisso a tutti i passaggi, ognuno arrotondato per eccesso */
export function reverseFunnel(goal: number) {
  const netCommission = Math.max(goal, 0)
  const gross = netCommission / (PARAMS.net / 100)
  const income = netCommission > 0 ? incomeFromGross(gross) : 0
  const deals = Math.ceil(income / PARAMS.contract)
  const demos = Math.ceil(deals / (PARAMS.close / 100))
  const appointments = Math.ceil(demos / (PARAMS.show / 100))
  const answers = Math.ceil(appointments / (PARAMS.set / 100))
  const calls = Math.ceil(answers / (PARAMS.answer / 100))
  return { netCommission, gross, income, deals, demos, appointments, answers, calls }
}
