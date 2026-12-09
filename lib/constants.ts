// Fonte unica di nomi, colori e ordine degli stati. Le righe di pipeline_stages servono solo
// al vincolo su autoscuole.stage_id: label e color nel DB possono essere vecchi, non usarli nella UI.
export const STAGES = [
  { id: "da_chiamare", label: "Da chiamare", color: "#9CA3AF", group: "attivi" },
  { id: "non_risponde", label: "Non risponde", color: "#CBD5E1", group: "attivi" },
  { id: "da_richiamare", label: "Da richiamare", color: "#64748B", group: "attivi" },
  { id: "appuntamento", label: "Appuntamento", color: "#22A55B", group: "attivi" },
  { id: "no_show", label: "No show", color: "#F08C3A", group: "attivi" },
  { id: "post_demo", label: "Post demo", color: "#3B82F6", group: "attivi" },
  { id: "in_prova", label: "In prova", color: "#C9A227", group: "attivi" },
  { id: "contratto_inviato", label: "Contratto inviato", color: "#14B8A6", group: "attivi" },
  { id: "contratto_firmato", label: "Contratto firmato", color: "#0F766E", group: "attivi" },
  { id: "fattura_inviata", label: "Fattura inviata", color: "#0E7490", group: "attivi" },
  { id: "cliente", label: "Cliente", color: "#111111", group: "attivi" },
  { id: "da_risentire", label: "Da risentire più avanti", color: "#C4B5FD", group: "uscita" },
  { id: "nuove_features", label: "Nuove features", color: "#9B59D0", group: "uscita" },
  { id: "non_interessato", label: "Non interessato", color: "#D9573B", group: "uscita" },
  { id: "non_chiuso", label: "Non chiuso", color: "#7F1D1D", group: "uscita" },
  { id: "ex_cliente", label: "Ex cliente", color: "#8B5E3C", group: "uscita" },
  { id: "non_valido", label: "Non valido", color: "#57534E", group: "uscita" },
] as const

export const STAGE_DESCRIPTIONS: Record<string, string> = {
  da_chiamare: "Nuovi lead inseriti, ancora da contattare.",
  non_risponde: "Nessuna risposta dopo 3 o 4 tentativi. Riprovare in orari diversi.",
  da_richiamare: "Hanno chiesto di essere richiamati (titolare assente, orario specifico, ecc.).",
  appuntamento: "Demo fissata in calendario.",
  no_show: "Non si sono presentati all’appuntamento. Da richiamare subito per riprogrammare.",
  post_demo: "Hanno fatto la demo e devono decidere se acquistare o aspettano altro materiale.",
  in_prova: "Mese di prova in corso. Alla scadenza passano a Contratto inviato se confermano, altrimenti a Non chiuso.",
  contratto_inviato: "Contratto inviato su DocuSign, in attesa di firma.",
  contratto_firmato: "Contratto firmato, fattura ancora da inviare.",
  fattura_inviata: "Fattura inviata, in attesa di pagamento.",
  cliente: "Fattura pagata, cliente attivo.",
  da_risentire: "Interessati ma non ora. Indicare sempre il mese di ricontatto.",
  nuove_features: "Interessati a funzioni non ancora disponibili.",
  non_interessato: "Contattati, non interessati al servizio.",
  non_chiuso: "Trattativa non andata a buon fine dopo la demo.",
  ex_cliente: "Clienti che hanno pagato e poi disdetto.",
  non_valido: "Numero sbagliato, autoscuola chiusa, doppioni.",
}

/**
 * Stati tolti a dicembre 2026 (contatti spostati da scripts/migra-stati-2026-12.ts).
 * Restano solo per leggere lo storico: non si possono più scegliere.
 */
const OLD_STAGE_LABELS: Record<string, string> = {
  follow_up: "Follow up",
  email: "Email",
  in_attesa: "In attesa",
  abbandonato: "Ci hanno abbandonato",
}

export function getStage(id: string): (typeof STAGES)[number] {
  return STAGES.find((s) => s.id === id) ?? STAGES[0]
}

/** Nome di uno stato, anche di quelli tolti (per lo storico). */
export function stageLabel(id: string) {
  return OLD_STAGE_LABELS[id] ?? getStage(id).label
}

/** Id di uno stato dal suo nome, anche tolto: lo storico salva «Da chiamare → Email». */
export function stageIdFromLabel(label: string) {
  return (
    STAGES.find((s) => s.label === label)?.id ??
    Object.keys(OLD_STAGE_LABELS).find((id) => OLD_STAGE_LABELS[id] === label) ??
    null
  )
}

/** Testo dei cambi di stato nello storico: «Da chiamare → Email». */
export function stageChangeText(from: string | null, to: string) {
  return from && from !== to ? `${stageLabel(from)} → ${stageLabel(to)}` : `→ ${stageLabel(to)}`
}

/** Motivi obbligatori quando si sposta in «Non chiuso» o «Non valido». */
export const NON_CHIUSO_REASONS = ["Prezzo", "Hanno già un gestionale", "Timing", "Decisore assente", "Altro"] as const
export const NON_VALIDO_REASONS = ["Numero sbagliato", "Autoscuola chiusa", "Doppione"] as const

export const MONTHS_IT = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
] as const

export type StageId = (typeof STAGES)[number]["id"]

// Durata della prova proposta quando si sposta in «In prova» (giorni, si cambia con più e meno)
export const TRIAL_DAYS = 31
export const TRIAL_DAYS_MAX = 120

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

/** Regione di una sigla di provincia (null se la sigla non è riconosciuta). */
export function regionOfProvince(province: string): string | null {
  for (const [region, provinces] of Object.entries(REGIONI_PROVINCE)) if (provinces.includes(province)) return region
  return null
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

// Tipi di evento (specifiche, sezione 4). Il tipo si salva sull'evento Google (extendedProperties.private.crmKind):
// per Demo e Post demo il CRM crea da solo il follow up 24 ore prima (lib/follow-up.ts).
export const EVENT_PRESETS = [
  { id: "demo", label: "Demo", titleTemplate: "Demo con {autoscuola}", duration: 45, meet: true },
  { id: "post_demo", label: "Post demo", titleTemplate: "Post demo con {autoscuola}", duration: 45, meet: true },
  { id: "custom", label: "Personalizzato", titleTemplate: "Meeting con {autoscuola}", duration: 60, meet: true },
] as const

export type EventPresetId = (typeof EVENT_PRESETS)[number]["id"]

export const SALES_COLORS = [
  "#1a1a2e", "#2563EB", "#16A34A", "#D97706", "#7C3AED",
  "#c13515", "#0891B2", "#EA580C", "#0D9488",
] as const
