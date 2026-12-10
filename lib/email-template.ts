// Email ai prospect delle prenotazioni online (Gabriele, 10/12/2026). Modulo puro: niente Resend né env,
// così le anteprime si aprono nel browser (scripts/anteprime-email.ts) e lo stile si prova senza inviare.
// Stessa grafica delle email della web app (reglo/email/template.ts): bianco e nero, niente cornici,
// marchio in testata, tabelle e stile inline perché regga anche su Outlook e Gmail. In più: il riepilogo
// della demo tra due fili, il bottone per entrare nella call, «Riprogramma o Annulla» e la firma di chi
// segue l'autoscuola (rispondendo si scrive a lui).

const C = { ink: "#111111", text: "#222222", body: "#444444", muted: "#6a6a6a", soft: "#929292", hairline: "#ececec" }
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
const LOGO = "https://app.reglo.it/images/nav/logo-reglo-tight.png"
const SITE = "https://www.reglo.it"

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

export type BookingMail = {
  to: string
  name: string
  autoscuola: string
  /** «giovedì 17 dicembre alle 15:30» */
  when: string
  minutes: number
  meetLink: string | null
  /** Pagina della demo con Riprogramma e Annulla. */
  manageLink?: string
  /** Demo spostata dal prospect. */
  moved?: boolean
  /** Annullata: la data di prima e il link per prenotarne un'altra. */
  bookAgain?: string
  sales: { name: string; email: string; phone: string | null }
}

export type Rendered = { subject: string; html: string; text: string }

