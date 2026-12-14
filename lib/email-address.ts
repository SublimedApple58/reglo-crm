// Indirizzi email degli ospiti (Gabriele, 14/12/2026): Google rifiuta l'intero evento se un ospite ha
// un'email non valida (es. «info@autoscuola.it.» con il punto finale, o con uno spazio). Si ripuliscono
// spazi e punteggiatura finale; quelli ancora non validi non si aggiungono.

const EMAIL_RE = /^[^\s@,;:<>()"]+@[^\s@,;:<>()"]+\.[a-z]{2,}$/i

/** Toglie spazi, «mailto:» e punteggiatura in fondo; minuscole. */
export function cleanEmail(value: string) {
  return value.trim().replace(/^mailto:/i, "").replace(/[.,;:]+$/, "").trim().toLowerCase()
}

export function isEmail(value: string) {
  return EMAIL_RE.test(value)
}

/** Lista pulita, senza doppioni e senza indirizzi non validi. */
export function cleanEmails(values: string[]) {
  return [...new Set(values.map(cleanEmail))].filter(isEmail)
}
