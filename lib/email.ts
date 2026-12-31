import { type BookingMail, cancelledMail, confirmationMail, movedMail, type Rendered, reminderMail, requestMail } from "@/lib/email-template"
import { assertCanWrite } from "@/lib/view-as"

// Email automatiche ai prospect (prenotazioni online), inviate con Resend (resend.com). Testi e grafica in
// lib/email-template.ts. Il dominio reglo.it è già verificato su Resend (lo usa la web app).
// Mittente (Gabriele, 10/12/2026): nome del venditore e indirizzo no-reply, es. «Aurora di Reglo
// <no-reply@reglo.it>»; «rispondi a» = email del venditore, così le risposte arrivano a lui.
// Variabili: RESEND_API_KEY (la stessa della web app) e, facoltativa, BOOKING_EMAIL_FROM (solo l'indirizzo).
// Senza RESEND_API_KEY non parte niente: resta comunque l'invito di Google Calendar.

export type { BookingMail }

export function emailConfigured() {
  return !!process.env.RESEND_API_KEY
}

/** «Aurora di Reglo»; senza nome solo «Reglo». Niente caratteri che rompono l'intestazione. */
function sender(name: string) {
  const first = name.trim().split(/\s+/)[0]?.replace(/[^\p{L}' -]/gu, "")
  return first ? `${first} di Reglo` : "Reglo"
}

async function send(to: string, mail: Rendered, sales: BookingMail["sales"]) {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  await assertCanWrite()
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `${sender(sales.name)} <${process.env.BOOKING_EMAIL_FROM || "no-reply@reglo.it"}>`,
      to: [to],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      ...(sales.email ? { reply_to: sales.email } : {}),
    }),
  })
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`)
  return true
}

/** Subito dopo la prenotazione (o la conferma di una richiesta); `moved` = spostata dal prospect. */
export function sendBookingConfirmation(m: BookingMail) {
  return send(m.to, m.moved ? movedMail(m) : confirmationMail(m), m.sales)
}

/** Un'ora prima (cron /api/cron/promemoria-prenotazioni, ogni mezz'ora). */
export function sendBookingReminder(m: BookingMail) {
  return send(m.to, reminderMail(m), m.sales)
}

/** Orario fuori disponibilità: la richiesta è arrivata, l'orario lo conferma il venditore. */
export function sendBookingRequest(m: BookingMail) {
  return send(m.to, requestMail(m), m.sales)
}

/** Il prospect ha annullato la demo dalla sua pagina. */
export function sendBookingCancelled(m: BookingMail) {
  return send(m.to, cancelledMail(m), m.sales)
}