type Content = {
  subject: string
  preheader: string
  heading: string
  paragraphs: string[]
  /** Righe del riepilogo: etichetta e valore (testo semplice). */
  rows?: [string, string][]
  struck?: boolean
  cta?: { label: string; url: string } | null
  after?: string[]
  /** «Hai bisogno di fare una modifica? Riprogramma o Annulla» */
  manageLink?: string
  sales: BookingMail["sales"]
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ""
const p = (text: string, top: number) =>
  `<tr><td style="padding:${top}px 0 0; font-family:${FONT}; font-size:15px; line-height:1.65; color:${C.body};">${text}</td></tr>`
const hairline = `<div style="height:1px; line-height:1px; font-size:0; background:${C.hairline};">&nbsp;</div>`

function render(c: Content): Rendered {
  const rows = c.rows?.length
    ? `<tr><td style="padding:26px 0 0;">${hairline}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0;">
          ${c.rows
            .map(
              ([label, value]) => `<tr>
            <td valign="top" width="96" style="padding:10px 12px 10px 0; width:96px; font-family:${FONT}; font-size:14px; line-height:1.5; color:${C.muted};">${esc(label)}</td>
            <td valign="top" style="padding:10px 0; font-family:${FONT}; font-size:14px; line-height:1.5; font-weight:500; color:${c.struck ? C.soft : C.ink};${c.struck ? " text-decoration:line-through;" : ""}">${esc(value).replace(/\n/g, "<br />")}</td>
          </tr>`
            )
            .join("")}
        </table>${hairline}</td></tr>`
    : ""
  const cta = c.cta
    ? `<tr><td style="padding:26px 0 0;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td bgcolor="${C.ink}" style="background:${C.ink}; border-radius:12px;">
            <a href="${esc(c.cta.url)}" style="display:inline-block; padding:13px 26px; font-family:${FONT}; font-size:14px; font-weight:600; color:#ffffff; text-decoration:none;">${esc(c.cta.label)}</a>
          </td>
        </tr></table>
        ${c.cta.url.startsWith("https://meet.google.com/") ? `<div style="padding:10px 0 0; font-family:${FONT}; font-size:12.5px; color:${C.soft};">Oppure copia il link: <span style="color:${C.muted};">${esc(c.cta.url.replace(/^https:\/\//, ""))}</span></div>` : ""}
      </td></tr>`
    : ""
  const manage = c.manageLink
    ? `<tr><td style="padding:22px 0 0; font-family:${FONT}; font-size:14px; line-height:1.6; color:${C.muted};">Hai bisogno di fare una modifica? <a href="${esc(c.manageLink)}" style="color:${C.ink}; text-decoration:underline;">Riprogramma</a> o <a href="${esc(c.manageLink)}" style="color:${C.ink}; text-decoration:underline;">Annulla</a></td></tr>`
    : ""
  const contact = [c.sales.phone, c.sales.email].filter(Boolean).map((s) => esc(s!)).join(`<span style="color:#d6d6d6; padding:0 7px;">/</span>`)

  const html = `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>${esc(c.heading)}</title>
  </head>
  <body style="margin:0; padding:0; background:#ffffff; -webkit-font-smoothing:antialiased;">
    <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent; visibility:hidden;">${esc(c.preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="background:#ffffff; margin:0; padding:0; width:100%;">
      <tr>
        <td align="center" style="padding:40px 24px 48px;">
          <table role="presentation" width="580" cellpadding="0" cellspacing="0" border="0" align="center" style="width:100%; max-width:580px; text-align:left;">
            <tr>
              <td style="padding:0 0 22px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                  <td bgcolor="#ffffff" width="42" height="42" align="center" valign="middle" style="background:#ffffff; width:42px; height:42px;">
                    <img src="${LOGO}" width="42" height="42" alt="Reglo" style="display:block; width:42px; height:42px;" />
                  </td>
                  <td valign="middle" style="padding-left:14px; font-family:${FONT}; line-height:1.35;">
                    <div style="font-size:22px; font-weight:600; letter-spacing:-0.4px; color:${C.ink};">Reglo</div>
                    <div style="font-size:13px; color:${C.muted};">La tua autoscuola, semplice.</div>
                  </td>
                </tr></table>
              </td>
            </tr>
            <tr><td style="padding:0;">${hairline}</td></tr>
            <tr>
              <td style="padding:32px 0 0;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr><td style="font-family:${FONT}; font-size:23px; line-height:1.28; font-weight:600; letter-spacing:-0.3px; color:${C.ink};">${esc(c.heading)}</td></tr>
                  ${c.paragraphs.map((t, i) => p(t, i === 0 ? 14 : 12)).join("")}
                  ${rows}${cta}
                  ${(c.after ?? []).map((t) => p(t, 18)).join("")}
                  ${manage}
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:40px 0 0;">
                <div style="width:36px; height:1px; line-height:1px; font-size:0; background:#d6d6d6;">&nbsp;</div>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr><td style="padding:20px 0 0; font-family:${FONT}; font-size:14px; line-height:1.6; color:${C.body};">A presto,<br /><strong style="color:${C.ink}; font-weight:600;">${esc(c.sales.name)}</strong> · Reglo</td></tr>
                  ${contact ? `<tr><td style="padding:4px 0 0; font-family:${FONT}; font-size:13px; line-height:1.6; color:${C.muted};">${contact}</td></tr>` : ""}
                  <tr><td style="padding:18px 0 0; font-family:${FONT}; font-size:13px; line-height:1.6; color:${C.body};"><a href="${SITE}" style="color:${C.body}; text-decoration:none; font-weight:500;">reglo.it</a></td></tr>
                  <tr><td style="padding:9px 0 0; font-family:${FONT}; font-size:11.5px; line-height:1.6; color:#b2b2b2;">Ricevi questa email perché hai prenotato una demo con Reglo. Per qualsiasi cosa rispondi pure: arriva a ${esc(firstName(c.sales.name) || "noi")}.</td></tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

  const strip = (t: string) => t.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"')
  const text = [
    c.heading,
    "",
    ...c.paragraphs.map(strip).flatMap((t) => [t, ""]),
    ...(c.rows ?? []).map(([l, v]) => `${l}: ${v.replace(/\n/g, ", ")}${c.struck ? " (annullata)" : ""}`),
    ...(c.cta ? ["", `${c.cta.label}: ${c.cta.url}`] : []),
    ...(c.after ?? []).map(strip).flatMap((t) => ["", t]),
    ...(c.manageLink ? ["", `Riprogramma o annulla: ${c.manageLink}`] : []),
    "",
    "—",
    `${c.sales.name} · Reglo`,
    [c.sales.phone, c.sales.email].filter(Boolean).join(" / "),
    "www.reglo.it",
  ].join("\n")

  return { subject: c.subject, html, text }
}

function summary(m: BookingMail): [string, string][] {
  return [
    ["Cosa", `Analisi Strategica Autoscuola${m.autoscuola ? ` · ${m.autoscuola}` : ""}`],
    ["Quando", `${m.when.charAt(0).toUpperCase()}${m.when.slice(1)}\n${m.minutes} minuti, ora italiana`],
    ["Con", m.sales.name],
    ["Dove", "Google Meet, in videochiamata"],
  ]
}

const hello = (m: BookingMail) => `Ciao ${esc(firstName(m.name))},`
const strong = (s: string) => `<strong style="color:${C.ink}; font-weight:600;">${esc(s)}</strong>`

/** Subito dopo la prenotazione (e quando il venditore conferma una richiesta). */
export function confirmationMail(m: BookingMail): Rendered {
  return render({
    subject: `Demo confermata: ${m.when}`,
    preheader: `Ci vediamo ${m.when} su Google Meet.`,
    heading: "La demo è confermata",
    paragraphs: [hello(m), `grazie per aver prenotato. Ci vediamo ${strong(m.when)} in videochiamata: in ${m.minutes} minuti guardiamo insieme come lavora oggi ${m.autoscuola ? esc(m.autoscuola) : "la tua autoscuola"} e dove si può risparmiare tempo.`],
    rows: summary(m),
    cta: m.meetLink ? { label: "Entra nella call", url: m.meetLink } : null,
    after: ["Ti è arrivato anche l’invito di Google Calendar: accettalo, così la demo ti resta in agenda."],
    manageLink: m.manageLink,
    sales: m.sales,
  })
}

/** Il prospect ha spostato la demo dalla sua pagina. */
export function movedMail(m: BookingMail): Rendered {
  return render({
    subject: `Demo spostata: ${m.when}`,
    preheader: `Nuovo orario: ${m.when}.`,
    heading: "La demo è stata spostata",
    paragraphs: [hello(m), `fatto: la demo è ora ${strong(m.when)}. Il link della videochiamata resta lo stesso e l’invito di Google Calendar è già aggiornato.`],
    rows: summary(m),
    cta: m.meetLink ? { label: "Entra nella call", url: m.meetLink } : null,
    manageLink: m.manageLink,
    sales: m.sales,
  })
}

/** Il giorno prima (cron /api/cron/promemoria-prenotazioni). */
export function reminderMail(m: BookingMail): Rendered {
  return render({
    subject: `Domani la demo con Reglo: ${m.when}`,
    preheader: `Ci vediamo domani su Google Meet.`,
    heading: "Ci vediamo domani",
    paragraphs: [hello(m), `ti ricordiamo la demo di domani, ${strong(m.when)}. Bastano un computer e una connessione: niente da installare.`],
    rows: summary(m),
    cta: m.meetLink ? { label: "Entra nella call", url: m.meetLink } : null,
    after: ["Non riesci più a esserci? Spostala con un clic qui sotto, così l’orario si libera per un’altra autoscuola."],
    manageLink: m.manageLink,
    sales: m.sales,
  })
}

/** Orario fuori dagli orari liberi: la richiesta è arrivata, la conferma il venditore. */
export function requestMail(m: BookingMail): Rendered {
  return render({
    subject: `Richiesta di demo ricevuta: ${m.when}`,
    preheader: "Ti confermiamo l’orario a breve.",
    heading: "Abbiamo ricevuto la tua richiesta",
    paragraphs: [hello(m), `hai chiesto la demo ${strong(m.when)}, fuori dai nostri orari liberi. Ti scriviamo a breve per confermarla o proporti un orario vicino.`],
    rows: summary(m).filter(([l]) => l !== "Dove"),
    after: ["Appena confermata ti arriva l’invito di Google Calendar con il link della videochiamata."],
    sales: m.sales,
  })
}

/** Il prospect ha annullato la demo dalla sua pagina. */
export function cancelledMail(m: BookingMail): Rendered {
  return render({
    subject: `Demo annullata: ${m.when}`,
    preheader: "Se vuoi, scegli un altro orario quando ti è comodo.",
    heading: "La demo è stata annullata",
    paragraphs: [hello(m), `come chiesto abbiamo annullato la demo di ${strong(m.when)}. Nessun problema: quando vuoi, scegli un altro orario.`],
    rows: summary(m),
    struck: true,
    cta: m.bookAgain ? { label: "Prenota un altro orario", url: m.bookAgain } : null,
    sales: m.sales,
  })
}
