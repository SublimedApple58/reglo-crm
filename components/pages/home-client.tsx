"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { wallFromInstant, wallLabel } from "@/lib/rome-time"
import type { PendingDemo } from "@/lib/actions/demo-outcome"
import { DemoOutcomeDialog } from "@/components/demo-outcome-dialog"
import {
  AGENDA_COLORS,
  agendaRows,
  greeting,
  homeSubtitle,
  queueText,
  sinceText,
  trialDeadline,
  trialWhy,
} from "@/lib/home"
import { type HomeData, setHomeDone } from "@/lib/actions/home"
import { FOCUS, Icon, PATHS, SOLID_BUTTON } from "@/components/sales-ui"

// Home (specifiche CRM Sales, sezione 9; Home.dc.html 1:1). Prima voce del menu.
// I cerchi «fatto» valgono per il giorno e stanno nel database (home_done): si vedono da ogni dispositivo.

const CARD = "rounded-[22px] bg-white shadow-[inset_0_0_0_1px_#ececec]"
const FOCUS_ICON = [
  "M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
  "M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0",
  "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0",
]

type Row = { id: string; autoscuolaId: string; name: string; why: string; when: string }

export function HomeClient({ userName, nowWall: initialNow, data }: { userName: string; nowWall: string; data: HomeData }) {
  const [now, setNow] = useState(initialNow)
  const [done, setDone] = useState<Record<string, boolean>>(() => Object.fromEntries(data.done.map((id) => [id, true])))
  const [saveError, setSaveError] = useState(false)
  const [asking, setAsking] = useState<PendingDemo | null>(null)

  // L'ora corre: linea rossa, «In corso» e «Tra … min» si aggiornano
  useEffect(() => {
    const id = setInterval(() => setNow(wallFromInstant(new Date())), 30_000)
    return () => clearInterval(id)
  }, [])

  function toggle(id: string) {
    const value = !done[id]
    setDone((d) => ({ ...d, [id]: value }))
    setSaveError(false)
    setHomeDone(id, value).catch(() => {
      setDone((d) => ({ ...d, [id]: !value }))
      setSaveError(true)
    })
  }

  const groups: { title: string; color: string; items: Row[] }[] = useMemo(
    () =>
      [
        { title: "Conferma le demo di domani", color: "#22A55B", items: data.confirm },
        {
          title: "Post demo",
          color: "#3B82F6",
          items: data.postDemo.map((p) => ({ ...p, when: sinceText(p.sinceWall, now) })),
        },
        {
          title: "Prove in scadenza",
          color: "#d9822b",
          items: data.trials.map((t) => ({ ...t, why: trialWhy(t.left), when: trialDeadline(t.left, now) })),
        },
      ].filter((g) => g.items.length),
    [data, now]
  )

  const pending = data.pending
  const all = groups.reduce((n, g) => n + g.items.length, 0) + pending.length
  const nDone = groups.reduce((n, g) => n + g.items.filter((t) => done[t.id]).length, 0)
  const demos = data.agenda.filter((a) => a.kind === "demo").length
  const rows = agendaRows(data.agenda, now)

  return (
    <div className="mx-auto box-border flex max-w-[1180px] flex-col gap-6 px-4 pt-8 pb-12 sm:px-7">
      <div>
        <h1 className="m-0 text-[28px] font-bold tracking-[-0.3px] text-[#111111]">{greeting(now, userName)}</h1>
        <p className="mt-1 mb-0 text-[15px] text-[#6a6a6a]">{homeSubtitle(now, demos, all - nDone)}</p>
      </div>

      <div className={`flex flex-wrap items-center gap-6 px-7 py-6 ${CARD}`}>
        <div className="flex min-w-[260px] flex-1 flex-col gap-1.5">
          <span className="text-[18px] font-bold text-[#111111]">Prendi appuntamenti</span>
          <span className="text-[15px] leading-[1.5] text-[#6a6a6a]">{queueText(data.queue)}</span>
        </div>
        <Link
          href="/focus"
          className={`flex h-[52px] items-center gap-2 rounded-full bg-[#3b3fb0] px-6 text-[15px] font-semibold text-white no-underline transition-[background-color,transform] duration-150 hover:bg-[#32359a] active:scale-[0.97] ${FOCUS}`}
        >
          <Icon paths={FOCUS_ICON} size={20} />
          Entra in Focus
        </Link>
      </div>

      <div className="grid items-start gap-6 [grid-template-columns:repeat(auto-fit,minmax(min(400px,100%),1fr))]">
        <section className={`p-6 ${CARD}`}>
          <div className="mb-3.5 flex items-baseline justify-between gap-3">
            <h2 className="m-0 text-[18px] font-bold text-[#111111]">Agenda di oggi</h2>
            <Link
              href="/calendario"
              className={`relative rounded-[6px] text-[13px] font-semibold text-[#111111] underline underline-offset-[3px] after:absolute after:-inset-3 ${FOCUS}`}
            >
              Calendario
            </Link>
          </div>
          {!data.googleConnected && (
            <p className="m-0 mb-2 text-[14px] text-[#6a6a6a]">
              Collega Google Calendar dal Calendario per vedere qui i tuoi impegni.
            </p>
          )}
          {data.googleConnected && !data.agenda.length && (
            <Empty icon={PATHS.calendar} text="Oggi non hai impegni in calendario." />
          )}
          <div className="flex flex-col gap-0.5">
            {rows.map((r) =>
              r.type === "now" ? (
                <div key="now" aria-label={`Adesso, ${r.time}`} className="relative mx-0 my-0.5 h-2.5">
                  <span aria-hidden="true" className="absolute inset-x-0 top-1 h-0.5 bg-[#e0301e]" />
                  <span aria-hidden="true" className="absolute top-0 left-0 size-2.5 rounded-full bg-[#e0301e]" />
                </div>
              ) : (
                <div
                  key={r.event.id}
                  className={`flex items-center gap-2.5 rounded-[14px] px-2 py-2.5 transition-opacity ${
                    r.state === "past" ? "opacity-45" : r.state === "live" ? "bg-[#eef8f1]" : ""
                  }`}
                >
                  <span className="w-[52px] shrink-0 text-[14px] font-semibold text-[#6a6a6a] tabular-nums">
                    {r.event.start.slice(11, 16)}
                  </span>
                  <span
                    aria-hidden="true"
                    className="my-0.5 mr-1.5 w-[3px] shrink-0 self-stretch rounded-full"
                    style={{ background: AGENDA_COLORS[r.event.kind] }}
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-medium text-[#222222]">{r.event.title}</span>
                    <span className="text-[13px] text-[#6a6a6a]">{r.sub}</span>
                  </span>
                  {r.tag && (
                    <span
                      className={`shrink-0 text-[12px] font-semibold ${r.state === "live" ? "text-[#1f7a45]" : "text-[#3b3fb0]"}`}
                    >
                      {r.tag}
                    </span>
                  )}
                </div>
              )
            )}
          </div>
        </section>

        <section className={`flex flex-col gap-5 p-6 ${CARD}`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="m-0 text-[18px] font-bold text-[#111111]">Da fare oggi</h2>
            {all > 0 && (
              <span className="text-[13px] font-semibold text-[#6a6a6a] tabular-nums">
                {nDone} di {all}
              </span>
            )}
          </div>
          {!all && <Empty icon={COFFEE} text="Niente da fare oggi oltre a prendere appuntamenti." />}
          {saveError && (
            <p role="alert" className="m-0 text-[14px] font-medium text-[#c13515]">
              Non sono riuscito a salvare. Controlla la connessione e riprova.
            </p>
          )}
          {pending.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <span className="mb-1 flex items-center gap-2 text-[12px] font-semibold tracking-[0.4px] text-[#6a6a6a] uppercase">
                <span aria-hidden="true" className="size-2 rounded-full bg-[#e0301e]" />
                Com’è andata?
              </span>
              {pending.map((d) => (
                <div key={d.id} className="flex items-center gap-3 rounded-[14px] px-2 py-2.5">
                  <Link href={`/autoscuola/${d.autoscuolaId}`} className={`flex min-w-0 flex-1 flex-col gap-0.5 rounded-[6px] no-underline ${FOCUS}`}>
                    <span className="truncate text-[15px] font-medium text-[#222222]">{d.name}</span>
                    <span className="truncate text-[13px] text-[#6a6a6a]">{wallLabel(d.wall)}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setAsking(d)}
                    aria-label={`Segna l’esito: ${d.name}`}
                    className={`h-10 shrink-0 px-4 text-[14px] ${SOLID_BUTTON}`}
                  >
                    Segna esito
                  </button>
                </div>
              ))}
            </div>
          )}
          {groups.map((g) => (
            <div key={g.title} className="flex flex-col gap-0.5">
              <span className="mb-1 flex items-center gap-2 text-[12px] font-semibold tracking-[0.4px] text-[#6a6a6a] uppercase">
                <span aria-hidden="true" className="size-2 rounded-full" style={{ background: g.color }} />
                {g.title}
              </span>
              {g.items.map((t) => (
                <TodoRow key={t.id} item={t} done={!!done[t.id]} onToggle={() => toggle(t.id)} />
              ))}
            </div>
          ))}
        </section>
      </div>
      {asking && <DemoOutcomeDialog demo={asking} onClose={() => setAsking(null)} />}
    </div>
  )
}

