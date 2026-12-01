// Fonte unica di nomi, colori e ordine degli stati. Le righe di pipeline_stages servono solo
// al vincolo su autoscuole.stage_id: label e color nel DB possono essere vecchi, non usarli nella UI.
export const STAGES = [
  { id: "da_chiamare", label: "Da chiamare", color: "#8a8a8a", tone: "slate", order: 0 },
  { id: "da_richiamare", label: "Da richiamare", color: "#5b7a99", tone: "slate", order: 1 },
  { id: "non_interessato", label: "Non interessato", color: "#c13515", tone: "red", order: 2 },
  { id: "follow_up", label: "Follow up", color: "#2f5fc4", tone: "blue", order: 3 },
  { id: "email", label: "Email", color: "#0f8a72", tone: "teal", order: 4 },
  { id: "in_attesa", label: "In attesa", color: "#7a52e0", tone: "violet", order: 5 },
  { id: "appuntamento", label: "Appuntamento", color: "#1f9d55", tone: "green", order: 6 },
  { id: "no_show", label: "No show", color: "#d9822b", tone: "orange", order: 7 },
  { id: "in_prova", label: "In prova", color: "#b8901a", tone: "yellow", order: 8 },
  { id: "cliente", label: "Cliente", color: "#111111", tone: "black", order: 9 },
  { id: "non_chiuso", label: "Non chiuso", color: "#7a1f1f", tone: "red", order: 10 },
  { id: "abbandonato", label: "Ci hanno abbandonato", color: "#e0561f", tone: "orange", order: 11 },
  { id: "nuove_features", label: "Nuove features", color: "#a35ce0", tone: "violet", order: 12 },
] as const

export const STAGE_DESCRIPTIONS: Record<string, string> = {
  da_chiamare: "Nuovi lead inseriti, ancora da contattare.",
  da_richiamare: "Già chiamati ma senza risposta, o da richiamare più tardi.",
  non_interessato: "Contattati, non interessati in questo momento.",
  follow_up: "Da richiamare per un follow up telefonico.",
  email: "In attesa di risposta a una email.",
  in_attesa: "Hanno fatto la demo ma aspettano nuove funzioni o devono decidere.",
  appuntamento: "Demo fissata in calendario.",
  no_show: "Non si sono presentati all’appuntamento.",
  in_prova: "Mese di prova in corso, alla scadenza passano a Cliente.",
  cliente: "Contratto firmato e fattura pagata.",
  non_chiuso: "Trattativa non andata a buon fine.",
  abbandonato: "Erano clienti e hanno disdetto.",
  nuove_features: "Interessati a funzioni non ancora disponibili.",
}

export function getStage(id: string): (typeof STAGES)[number] {
  return STAGES.find((s) => s.id === id) ?? STAGES[0]
}

/** Testo dei cambi di stato nello storico: «Da chiamare → Email». */
export function stageChangeText(from: string | null, to: string) {
  return from && from !== to ? `${getStage(from).label} → ${getStage(to).label}` : `→ ${getStage(to).label}`
}

export type StageId = (typeof STAGES)[number]["id"]

// Durata del mese di prova (giorni) — countdown badge in pipeline
export const TRIAL_DAYS = 30

export const ROLES = ["sales", "admin", "both"] as const
export type Role = (typeof ROLES)[number]

export const PROVINCES_LAZIO = [
  { code: "RM", name: "Roma", lat: 41.9028, lng: 12.4964 },
  { code: "LT", name: "Latina", lat: 41.4676, lng: 12.9037 },
  { code: "FR", name: "Frosinone", lat: 41.6399, lng: 13.3499 },
  { code: "VT", name: "Viterbo", lat: 42.4201, lng: 12.1076 },
  { code: "RI", name: "Rieti", lat: 42.4025, lng: 12.8579 },
] as const

// Keep backward compatibility alias
export const PROVINCES = PROVINCES_LAZIO

export const RESOURCE_CATEGORIES = [
  { id: "script", label: "Script chiamate", icon: "phone", color: "#1a1a2e" },
  { id: "template", label: "Template email", icon: "mail", color: "#2563EB" },
  { id: "obiezioni", label: "Gestione obiezioni", icon: "shield", color: "#D97706" },
  { id: "listino", label: "Listino", icon: "file-text", color: "#16A34A" },
  { id: "playbook", label: "Playbook", icon: "book-open", color: "#7C3AED" },
] as const

export const NEWS_CATEGORIES = [
  { id: "COMMISSIONI", color: "#1a1a2e" },
  { id: "PRODOTTO", color: "#2563EB" },
  { id: "MOBILE", color: "#16A34A" },
] as const

export const COMMISSION_TIERS = [
  { tier: "Setter", rate: 0.30, desc: "Commissione del 30% sul valore del contratto quando si agisce come setter" },
  { tier: "Close", rate: 0.10, desc: "Commissione del 10% sul valore del contratto in fase di chiusura" },
  { tier: "In solitaria", rate: 0.40, desc: "Commissione del 40% sul valore del contratto quando si gestisce l'intero ciclo di vendita", highlight: true },
] as const

