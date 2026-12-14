// Email ai prospect delle prenotazioni online. Modulo puro: niente Resend né env, così le anteprime si
// aprono nel browser e lo stile si prova senza inviare.
// Grafica copiata dall'email di conferma di Cal.com (Gabriele, 11/12/2026), in bianco e nero: card con
// testata (logo nero, che regge anche in modalità scura), titolo, righe Cosa / Quando / Chi / Dove
// separate da fili, piede grigio con Riprogramma e Annulla (aprono direttamente il passo giusto). Tag
// colorato e icona centrale per stato (`STATES`, icone in public/email/). «Entra nella call» solo nel promemoria
// di un'ora prima. Tabelle e stile inline perché regga su Outlook e Gmail.

import { DEMO_VIDEOS, videoPath } from "@/lib/demo-videos"

const C = { ink: "#111111", text: "#222222", muted: "#6a6a6a", soft: "#929292", line: "#ececec", band: "#f6f6f6", page: "#f3f3f3" }
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
const BASE = "https://sales.reglo.it"
const ASSETS = `${BASE}/email`
const LOGO = `${ASSETS}/reglo-logo.png`

/** Stato della demo: tag colorato in testata e icona al centro (Gabriele, 11/12/2026). */
const STATES = {
  confermata: { label: "Confermata", bg: "#e3f5ea", fg: "#1f8a4c" },
  ora: { label: "Tra un’ora", bg: "#efeafd", fg: "#6b46c1" },
  spostata: { label: "Spostata", bg: "#fdeedd", fg: "#c2620a" },
  annullata: { label: "Annullata", bg: "#fdecea", fg: "#c13515" },
  richiesta: { label: "Da confermare", bg: "#fdf5d3", fg: "#8a6800" },
} as const
type State = keyof typeof STATES
const SITE = "https://www.reglo.it"
const TITLE = "Analisi Strategica Autoscuola"
const ABOUT =
  "In questa consulenza analizzeremo come funziona oggi la tua autoscuola, capiremo dove si perdono tempo e opportunità e ti mostreremo interventi pratici per semplificare i processi e migliorare i risultati."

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
  /** Annullata: link per prenotarne un'altra. */
  bookAgain?: string
  sales: { name: string; email: string; phone: string | null }
}

export type Rendered = { subject: string; html: string; text: string }

