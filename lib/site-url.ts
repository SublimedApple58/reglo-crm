/**
 * Indirizzo pubblico del CRM, per i link che escono dal sito (link di prenotazione, «Link CRM» negli
 * eventi Google). In produzione è sempre sales.reglo.it: NEXTAUTH_URL su Vercel non è affidabile
 * (senza, il link copiato da Disponibilità era solo «/prenota/nome» e non si apriva).
 */
export const SITE_URL =
  process.env.VERCEL_ENV === "production" ? "https://sales.reglo.it" : (process.env.NEXTAUTH_URL || "http://localhost:3001").replace(/\/$/, "")
