"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { cancelBooking } from "@/lib/actions/booking"
import { instantFromWall } from "@/lib/rome-time"
import { FOCUS, Icon, PATHS, Pending } from "@/components/sales-ui"
import { addClock, longDate, MeetMark, Shell, TITLE } from "@/components/pages/prenota-client"
import { DemoVideos } from "@/components/demo-videos"

// Pagina della demo prenotata online (/prenota/demo/<token>), copia delle pagine di Cal.com scelte da
// Gabriele (10/12/2026): «Questo incontro è in programma» con «Aggiungi al calendario» e, in fondo,
// «Hai bisogno di fare una modifica? Riprogramma o Annulla»; Annulla apre il motivo nella stessa
// scheda; dopo l'annullamento «Questo evento è stato cancellato». Misure prese dagli screenshot
// (scala 1:1,3). La stessa scheda (`DemoCard`) mostra la richiesta fuori orario appena inviata.

export type DemoView = {
  token: string | null
  state: "scheduled" | "cancelled" | "past" | "request"
  start: string
  minutes: number
  name: string
  email: string
  guests: string[]
  autoscuola: string
  meetLink: string | null
  sales: { name: string; email: string; slug: string | null }
  cancelReason: string | null
  cancelledBy: string
}

const ENTER = "animate-in fade-in duration-200 ease-out"
const EXTERNAL = ["M12 6h-6a2 2 0 0 0 -2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-6", "M11 13l9 -9", "M15 4h5v5"]
const LINK = `rounded-[4px] text-[#111111] underline decoration-[#bdbdbd] underline-offset-[3px] transition-colors duration-150 hover:decoration-[#111111] ${FOCUS}`

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")

/** Link «Aggiungi al calendario»: Google, Microsoft 365, Outlook, file .ics (Apple e gli altri). */
function calendarLinks(v: DemoView) {
  const start = instantFromWall(v.start)
  const end = new Date(start.getTime() + v.minutes * 60_000)
  const title = `${TITLE} · Reglo`
  const details = v.meetLink ? `Videochiamata: ${v.meetLink}` : "Videochiamata su Google Meet: il link è nell'invito."
  const location = v.meetLink ?? "Google Meet"
  const ms = (host: string) =>
    `https://${host}/calendar/0/deeplink/compose?${new URLSearchParams({ path: "/calendar/action/compose", rru: "addevent", subject: title, startdt: start.toISOString(), enddt: end.toISOString(), body: details, location })}`
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Reglo//Prenotazioni//IT",
    "BEGIN:VEVENT",
    `UID:${v.token ?? stamp(start)}@sales.reglo.it`,
    `DTSTAMP:${stamp(start)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${details}`,
    `LOCATION:${location}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n")
  return [
    {
      label: "Google Calendar",
      href: `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${stamp(start)}/${stamp(end)}`, details, location })}`,
      icon: <GoogleLogo />,
    },
    { label: "Microsoft 365", href: ms("outlook.office.com"), icon: <MicrosoftLogo /> },
    { label: "Outlook.com", href: ms("outlook.live.com"), icon: <OutlookLogo /> },
    { label: "Apple Calendar (.ics)", href: `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`, icon: <AppleLogo />, download: "demo-reglo.ics" },
  ]
}

