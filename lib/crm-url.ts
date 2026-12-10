/**
 * Indirizzo pubblico del CRM, per i link assoluti (eventi Google, email, link di prenotazione).
 * NEXTAUTH_URL non è impostata in produzione: senza, i link restavano «/autoscuola/…» e non si aprivano.
 */
export const CRM_URL = (process.env.NEXTAUTH_URL || "https://sales.reglo.it").replace(/\/+$/, "")
