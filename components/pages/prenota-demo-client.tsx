"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { cancelBooking } from "@/lib/actions/booking"
import { instantFromWall } from "@/lib/rome-time"
import { FOCUS, Icon, PATHS, Pending } from "@/components/sales-ui"
import { addClock, longDate, MeetMark, Shell, TITLE } from "@/components/pages/prenota-client"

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
      icon: <span className="text-[17px] leading-none font-bold">G</span>,
    },
    { label: "Microsoft 365", href: ms("outlook.office.com"), icon: <Icon paths={["M4 4h7v7h-7z", "M13 4h7v7h-7z", "M4 13h7v7h-7z", "M13 13h7v7h-7z"]} size={17} /> },
    { label: "Outlook", href: ms("outlook.live.com"), icon: <Icon paths={PATHS.mail} size={18} /> },
    { label: "Apple Calendar e altri (.ics)", href: `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`, icon: <Icon paths={PATHS.calendar} size={18} />, download: "demo-reglo.ics" },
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
                <a href={view.meetLink} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1.5 ${LINK} no-underline hover:underline`}>
                  <MeetMark />
                  Google Meet
                  <Icon paths={EXTERNAL} size={15} className="text-[#6a6a6a]" />
                </a>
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

export function PrenotaDemoClient({ view }: { view: DemoView }) {
  const router = useRouter()
  const [cancelling, setCancelling] = useState(false)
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
    </Shell>
  )
}
