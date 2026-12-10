// Email automatiche ai prospect (prenotazioni online), inviate con Resend (resend.com).
// Variabili: RESEND_API_KEY e BOOKING_EMAIL_FROM (es. «Reglo <prenotazioni@reglo.it>», dominio verificato su Resend).
// Senza RESEND_API_KEY non parte niente: resta comunque l'invito di Google Calendar.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

export function emailConfigured() {
  return !!process.env.RESEND_API_KEY
}

async function send(to: string, subject: string, html: string, replyTo?: string) {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.BOOKING_EMAIL_FROM ?? "Reglo <prenotazioni@reglo.it>",
      to: [to],
      subject,
      html,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  })
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`)
  return true
}

type BookingMail = {
  to: string
  name: string
  autoscuola: string
  /** «giovedì 17 dicembre alle 15:30» */
  when: string
  minutes: number
  meetLink: string | null
  /** Pagina della demo con Riprogramma e Annulla. */
  manageLink?: string
  /** Demo spostata dal prospect: oggetto e testo «spostata». */
  moved?: boolean
  sales: { name: string; email: string; phone: string | null }
}

function layout(body: string, sales: BookingMail["sales"]) {
  const contact = ["reglo.it", sales.phone].filter(Boolean).map((s) => esc(s!)).join(" | ")
  return `<!doctype html><html lang="it"><body style="margin:0;padding:0;background:#ffffff">
<div style="max-width:520px;margin:0 auto;padding:32px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#222222">
${body}
<p style="margin:28px 0 0">A presto,<br>${esc(sales.name.split(" ")[0])}</p>
<p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#6a6a6a"><strong style="color:#111111">${esc(sales.name)}</strong><br>Reglo<br>${contact}</p>
</div></body></html>`
}

function meetButton(link: string | null) {
  if (!link) return ""
  return `<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">Entra nella call</a></p>`
}

function manage(link: string | undefined) {
  if (!link) return ""
  const a = (label: string) => `<a href="${esc(link)}" style="color:#111111;text-decoration:underline">${label}</a>`
  return `<p style="margin:16px 0 0;font-size:14px;color:#6a6a6a">Hai bisogno di fare una modifica? ${a("Riprogramma")} o ${a("Annulla")}</p>`
}

/** Subito dopo la prenotazione (e dopo uno spostamento fatto dal prospect). */
export function sendBookingConfirmation(m: BookingMail) {
  const first = m.name.split(" ")[0]
  const html = layout(
    `<p style="margin:0">Ciao ${esc(first)},</p>
<p style="margin:16px 0 0">${m.moved ? `la demo di Reglo per ${esc(m.autoscuola)} è stata spostata. Ci vediamo` : `grazie per aver prenotato la demo di Reglo per ${esc(m.autoscuola)}. Ci vediamo`} <strong style="color:#111111">${esc(m.when)}</strong> in videochiamata, dura circa ${m.minutes} minuti.</p>
${meetButton(m.meetLink)}
<p style="margin:0">${m.moved ? "L’invito di Google Calendar è già aggiornato con il nuovo orario." : "Vi è arrivato anche l’invito di Google Calendar: accettatelo così vi resta in agenda."}</p>
${manage(m.manageLink)}`,
    m.sales
  )
  return send(m.to, m.moved ? `Demo Reglo spostata: ${m.when}` : `Demo Reglo confermata: ${m.when}`, html, m.sales.email)
}

/** Il giorno prima (cron /api/cron/promemoria-prenotazioni). */
export function sendBookingReminder(m: BookingMail) {
  const first = m.name.split(" ")[0]
  const html = layout(
    `<p style="margin:0">Ciao ${esc(first)},</p>
<p style="margin:16px 0 0">vi ricordiamo la demo di Reglo di domani, <strong style="color:#111111">${esc(m.when)}</strong>. In ${m.minutes} minuti vi mostriamo come gestire guide, istruttori e allievi in un solo posto.</p>
${meetButton(m.meetLink)}
<p style="margin:0">Se non riuscite più a esserci potete spostarla o annullarla da qui sotto, oppure rispondete a questa email.</p>
${manage(m.manageLink)}`,
    m.sales
  )
  return send(m.to, `Domani la demo Reglo: ${m.when}`, html, m.sales.email)
}

/** Orario fuori disponibilità: la richiesta è arrivata, l'orario lo conferma il venditore. */
export function sendBookingRequest(m: BookingMail) {
  const first = m.name.split(" ")[0]
  const html = layout(
    `<p style="margin:0">Ciao ${esc(first)},</p>
<p style="margin:16px 0 0">abbiamo ricevuto la vostra richiesta di demo per ${esc(m.autoscuola)}, <strong style="color:#111111">${esc(m.when)}</strong>. È fuori dai nostri orari liberi: vi contattiamo a breve per confermarla o proporvi un orario vicino.</p>
<p style="margin:16px 0 0">Per qualsiasi cosa rispondete pure a questa email.</p>`,
    m.sales
  )
  return send(m.to, `Richiesta di demo Reglo: ${m.when}`, html, m.sales.email)
}