export const REGIONI_PROVINCE: Record<string, string[]> = {
  "Abruzzo": ["AQ", "CH", "PE", "TE"],
  "Basilicata": ["MT", "PZ"],
  "Calabria": ["CZ", "CS", "KR", "RC", "VV"],
  "Campania": ["AV", "BN", "CE", "NA", "SA"],
  "Emilia-Romagna": ["BO", "FE", "FC", "MO", "PR", "PC", "RA", "RE", "RN"],
  "Friuli Venezia Giulia": ["GO", "PN", "TS", "UD"],
  "Lazio": ["FR", "LT", "RI", "RM", "VT"],
  "Liguria": ["GE", "IM", "SP", "SV"],
  "Lombardia": ["BG", "BS", "CO", "CR", "LC", "LO", "MN", "MI", "MB", "PV", "SO", "VA"],
  "Marche": ["AN", "AP", "FM", "MC", "PU"],
  "Molise": ["CB", "IS"],
  "Piemonte": ["AL", "AT", "BI", "CN", "NO", "TO", "VB", "VC"],
  "Puglia": ["BA", "BT", "BR", "FG", "LE", "TA"],
  "Sardegna": ["CA", "NU", "OR", "SS", "SU"],
  "Sicilia": ["AG", "CL", "CT", "EN", "ME", "PA", "RG", "SR", "TP"],
  "Toscana": ["AR", "FI", "GR", "LI", "LU", "MS", "PI", "PT", "PO", "SI"],
  "Trentino-Alto Adige": ["BZ", "TN"],
  "Umbria": ["PG", "TR"],
  "Valle d'Aosta": ["AO"],
  "Veneto": ["BL", "PD", "RO", "TV", "VE", "VR", "VI"],
}

export const PROVINCE_NAMES: Record<string, string> = {
  AG: "Agrigento", AL: "Alessandria", AN: "Ancona", AO: "Aosta", AP: "Ascoli Piceno",
  AQ: "L'Aquila", AR: "Arezzo", AT: "Asti", AV: "Avellino", BA: "Bari",
  BG: "Bergamo", BI: "Biella", BL: "Belluno", BN: "Benevento", BO: "Bologna",
  BR: "Brindisi", BS: "Brescia", BT: "Barletta-Andria-Trani", BZ: "Bolzano",
  CA: "Cagliari", CB: "Campobasso", CE: "Caserta", CH: "Chieti", CL: "Caltanissetta",
  CN: "Cuneo", CO: "Como", CR: "Cremona", CS: "Cosenza", CT: "Catania",
  CZ: "Catanzaro", EN: "Enna", FC: "Forlì-Cesena", FE: "Ferrara", FG: "Foggia",
  FI: "Firenze", FM: "Fermo", FR: "Frosinone", GE: "Genova", GO: "Gorizia",
  GR: "Grosseto", IM: "Imperia", IS: "Isernia", KR: "Crotone", LC: "Lecco",
  LE: "Lecce", LI: "Livorno", LO: "Lodi", LT: "Latina", LU: "Lucca",
  MB: "Monza e Brianza", MC: "Macerata", ME: "Messina", MI: "Milano", MN: "Mantova",
  MO: "Modena", MS: "Massa-Carrara", MT: "Matera", NA: "Napoli", NO: "Novara",
  NU: "Nuoro", OR: "Oristano", PA: "Palermo", PC: "Piacenza", PD: "Padova",
  PE: "Pescara", PG: "Perugia", PI: "Pisa", PN: "Pordenone", PO: "Prato",
  PR: "Parma", PT: "Pistoia", PU: "Pesaro e Urbino", PV: "Pavia", PZ: "Potenza",
  RA: "Ravenna", RC: "Reggio Calabria", RE: "Reggio Emilia", RG: "Ragusa",
  RI: "Rieti", RM: "Roma", RN: "Rimini", RO: "Rovigo", SA: "Salerno",
  SI: "Siena", SO: "Sondrio", SP: "La Spezia", SR: "Siracusa", SS: "Sassari",
  SU: "Sud Sardegna", SV: "Savona", TA: "Taranto", TE: "Teramo", TN: "Trento",
  TO: "Torino", TP: "Trapani", TR: "Terni", TS: "Trieste", TV: "Treviso",
  UD: "Udine", VA: "Varese", VB: "Verbano-Cusio-Ossola", VC: "Vercelli",
  VE: "Venezia", VI: "Vicenza", VR: "Verona", VT: "Viterbo", VV: "Vibo Valentia",
}

export const EVENT_PRESETS = [
  { id: "primo_contatto", label: "Primo contatto", titleTemplate: "Primo contatto con {autoscuola}", duration: 15, meet: false },
  { id: "follow_up", label: "Follow-up", titleTemplate: "Follow-up con {autoscuola}", duration: 30, meet: false },
  { id: "demo", label: "Demo", titleTemplate: "Demo per {autoscuola}", duration: 45, meet: true },
  { id: "chiusura", label: "Chiusura", titleTemplate: "Chiusura con {autoscuola}", duration: 60, meet: true },
  { id: "onboarding", label: "Onboarding", titleTemplate: "Onboarding {autoscuola}", duration: 60, meet: true },
  { id: "custom", label: "Personalizzato", titleTemplate: "", duration: 60, meet: true },
] as const

export type EventPresetId = (typeof EVENT_PRESETS)[number]["id"]

export const SALES_COLORS = [
  "#1a1a2e", "#2563EB", "#16A34A", "#D97706", "#7C3AED",
  "#c13515", "#0891B2", "#EA580C", "#0D9488",
] as const
