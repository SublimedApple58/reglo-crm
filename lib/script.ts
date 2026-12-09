// Script di chiamata a freddo (specifiche CRM Sales, sezione 8; Script.dc.html). Regole pure, testate in
// lib/script.test.ts: usate dalla scheda (vista Script) e dal Focus, e dal server per la voce di storico.

export type ScriptStepId =
  | "benvenuto"
  | "delta"
  | "uncino"
  | "qualifica"
  | "autorevolezza"
  | "appuntamento"
  | "cementifica"

/** Titolo della voce di storico che raccoglie le risposte (una per autoscuola). */
export const SCRIPT_ACTIVITY_TITLE = "Chiamata con lo script"

export type ScriptProblem = "tel" | "dis" | "agenda" | "altro"

/** Stato salvato per autoscuola (tabella script_notes). */
export type ScriptState = {
  done: Partial<Record<ScriptStepId, boolean>>
  notes: Partial<Record<ScriptStepId, string>>
  /** Problema scelto in Qualifica; "" = nessuno. Di default Altro. */
  prob: ScriptProblem | ""
}

export const EMPTY_SCRIPT: ScriptState = { done: {}, notes: {}, prob: "altro" }

/** Riga di testo: «say» è la frase da dire (tra virgolette), «hint» un'indicazione per il venditore. */
export type ScriptLine = { kind: "say" | "hint"; text: string }

export const SCRIPT_STEPS: {
  id: ScriptStepId
  title: string
  lines: ScriptLine[]
  /** Dopo i problemi (solo Qualifica). */
  after?: ScriptLine[]
  /** Segnaposto della riga per le note; senza, la fase non ha note. */
  placeholder?: string
  problems?: true
}[] = [
  {
    id: "benvenuto",
    title: "Benvenuto",
    lines: [{ kind: "say", text: "Buongiorno, {autoscuola}? Sono {venditore} di Reglo, ci conoscete già o siamo arrivati prima?" }],
  },
  {
    id: "delta",
    title: "Status delta",
    lines: [
      {
        kind: "say",
        text: "Nessun problema / Ottimo. Vi spiego, siamo il nuovo gestionale per autoscuole usato in più di 10 regioni d’Italia e più di 75 sedi che lavorano ogni giorno con il nostro prodotto.",
      },
    ],
  },
  {
    id: "uncino",
    title: "Uncino",
    lines: [
      {
        kind: "say",
        text: "Vi chiamo perché stiamo scegliendo alcune autoscuole a {città} a cui far vedere i risultati che stanno avendo le altre autoscuole: in media il 37% di guide in più per istruttore al mese, fino al 45% di disdette all’ultimo recuperate e metà del lavoro in segreteria automatizzato. Giusto per sapere, ad oggi qual è l’attività che vi porta via più tempo ogni giorno?",
      },
    ],
    placeholder: "Il loro problema, con le loro parole",
  },
  {
    id: "qualifica",
    title: "Qualifica",
    lines: [{ kind: "say", text: "Per non farvi perdere tempo, due cose veloci su quello che mi avete detto." }],
    problems: true,
    after: [
      { kind: "hint", text: "Sempre, alla fine:" },
      { kind: "say", text: "E quanti istruttori avete?" },
      { kind: "hint", text: "Domanda magica:" },
      {
        kind: "say",
        text: "{titolare}, prima mi avete detto che {problema}. Se vi facessi vedere sui vostri numeri come risolverlo, avreste un’ora per vederlo insieme in videochiamata?",
      },
    ],
    placeholder: "Numeri che ti hanno dato e quanti istruttori",
  },
  {
    id: "autorevolezza",
    title: "Autorevolezza",
    lines: [
      {
        kind: "say",
        text: "Giusto per sapere, se vediamo il software e capiamo che fa al caso vostro, chi dobbiamo sentire prima di confermare sia dal lato economico che organizzativo?",
      },
    ],
    placeholder: "Chi decide",
  },
  {
    id: "appuntamento",
    title: "Appuntamento",
    lines: [{ kind: "say", text: "Che ne pensate di {giorno} alle {ora}?" }],
    placeholder: "Giorno e ora della demo",
  },
  {
    id: "cementifica",
    title: "Cementifica",
    lines: [
      {
        kind: "say",
        text: "Preparo la demo già con i vostri numeri. Di solito a quell’ora ho un altro appuntamento, ma posso spostarlo: prima di bloccarla, c’è qualche motivo per cui potreste non riuscire ad esserci?",
      },
      { kind: "hint", text: "Poi:" },
      { kind: "say", text: "Vi mando ora l’invito con il link. A che email ve lo mando?" },
    ],
    placeholder: "Email per l’invito",
  },
]

export const SCRIPT_PROBLEMS: { id: ScriptProblem; label: string; question: string }[] = [
  {
    id: "tel",
    label: "Telefonate e segreteria",
    question: "Quante chiamate per le guide ricevete in un giorno, più o meno? E chi se ne occupa?",
  },
  {
    id: "dis",
    label: "Disdette e dimenticanze",
    question: "Quante guide saltano a settimana, tra dimenticanze e disdette dell’ultimo giorno?",
  },
  {
    id: "agenda",
    label: "Agenda e istruttori",
    question: "Come gestite oggi l’agenda degli istruttori? Capita di dover rimettere mano alle guide già fissate?",
  },
  { id: "altro", label: "Altro", question: "Mi fate un esempio di quando succede? Quanto tempo vi porta via a settimana?" },
]