/** «Questo incontro è in programma» e le sue varianti: la scheda a due toni di Cal.com. */
export function DemoCard({ view, children, footer }: { view: DemoView; children?: React.ReactNode; footer?: React.ReactNode }) {
  const end = addClock(view.start.slice(11, 16), view.minutes)
  const struck = view.state === "cancelled"
  const head =
    view.state === "cancelled"
      ? { icon: PATHS.x, color: "#c13515", title: "Questo evento è stato cancellato", text: null }
      : view.state === "past"
        ? { icon: PATHS.check, color: "#6a6a6a", title: "Questa demo si è già tenuta", text: "Grazie per il tempo che ci avete dedicato." }
        : view.state === "request"
          ? { icon: PATHS.clock, color: "#111111", title: "Richiesta inviata", text: "Questo orario è fuori dai nostri orari liberi: vi contattiamo a breve per confermarlo o proporvene uno vicino." }
          : { icon: PATHS.check, color: "#15803d", title: "Questo incontro è in programma", text: "Abbiamo inviato un’email con un invito al calendario con i dettagli a tutti." }

  return (
    <section className={`mx-auto w-full max-w-[600px] overflow-hidden rounded-[12px] bg-[#f9f9f9] shadow-[inset_0_0_0_1px_#e5e5e5] ${ENTER}`} aria-live="polite">
      <div className="flex flex-col items-center px-6 pt-[30px] pb-[30px] text-center">
        <span className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-white shadow-[0_0_0_1px_#e5e5e5,0_1px_2px_rgba(0,0,0,0.05)]" style={{ color: head.color }}>
          <Icon paths={head.icon} size={20} stroke={2.4} />
        </span>
        <h1 className="mt-[18px] text-[24px] leading-[30px] font-semibold tracking-[-0.03em] text-[#111111]">{head.title}</h1>
        {head.text && <p className="mt-2 max-w-[400px] text-[14px] leading-5 text-[#6a6a6a]">{head.text}</p>}
      </div>

      <div className="rounded-[12px] bg-white shadow-[inset_0_0_0_1px_#e5e5e5]">
        <dl className="m-0 grid grid-cols-1 gap-x-4 gap-y-1 px-6 py-[30px] text-[15px] leading-[22px] sm:grid-cols-[170px_1fr] sm:gap-y-[22px] sm:px-[30px]">
          {view.state === "cancelled" && view.cancelReason && (
            <Row label="Motivo">{view.cancelReason}</Row>
          )}
          {view.state === "cancelled" && <Row label="Cancellato da">{view.cancelledBy}</Row>}
          <Row label="Cosa">
            {TITLE} tra Reglo e {view.autoscuola || view.name}
          </Row>
          <Row label="Quando">
            <span className={struck ? "text-[#6a6a6a] line-through" : ""}>
              <span className="block first-letter:uppercase">{longDate(view.start.slice(0, 10))}</span>
              <span className="tabular-nums">
                {view.start.slice(11, 16)} - {end} <span className="text-[#6a6a6a]">(ora italiana)</span>
              </span>
            </span>
          </Row>
          <Row label="Chi">
            <span className="block font-medium text-[#111111]">{view.sales.name || "Reglo"}</span>
            {view.sales.email && <span className="block text-[#6a6a6a]">{view.sales.email}</span>}
            <span className="mt-3 block font-medium text-[#111111]">{view.name}</span>
            <span className="block text-[#6a6a6a]">{view.email}</span>
            {view.guests.map((g) => (
              <span key={g} className="mt-3 block text-[#6a6a6a]">
                {g}
              </span>
            ))}
          </Row>
          {!struck && (
            <Row label="Dove">
              {view.meetLink && view.state === "scheduled" ? (
                <MeetLink link={view.meetLink} />
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <MeetMark />
                  Google Meet
                </span>
              )}
            </Row>
          )}
        </dl>
        {children}
      </div>

      {footer && <p className="m-0 px-6 py-[18px] text-center text-[14px] leading-5 text-[#6a6a6a]">{footer}</p>}
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="mt-3 font-medium text-[#111111] first:mt-0 sm:mt-0">{label}</dt>
      <dd className="m-0 min-w-0 break-words text-[#222222]">{children}</dd>
    </>
  )
}

export function PrenotaDemoClient({ view, startCancelling = false }: { view: DemoView; startCancelling?: boolean }) {
  const router = useRouter()
  const [cancelling, setCancelling] = useState(startCancelling && view.state === "scheduled")
  const [reason, setReason] = useState("")
  const [error, setError] = useState("")
  const [isPending, startTransition] = useTransition()
  const again = view.sales.slug ? `/prenota/${view.sales.slug}` : "/prenota"

  function cancel() {
    if (!view.token || isPending) return
    setError("")
    startTransition(async () => {
      const result = await cancelBooking(view.token!, reason)
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.refresh()
    })
  }

  const footer =
    view.state === "scheduled" ? (
      cancelling ? null : (
        <>
          Hai bisogno di fare una modifica?{" "}
          <Link href={`/prenota/demo/${view.token}/riprogramma`} className={LINK}>
            Riprogramma
          </Link>{" "}
          o{" "}
          <button type="button" onClick={() => setCancelling(true)} className={`cursor-pointer ${LINK}`}>
            Annulla
          </button>
        </>
      )
    ) : (
      <>
        Volete fissare un altro incontro?{" "}
        <Link href={again} className={LINK}>
          Prenota una demo
        </Link>
      </>
    )

  return (
    <Shell white>
      <DemoCard key={view.state} view={view} footer={footer}>
        {view.state === "scheduled" &&
          (cancelling ? (
            <div className={`mx-6 border-t border-[#efefef] pt-7 pb-[30px] sm:mx-[30px] ${ENTER}`}>
              <label className="block">
                <span className="block text-[15px] leading-5 font-medium text-[#111111]">Motivo della cancellazione</span>
                <textarea
                  autoFocus
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                  placeholder="Perché state annullando?"
                  className="mt-2.5 block h-[72px] w-full resize-y rounded-[8px] bg-white px-3 py-2 text-[15px] leading-[22px] text-[#111111] shadow-[inset_0_0_0_1px_#dcdcdc] transition-shadow duration-150 outline-none placeholder:text-[#8a8a8a] focus:shadow-[inset_0_0_0_1.5px_#111111]"
                />
              </label>
              <p className="mt-2 text-[13px] leading-[18px] text-[#6a6a6a]">Il motivo lo legge solo chi vi segue in Reglo.</p>
              {error && (
                <p role="alert" className={`mt-3 text-[14px] font-medium text-[#c13515] ${ENTER}`}>
                  {error}
                </p>
              )}
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    setCancelling(false)
                    setError("")
                  }}
                  className={`h-9 cursor-pointer rounded-[8px] px-3 text-[15px] font-medium text-[#111111] transition-colors duration-150 hover:bg-[#f3f3f3] ${FOCUS}`}
                >
                  Non importa
                </button>
                <button
                  type="button"
                  onClick={cancel}
                  disabled={isPending}
                  aria-busy={isPending}
                  className={`h-9 cursor-pointer rounded-[8px] bg-[#c13515] px-3.5 text-[15px] font-medium text-white transition-colors duration-150 enabled:hover:bg-[#a52c10] disabled:cursor-default ${FOCUS}`}
                >
                  <Pending show={isPending}>Annulla questo evento</Pending>
                </button>
              </div>
            </div>
          ) : (
            <div className="mx-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-3 border-t border-[#efefef] py-[26px] sm:mx-[30px]">
              <span className="text-[15px] font-medium text-[#111111]">Aggiungi al calendario</span>
              <span className="flex gap-2">
                {calendarLinks(view).map((l) => (
                  <a
                    key={l.label}
                    href={l.href}
                    target={l.download ? undefined : "_blank"}
                    rel="noreferrer"
                    download={l.download}
                    aria-label={l.label}
                    title={l.label}
                    className={`flex h-9 w-9 items-center justify-center rounded-[8px] text-[#111111] shadow-[inset_0_0_0_1px_#e0e0e0] transition-shadow duration-150 hover:shadow-[inset_0_0_0_1px_#111111] ${FOCUS}`}
                  >
                    {l.icon}
                  </a>
                ))}
              </span>
            </div>
          ))}
      </DemoCard>
      {/* Intro e testimonianze appena prenotato (Gabriele, 12/12/2026) */}
      {view.state === "scheduled" && <DemoVideos />}
    </Shell>
  )
}