/** Riga con il cerchio «fatto» (stesso stile di Attività): grigio #94a3b8 con pallino #1e293b, testo barrato. */
export function TodoRow({ item, done, onToggle }: { item: Row; done: boolean; onToggle: () => void }) {
  const faded = done ? "line-through opacity-50" : ""
  return (
    <div className="flex items-center gap-3 rounded-[14px] px-2 py-2.5 transition-colors duration-[120ms] hover:bg-[#f7f7f7]">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={done}
        aria-label={`${done ? "Segna come da fare" : "Segna come fatto"}: ${item.name}`}
        className={`flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white transition-[box-shadow,transform] duration-150 active:scale-90 ${
          done ? "shadow-[inset_0_0_0_2px_#94a3b8]" : "shadow-[inset_0_0_0_2px_#d4d4d4]"
        } ${FOCUS}`}
      >
        {done && <span aria-hidden="true" className="size-3 rounded-full bg-[#1e293b] duration-150 animate-in zoom-in-50" />}
      </button>
      <Link
        href={`/autoscuola/${item.autoscuolaId}`}
        className={`flex min-w-0 flex-1 flex-col gap-0.5 rounded-[6px] no-underline ${faded} ${FOCUS}`}
      >
        <span className="truncate text-[15px] font-medium text-[#222222]">{item.name}</span>
        <span className="truncate text-[13px] text-[#6a6a6a]">{item.why}</span>
      </Link>
      {item.when && (
        <span className={`shrink-0 text-[13px] font-semibold text-[#6a6a6a] tabular-nums ${faded}`}>{item.when}</span>
      )}
    </div>
  )
}

/** Tazza di caffè (Tabler «coffee»), scelta da Gabriele per «Da fare oggi» vuoto */
const COFFEE = [
  "M3 14c.83 .642 2.077 1.017 3.5 1c1.423 .017 2.67 -.358 3.5 -1c.83 -.642 2.077 -1.017 3.5 -1c1.423 -.017 2.67 .358 3.5 1",
  "M8 3a2.4 2.4 0 0 0 -1 2a2.4 2.4 0 0 0 1 2",
  "M12 3a2.4 2.4 0 0 0 -1 2a2.4 2.4 0 0 0 1 2",
  "M3 10h14v5a6 6 0 0 1 -6 6h-2a6 6 0 0 1 -6 -6v-5z",
  "M16.746 16.726a3 3 0 1 0 .252 -5.555",
]

/** Riquadro vuoto: icona grigia e una riga, così si vede subito che non c'è nulla (Gabriele) */
function Empty({ icon, text }: { icon: string[]; text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-[18px] bg-[#f7f7f7] px-6 py-9 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#8a8a8a]">
        <Icon paths={icon} size={22} />
      </span>
      <p className="m-0 max-w-[280px] text-[14px] leading-[1.45] text-[#6a6a6a]">{text}</p>
    </div>
  )
}