/** Segnaposti mostrati (in viola) quando il dato manca. */
const PLACEHOLDERS: Record<string, string> = {
  autoscuola: "autoscuola",
  venditore: "nome del venditore",
  città: "città",
  titolare: "nome del titolare",
  problema: "il loro problema",
  giorno: "giorno",
  ora: "ora",
}

export type ScriptPart = { text: string; kind: "plain" | "filled" | "missing" }

/** Divide il testo: le parti tra graffe diventano dati compilati (grassetto) o segnaposti (viola). */
export function fillScript(text: string, values: Partial<Record<string, string>>): ScriptPart[] {
  return text
    .split(/(\{[a-zà-ù]+\})/)
    .filter(Boolean)
    .map((piece) => {
      const key = piece.match(/^\{([a-zà-ù]+)\}$/)?.[1]
      if (!key) return { text: piece, kind: "plain" }
      const value = values[key]?.trim()
      return value ? { text: value, kind: "filled" } : { text: `[${PLACEHOLDERS[key] ?? key}]`, kind: "missing" }
    })
}

// Frase della segretaria: dalla prima persona alla seconda plurale (specifiche, sezione 8)
const VOI: Record<string, string> = {
  abbiamo: "avete",
  siamo: "siete",
  facciamo: "fate",
  diamo: "date",
  stiamo: "state",
  andiamo: "andate",
  dobbiamo: "dovete",
  possiamo: "potete",
  vogliamo: "volete",
  sappiamo: "sapete",
  perdiamo: "perdete",
  riceviamo: "ricevete",
  prendiamo: "prendete",
  mettiamo: "mettete",
  spendiamo: "spendete",
  rispondiamo: "rispondete",
  scriviamo: "scrivete",
  vediamo: "vedete",
  gestiamo: "gestite",
  seguiamo: "seguite",
  finiamo: "finite",
  ho: "avete",
  sono: "siete",
  faccio: "fate",
  devo: "dovete",
  posso: "potete",
  perdo: "perdete",
  passo: "passate",
  ci: "vi",
  ce: "ve",
  noi: "voi",
  nostro: "vostro",
  nostra: "vostra",
  nostri: "vostri",
  nostre: "vostre",
  mio: "vostro",
  mia: "vostra",
  miei: "vostri",
  mie: "vostre",
  io: "voi",
  mi: "vi",
  me: "voi",
}

/** «Perdiamo un sacco di tempo al telefono con i nostri allievi.» → «perdete un sacco di tempo al telefono con i vostri allievi». */
export function toSecondPlural(sentence: string): string {
  let text = sentence
    .trim()
    .replace(/^["“”«»']+|["“”«»'.!?;:,…]+$/g, "")
    .trim()
  if (!text) return ""
  text = text.replace(/[A-Za-zÀ-ÿ’']+/g, (word) => {
    const lower = word.toLowerCase()
    const swap = VOI[lower] ?? (/iamo$/.test(lower) ? lower.replace(/iamo$/, "ate") : null)
    if (!swap) return word
    const capital = word[0] !== word[0].toLowerCase()
    return capital ? swap[0].toUpperCase() + swap.slice(1) : swap
  })
  return text.charAt(0).toLowerCase() + text.slice(1)
}

/** Righe della voce di storico «Chiamata con lo script»: le note scritte, più il problema scelto dopo l'uncino. */
export function scriptHistoryLines(state: ScriptState): string[] {
  const lines = SCRIPT_STEPS.filter((s) => s.placeholder && state.notes[s.id]?.trim()).map(
    (s) => `${s.title}: ${state.notes[s.id]!.trim()}`
  )
  // Il problema conta solo se c'è almeno una nota: da solo è il valore di partenza
  const problem = SCRIPT_PROBLEMS.find((p) => p.id === state.prob)
  if (problem && lines.length) {
    const afterHook = lines.findIndex((l) => l.startsWith("Uncino:")) + 1
    lines.splice(afterHook, 0, `Problema: ${problem.label}`)
  }
  return lines
}

/** Normalizza lo stato che arriva dal browser: solo fasi e problemi conosciuti, testi corti. */
export function cleanScriptState(input: unknown): ScriptState {
  const raw = (input ?? {}) as Partial<ScriptState>
  const ids = new Set(SCRIPT_STEPS.map((s) => s.id))
  const done: ScriptState["done"] = {}
  const notes: ScriptState["notes"] = {}
  for (const [k, v] of Object.entries(raw.done ?? {})) if (ids.has(k as ScriptStepId) && v === true) done[k as ScriptStepId] = true
  for (const [k, v] of Object.entries(raw.notes ?? {}))
    if (ids.has(k as ScriptStepId) && typeof v === "string" && v.trim()) notes[k as ScriptStepId] = v.slice(0, 2000)
  const prob = SCRIPT_PROBLEMS.some((p) => p.id === raw.prob) ? (raw.prob as ScriptProblem) : ""
  return { done, notes, prob }
}