/** Google Meet con il link sotto, da copiare e tenere (come la riga «Dove» di Cal.com, più il comando Copia). */
function MeetLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <span className="block">
      <a href={link} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1.5 ${LINK}`}>
        <MeetMark />
        Google Meet
        <Icon paths={EXTERNAL} size={15} className="text-[#6a6a6a]" />
      </a>
      <span className="mt-1 flex items-center gap-2">
        <span className="min-w-0 truncate text-[14px] text-[#6a6a6a]">{link.replace(/^https?:\/\//, "")}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(link).then(() => {
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1800)
            })
          }}
          aria-live="polite"
          className={`flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] px-2 text-[13px] font-medium text-[#111111] shadow-[inset_0_0_0_1px_#e0e0e0] transition-shadow duration-150 hover:shadow-[inset_0_0_0_1px_#111111] ${FOCUS}`}
        >
          <Icon paths={copied ? PATHS.check : COPY} size={14} stroke={copied ? 2.4 : 2} />
          {copied ? "Copiato" : "Copia link"}
        </button>
      </span>
    </span>
  )
}

const COPY = ["M8 10a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z", "M16 8v-2a2 2 0 0 0 -2 -2h-8a2 2 0 0 0 -2 2v8a2 2 0 0 0 2 2h2"]

// Loghi dei calendari, a colori come nei pulsanti di Cal.com
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

function MicrosoftLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 21 21" aria-hidden="true">
      <path fill="#f25022" d="M0 0h10v10H0z" />
      <path fill="#7fba00" d="M11 0h10v10H11z" />
      <path fill="#00a4ef" d="M0 11h10v10H0z" />
      <path fill="#ffb900" d="M11 11h10v10H11z" />
    </svg>
  )
}

function OutlookLogo() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#28a8ea" d="M9 4h11.5A1.5 1.5 0 0 1 22 5.5v13a1.5 1.5 0 0 1 -1.5 1.5H9z" />
      <path fill="#0078d4" d="M9 4h6.5v8H9z" />
      <path fill="#50d9ff" d="M15.5 4h5A1.5 1.5 0 0 1 22 5.5V12h-6.5z" />
      <path fill="#0364b8" d="M9 12h6.5v8H9z" />
      <path fill="#14447d" d="M15.5 12H22v6.5a1.5 1.5 0 0 1 -1.5 1.5h-5z" />
      <rect x="2" y="7" width="11" height="11" rx="1.5" fill="#0f6cbd" />
      <path fill="#fff" d="M7.5 9.6c-1.6 0-2.7 1.3-2.7 2.9s1.1 2.9 2.7 2.9 2.7-1.3 2.7-2.9-1.1-2.9-2.7-2.9zm0 4.6c-.9 0-1.4-.8-1.4-1.7s.5-1.7 1.4-1.7 1.4.8 1.4 1.7-.5 1.7-1.4 1.7z" />
    </svg>
  )
}

function AppleLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#111111"
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      />
    </svg>
  )
}
