"use client"

import Link from "next/link"
import { useEffect, useId, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { closeRequestMoved, confirmRequest, getBell, markBellRead, type BellItem } from "@/lib/actions/notifications"
import { weekTitle } from "@/lib/report"
import { type RequestData, requestWhen, statusText } from "@/lib/notifications"
import { MeetingDialog } from "@/components/meeting-dialog"
import { FOCUS, Icon } from "@/components/sales-ui"

// Campanella accanto a Focus (Gabriele, 10/12/2026): le richieste di demo fuori orario dalla pagina
// /prenota. «Conferma orario» fissa la demo all'ora chiesta, «Proponi un altro orario» apre
// «Fissa l'appuntamento» con il prospect già tra gli ospiti. Giallo = richiesta da gestire.

export const REQUEST_YELLOW = "#f5c518"
const BELL = ["M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6", "M9 17v1a3 3 0 0 0 6 0v-1"]

function ago(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  if (min < 1) return "adesso"
  if (min < 60) return `${min} min fa`
  const h = Math.round(min / 60)
  if (h < 24) return `${h} h fa`
  const d = Math.round(h / 24)
  return d === 1 ? "ieri" : `${d} giorni fa`
}

export function NotificationBell({
  items: initialItems,
  currentUserId,
  colleagues,
  currentUserName,
  googleConnected,
}: {
  items: BellItem[]
  currentUserId: string
  colleagues: { id: string; name: string }[]
  currentUserName: string
  googleConnected: boolean
}) {
  const router = useRouter()
  const panelId = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState<{ id: number; text: string } | null>(null)
  const [moving, setMoving] = useState<(BellItem & { request: RequestData }) | null>(null)
  const [, startTransition] = useTransition()
  // Le notifiche arrivano anche senza ricaricare la pagina: si ricontrolla ogni 30 secondi e quando si torna sulla scheda
  const [items, setItems] = useState(initialItems)
  const [fromServer, setFromServer] = useState(initialItems)
  if (fromServer !== initialItems) {
    setFromServer(initialItems)
    setItems(initialItems)
  }
  useEffect(() => {
    let alive = true
    const load = () => {
      if (document.visibilityState !== "visible") return
      getBell()
        .then((fresh) => alive && setItems(fresh))
        .catch(() => {})
    }
    const timer = window.setInterval(load, 30_000)
    document.addEventListener("visibilitychange", load)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", load)
    }
  }, [])
  const unread = items.filter((i) => !i.read).length

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  function toggle() {
    const next = !open
    setOpen(next)
    if (next && unread > 0) {
      setItems((list) => list.map((i) => (i.salesId === currentUserId ? { ...i, read: true } : i)))
      startTransition(() => markBellRead().catch(() => {}))
    }
  }

  function confirm(item: BellItem) {
    setBusy(item.id)
    setError(null)
    startTransition(async () => {
      try {
        await confirmRequest(item.id)
        router.refresh()
      } catch (e) {
        setError({ id: item.id, text: e instanceof Error ? e.message : "La demo non è stata creata. Riprova." })
      }
      setBusy(null)
    })
  }

  return (
    <div ref={ref} className="sm:relative">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={unread ? `Notifiche, ${unread} nuove` : "Notifiche"}
        title="Notifiche"
        className={`relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#222222] transition-colors duration-150 hover:bg-[#f0f0f0] ${open ? "bg-[#f0f0f0]" : ""} ${FOCUS}`}
      >
        <Icon paths={BELL} size={20} />
        {unread > 0 && (
          <span className="absolute top-0.5 right-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#e0301e] px-1 text-[11px] font-semibold text-white tabular-nums shadow-[0_0_0_2px_#ffffff]">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Notifiche"
          className="bell-in absolute top-[56px] right-4 left-4 z-40 flex max-h-[min(640px,calc(100dvh-120px))] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_0_0_1px_#e5e5e5,0_24px_60px_-20px_rgba(0,0,0,0.25)] sm:right-0 sm:left-auto sm:w-[420px]"
        >
          <div className="flex items-baseline justify-between px-5 pt-5 pb-3">
            <h2 className="text-[17px] font-semibold text-[#111111]">Notifiche</h2>
          </div>
          {items.length === 0 ? (
            <p className="px-5 pt-6 pb-10 text-center text-[15px] text-[#6a6a6a]">
              Niente di nuovo. Qui arrivano le richieste fuori orario e le demo che i clienti spostano o annullano.
            </p>
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
              {items.map((item) => {
                const r = item.request
                if (!r) {
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/admin/report?settimana=${item.week}`}
                        prefetch={false}
                        onClick={() => setOpen(false)}
                        className={`flex items-start gap-3 rounded-[18px] px-3 py-3.5 transition-colors duration-150 hover:bg-[#f7f7f7] ${FOCUS}`}
                      >
                        <span aria-hidden className="mt-[7px] h-2 w-2 shrink-0 rounded-full" style={{ background: item.read ? "#d4d4d4" : "#111111" }} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="text-[15px] font-semibold text-[#111111]">Report della settimana</span>
                            <span className="shrink-0 text-[12px] text-[#8a8a8a]">{ago(item.createdAt)}</span>
                          </span>
                          <span className="mt-0.5 block text-[14px] text-[#222222]">{weekTitle(item.week ?? "")}</span>
                        </span>
                      </Link>
                    </li>
                  )
                }
                const openNow = item.status === "aperta"
                return (
                  <li key={item.id} className="relative rounded-[18px] px-3 py-3.5 transition-colors duration-150 hover:bg-[#f7f7f7]">
                    <div className="flex items-start gap-3">
                      <span
                        aria-hidden
                        className="mt-[7px] h-2 w-2 shrink-0 rounded-full"
                        style={{ background: item.kind === "richiesta" ? (openNow ? REQUEST_YELLOW : "#d4d4d4") : item.read ? "#d4d4d4" : "#111111" }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          {item.autoscuolaId ? (
                            <Link
                              href={`/autoscuola/${item.autoscuolaId}`}
                              prefetch={false}
                              onClick={() => setOpen(false)}
                              className="truncate text-[15px] font-semibold text-[#111111] hover:underline"
                            >
                              {item.autoscuolaName}
                            </Link>
                          ) : (
                            <span className="truncate text-[15px] font-semibold text-[#111111]">{item.autoscuolaName}</span>
                          )}
                          <span className="shrink-0 text-[12px] text-[#8a8a8a]">{ago(item.createdAt)}</span>
                        </div>
                        <p className="mt-0.5 text-[14px] text-[#222222] tabular-nums">
                          {item.kind === "annullata" ? (
                            <>Ha annullato la demo di {requestWhen(r.start)}</>
                          ) : item.kind === "spostata" ? (
                            <>
                              Ha spostato la demo a {requestWhen(r.start)} · {r.minutes} min
                              {r.from && <span className="block text-[13px] text-[#8a8a8a] line-through">{requestWhen(r.from)}</span>}
                            </>
                          ) : (
                            <>Chiede la demo {requestWhen(r.start)} · {r.minutes} min</>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-[13px] text-[#6a6a6a]">
                          {r.name} · {r.phone}
                          {item.salesId !== currentUserId && item.salesName ? ` · per ${item.salesName}` : ""}
                        </p>
                        {(r.reason || r.notes) && <p className="mt-1 line-clamp-2 text-[13px] text-[#6a6a6a] italic">«{r.reason || r.notes}»</p>}
                        {item.kind !== "richiesta" ? null : openNow ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => confirm(item)}
                              className={`h-10 cursor-pointer rounded-full bg-[#111111] px-4 text-[14px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#2b2b2b] active:scale-[0.97] disabled:cursor-default disabled:opacity-60 ${FOCUS}`}
                            >
                              {busy === item.id ? "Conferma in corso…" : "Conferma orario"}
                            </button>
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => {
                                setMoving({ ...item, request: r })
                                setOpen(false)
                              }}
                              className={`h-10 cursor-pointer rounded-full bg-white px-4 text-[14px] font-semibold text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-[box-shadow,transform] duration-150 hover:shadow-[inset_0_0_0_1px_#bdbdbd] active:scale-[0.97] disabled:cursor-default disabled:opacity-60 ${FOCUS}`}
                            >
                              Proponi un altro orario
                            </button>
                          </div>
                        ) : (
                          <p className="mt-1.5 text-[13px] font-medium text-[#6a6a6a]">{statusText(item.status)}</p>
                        )}
                        {error?.id === item.id && (
                          <p role="alert" className="mt-2 text-[13px] font-medium text-[#c13515]">
                            {error.text}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      {moving && moving.autoscuolaId && (
        <MeetingDialog
          autoscuola={{ id: moving.autoscuolaId, name: moving.autoscuolaName, email: moving.request.email }}
          heading="Proponi un altro orario"
          initialPreset="demo"
          initialStart={moving.request.start}
          initialGuests={[moving.request.email, ...moving.request.guests]}
          initialForUser={moving.salesId !== currentUserId ? moving.salesId : null}
          colleagues={colleagues}
          currentUserName={currentUserName}
          googleConnected={googleConnected}
          callbackUrl="/pipeline"
          onCreated={(kind) => {
            if (kind !== "demo") return
            const id = moving.id
            startTransition(async () => {
              try {
                await closeRequestMoved(id)
              } catch {}
              router.refresh()
            })
          }}
          onClose={() => setMoving(null)}
        />
      )}
    </div>
  )
}