type Content = {
  subject: string
  preheader: string
  state: State
  heading: string
  intro: string
  /** Bottone nero sotto il titolo (promemoria: «Entra nella call»; annullata: «Prenota un altro orario»). */
  cta?: { label: string; url: string } | null
  struck?: boolean
  /** Senza «Dove» (richiesta da confermare: il link arriva con la conferma). */
  noPlace?: boolean
  whenNote?: string
  manageLink?: string
  /** Annullata: piede grigio «Vuoi fissare un altro incontro? Prenota di nuovo». */
  bookAgain?: string
  /** Intro e testimonianze (lib/demo-videos.ts) come miniature con il tasto play. */
  videos?: boolean
  m: BookingMail
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ""
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** «giovedì 17 dicembre alle 15:30» → giorno e orario «15:30 – 16:15». */
function whenParts(when: string, minutes: number) {
  const [day, time] = when.split(" alle ")
  if (!time) return { day: cap(when), time: "" }
  const [h, mm] = time.split(":").map(Number)
  const end = h * 60 + mm + minutes
  const pad = (n: number) => String(n).padStart(2, "0")
  return { day: cap(day), time: `${time} – ${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}` }
}

/** Indirizzo email grigio e senza link automatico blu (Gmail e Apple Mail li colorano da soli). */
const mail = (address: string) =>
  `<a href="mailto:${esc(address)}" style="color:${C.muted}; text-decoration:none;">${esc(address)}</a>`

const person = (name: string, role: string, address: string, last: boolean) => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 ${last ? 0 : 14}px;"><tr>
    <td valign="top" width="30" style="width:30px; padding-top:1px;">
      <div style="width:22px; height:22px; line-height:22px; border-radius:11px; background:#eeeeee; text-align:center; font-family:${FONT}; font-size:11px; font-weight:600; color:${C.text};">${esc(name.trim().charAt(0).toUpperCase() || "?")}</div>
    </td>
    <td valign="top" style="font-family:${FONT}; font-size:15px; line-height:1.45; color:${C.ink};">
      <span style="font-weight:600;">${esc(name)}</span><span style="color:${C.soft}; font-size:13px;">&nbsp;&nbsp;${esc(role)}</span><br />
      <span style="font-size:14px;">${mail(address)}</span>
    </td>
  </tr></table>`

const row = (label: string, value: string, last = false) => {
  const border = last ? "" : ` border-bottom:1px solid ${C.line};`
  return `
  <tr>
    <td valign="top" width="110" style="width:110px; padding:22px 12px 22px 32px; font-family:${FONT}; font-size:15px; line-height:1.5; color:${C.muted};${border}">${label}</td>
    <td valign="top" style="padding:22px 32px 22px 0; font-family:${FONT}; font-size:15px; line-height:1.5; color:${C.ink};${border}">${value}</td>
  </tr>`
}

function render(c: Content): Rendered {
  const { m } = c
  const st = STATES[c.state]
  const w = whenParts(m.when, m.minutes)
  const strike = c.struck ? " text-decoration:line-through;" : ""
  const rows = [
    row("Cosa", `<div style="font-weight:600;${strike}">${TITLE} tra Reglo e ${esc(m.autoscuola || m.name)}</div><div style="padding-top:6px; color:${C.muted};">${ABOUT}</div>`),
    row(
      "Quando",
      `<div style="font-weight:600;${strike}">${esc(w.day)}</div><div style="color:${C.muted};${strike}">${esc(w.time)} (ora italiana)</div>${c.whenNote ? `<div style="padding-top:6px; color:${C.muted};">${esc(c.whenNote)}</div>` : ""}`
    ),
    row("Chi", person(m.sales.name, "Organizzatore", m.sales.email, false) + person(m.name, "Ospite", m.to, true), !!c.noPlace),
    ...(c.noPlace
      ? []
      : [
          row(
            "Dove",
            `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle" width="28" style="width:28px;"><img src="${ASSETS}/google-meet.png" width="20" height="20" alt="" style="display:block; width:20px; height:20px;" /></td><td valign="middle" style="font-family:${FONT}; font-size:15px; font-weight:600; color:${C.ink};">Google Meet</td></tr></table>${m.meetLink && !c.struck ? `<div style="padding:4px 0 0 28px;"><a href="${esc(m.meetLink)}" style="color:${C.ink}; text-decoration:underline;">${esc(m.meetLink)}</a></div>` : ""}`,
            true
          ),
        ]),
  ].join("")

  const cta = c.cta
    ? `<tr><td align="center" style="padding:24px 32px 32px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>
          <td bgcolor="${C.ink}" style="background:${C.ink}; border-radius:12px;">
            <a href="${esc(c.cta.url)}" style="display:inline-block; padding:14px 28px; font-family:${FONT}; font-size:15px; font-weight:600; color:#ffffff; text-decoration:none;">${esc(c.cta.label)}</a>
          </td>
        </tr></table>
      </td></tr>`
    : ""

  // Le email non riproducono video: miniatura con il tasto play disegnato sopra, apre /prenota/video
  const videos =
    c.videos && DEMO_VIDEOS.length > 0
      ? `<tr><td style="padding:28px 32px 6px; border-top:1px solid ${C.line};">
        <div style="font-family:${FONT}; font-size:17px; font-weight:700; letter-spacing:-0.3px; color:${C.ink};">Prima della call, guarda questi video</div>
        <div style="padding-top:4px; font-family:${FONT}; font-size:15px; line-height:1.5; color:${C.muted};">Cosa faremo insieme e cosa ne pensano le autoscuole che usano già Reglo.</div>
        ${DEMO_VIDEOS.map(
          (v) => `<a href="${BASE}${videoPath(v.id)}" style="display:block; margin-top:18px; text-decoration:none;">
          <img src="${BASE}${v.emailThumb}" width="536" alt="Guarda il video di ${esc(v.name)}" style="display:block; width:100%; max-width:536px; height:auto; border:0; border-radius:12px;" />
          <div style="padding-top:10px; font-family:${FONT}; font-size:15px; font-weight:600; color:${C.ink};">${esc(v.kind === "intro" ? "Cosa succede nella nostra call" : `${v.name}, ${v.role}`)}</div>
          <div style="font-family:${FONT}; font-size:14px; color:${C.muted};">Guarda il video · ${esc(v.duration)}</div>
        </a>`
        ).join("")}
      </td></tr>
      <tr><td style="height:24px; line-height:24px; font-size:0;">&nbsp;</td></tr>`
      : ""

  const band = `bgcolor="${C.band}" align="center" style="background:${C.band}; padding:20px 32px; border-top:1px solid ${C.line}; border-radius:0 0 16px 16px; font-family:${FONT}; font-size:14px; color:${C.muted};"`
  const footer = c.bookAgain
    ? `<tr><td ${band}>
        Vuoi fissare un altro incontro?&nbsp;
        <a href="${esc(c.bookAgain)}" style="color:${C.ink}; font-weight:600; text-decoration:none;">Prenota di nuovo</a>
      </td></tr>`
    : c.manageLink
    ? `<tr><td bgcolor="${C.band}" align="center" style="background:${C.band}; padding:20px 32px; border-top:1px solid ${C.line}; border-radius:0 0 16px 16px; font-family:${FONT}; font-size:14px; color:${C.muted};">
        Hai bisogno di una modifica?&nbsp;
        <a href="${esc(c.manageLink)}/riprogramma" style="color:${C.ink}; font-weight:600; text-decoration:none;">Riprogramma</a>
        <span style="color:#c4c4c4; padding:0 6px;">•</span>
        <a href="${esc(c.manageLink)}?annulla=1" style="color:${C.ink}; font-weight:600; text-decoration:none;">Annulla</a>
      </td></tr>`
    : ""

  const html = `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>${esc(c.heading)}</title>
  </head>
  <body style="margin:0; padding:0; background:${C.page}; -webkit-font-smoothing:antialiased;">
    <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent; visibility:hidden;">${esc(c.preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page}; width:100%;">
      <tr>
        <td align="center" style="padding:40px 16px 32px;">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center" bgcolor="#ffffff" style="width:100%; max-width:600px; background:#ffffff; border:1px solid #e4e4e4; border-radius:16px; text-align:left;">
            <tr>
              <td bgcolor="${C.band}" style="background:${C.band}; padding:22px 32px 20px; border-bottom:1px solid ${C.line}; border-radius:16px 16px 0 0;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
                  <td valign="middle">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                      <td valign="middle"><img src="${LOGO}" width="36" height="36" alt="Reglo" style="display:block; width:36px; height:36px; border-radius:9px;" /></td>
                      <td valign="middle" style="padding-left:12px; font-family:${FONT}; font-size:20px; font-weight:700; letter-spacing:-0.4px; color:${C.ink};">Reglo</td>
                    </tr></table>
                  </td>
                  <td valign="middle" align="right">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right"><tr>
                      <td bgcolor="${st.bg}" style="background:${st.bg}; border-radius:8px; padding:6px 12px; font-family:${FONT}; font-size:13px; font-weight:600; color:${st.fg}; white-space:nowrap;"><span style="font-size:9px; vertical-align:2px;">●</span>&nbsp; ${esc(st.label)}</td>
                    </tr></table>
                  </td>
                </tr></table>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:36px 32px 0;"><img src="${ASSETS}/stato-${c.state}.png" width="56" height="56" alt="" style="display:block; width:56px; height:56px; margin:0 auto;" /></td>
            </tr>
            <tr>
              <td align="center" style="padding:18px 32px 0; font-family:${FONT}; font-size:26px; line-height:1.25; font-weight:700; letter-spacing:-0.6px; color:${C.ink};">${esc(c.heading)}</td>
            </tr>
            <tr>
              <td align="center" style="padding:12px 40px ${c.cta ? "0" : "34px"}; font-family:${FONT}; font-size:16px; line-height:1.55; color:${C.muted};">${c.intro}</td>
            </tr>
            ${cta}
            <tr>
              <td style="padding:0; border-top:1px solid ${C.line};">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
              </td>
            </tr>
            ${videos}
            ${footer}
          </table>
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center" style="width:100%; max-width:600px;">
            <tr>
              <td align="center" style="padding:22px 24px 0; font-family:${FONT}; font-size:13px; line-height:1.6; color:${C.soft};">
                ${m.sales.email ? `Per qualsiasi domanda scrivi a ${esc(firstName(m.sales.name))}: <a href="mailto:${esc(m.sales.email)}" style="color:${C.muted}; text-decoration:underline;">${esc(m.sales.email)}</a>` : ""}
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:14px 24px 0;">
                <a href="${SITE}" style="font-family:${FONT}; font-size:16px; font-weight:700; letter-spacing:-0.3px; color:#9a9a9a; text-decoration:none;">Reglo</a>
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
    strip(c.intro),
    ...(c.cta ? ["", `${c.cta.label}: ${c.cta.url}`] : []),
    "",
    `Cosa: ${TITLE} tra Reglo e ${m.autoscuola || m.name}${c.struck ? " (annullata)" : ""}`,
    `Quando: ${w.day}, ${w.time} (ora italiana)`,
    `Chi: ${m.sales.name} (organizzatore, ${m.sales.email}); ${m.name} (ospite, ${m.to})`,
    ...(c.noPlace ? [] : [`Dove: Google Meet${m.meetLink && !c.struck ? ` ${m.meetLink}` : ""}`]),
    ...(c.videos && DEMO_VIDEOS.length > 0 ? ["", `Prima della call, guarda questi video: ${BASE}${videoPath()}`] : []),
    ...(c.bookAgain ? ["", `Prenota di nuovo: ${c.bookAgain}`] : []),
    ...(c.manageLink ? ["", `Riprogramma: ${c.manageLink}/riprogramma`, `Annulla: ${c.manageLink}?annulla=1`] : []),
    "",
    ...(m.sales.email ? [`Per qualsiasi domanda scrivi a ${firstName(m.sales.name)}: ${m.sales.email}`] : []),
    "Reglo · www.reglo.it",
  ].join("\n")

  return { subject: c.subject, html, text }
}

/** Subito dopo la prenotazione (e quando il venditore conferma una richiesta). */
export function confirmationMail(m: BookingMail): Rendered {
  return render({
    subject: `Demo confermata: ${m.when}`,
    preheader: `Ci vediamo ${m.when} su Google Meet.`,
    state: "confermata",
    heading: "La tua demo è confermata",
    intro: `Grazie per aver prenotato: ci vediamo in videochiamata. Ti abbiamo mandato anche l’invito di Google Calendar: accettalo e la demo ti resta in agenda.`,
    manageLink: m.manageLink,
    videos: true,
    m,
  })
}

/** Il prospect ha spostato la demo dalla sua pagina. */
export function movedMail(m: BookingMail): Rendered {
  return render({
    subject: `Demo spostata: ${m.when}`,
    preheader: `Nuovo orario: ${m.when}.`,
    state: "spostata",
    heading: "La tua demo è stata spostata",
    intro: `Fatto: ecco il nuovo orario. Il link della videochiamata resta lo stesso e l’invito di Google Calendar è già aggiornato.`,
    manageLink: m.manageLink,
    m,
  })
}

/** Un'ora prima (cron /api/cron/promemoria-prenotazioni, ogni mezz'ora). */
export function reminderMail(m: BookingMail): Rendered {
  return render({
    subject: "Tra un'ora la demo con Reglo",
    preheader: `Alle ${m.when.split(" alle ")[1] ?? ""} su Google Meet: entra dal link.`,
    state: "ora",
    heading: "Ci vediamo tra un’ora",
    intro: `La demo inizia tra poco. Basta un computer con la connessione: niente da installare.`,
    cta: m.meetLink ? { label: "Entra nella call", url: m.meetLink } : null,
    manageLink: m.manageLink,
    m,
  })
}

/** Orario fuori dagli orari liberi: la richiesta è arrivata, la conferma il venditore. */
export function requestMail(m: BookingMail): Rendered {
  return render({
    subject: `Richiesta di demo ricevuta: ${m.when}`,
    preheader: "Ti confermiamo l’orario a breve.",
    state: "richiesta",
    heading: "Abbiamo ricevuto la tua richiesta",
    intro: `Grazie della richiesta. L’orario che hai scelto è fuori dai nostri orari liberi: te lo confermiamo a breve, oppure ti proponiamo un orario vicino. Con la conferma arriva il link della videochiamata.`,
    whenNote: "Orario richiesto, da confermare",
    noPlace: true,
    m,
  })
}

/** Il prospect ha annullato la demo dalla sua pagina. */
export function cancelledMail(m: BookingMail): Rendered {
  return render({
    subject: `Demo annullata: ${m.when}`,
    preheader: "Quando vuoi, scegli un altro orario.",
    state: "annullata",
    heading: "La tua demo è stata annullata",
    intro: `Come chiesto, abbiamo annullato la demo. Nessun problema: quando vuoi, scegli un altro orario.`,
    bookAgain: m.bookAgain,
    struck: true,
    m,
  })
}
