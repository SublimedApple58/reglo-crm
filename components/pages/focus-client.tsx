"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CallScript } from "@/components/call-script"
import { CallbackDialog } from "@/components/callback-picker"
import { MeetingDialog } from "@/components/meeting-dialog"
import { Icon, PATHS, SalesAvatar, SwitchTrack } from "@/components/sales-ui"
import { setCallback } from "@/lib/actions/autoscuole"
import { getScript } from "@/lib/actions/script"
import { type FocusData, type FocusTheme, getMoreFocusItems, recordOutcome, saveFocusSettings } from "@/lib/actions/focus"
import {
  type FocusItem,
  focusQueue,
  formatPoints,
  heatOf,
  isLate,
  OUTCOMES,
  type OutcomeId,
  praiseText,
  whenLabel,
} from "@/lib/focus"
import { playSound, type FocusSound } from "@/lib/focus-sound"
import { wallFromInstant } from "@/lib/rome-time"
import { EMPTY_SCRIPT, type ScriptState } from "@/lib/script"

// Modalità Focus (specifiche CRM Sales, sezione 10; Focus.dc.html 1:1): solo per prendere appuntamenti.
// Colori a tema con le variabili --c-* (app/globals.css): il tema scuro sta su <html> finché il Focus è aperto.

const C = (hex: string) => `var(--c-${hex})`
const SURFACE = "bg-[color:var(--c-ffffff)] shadow-[inset_0_0_0_1px_var(--c-dddddd)]"
const ROUND = `flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[color:var(--c-222222)] transition-colors duration-150 hover:bg-[color:var(--c-f7f7f7)] ${SURFACE}`
const RING = "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--c-111111)]"

const I = {
  settings: [
    "M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065z",
    "M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0",
  ],
  phone: ["M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2a16 16 0 0 1 -15 -15a2 2 0 0 1 2 -2"],
  clock: ["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M12 7v5l3 3"],
  bell: ["M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6", "M9 17v1a3 3 0 0 0 6 0v-1"],
  out: ["M17 7l-10 10", "M8 7l9 0l0 9"],
  calendar: ["M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12z", "M16 3v4", "M8 3v4", "M4 11h16"],
  sun: ["M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0", "M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7"],
  moon: ["M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1 -8.313 -12.454z"],
  system: ["M3 5a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-10z", "M7 20h10", "M9 16v4", "M15 16v4"],
  calc: [
    "M4 5a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z",
    "M8 7h8",
    "M8 14v.01",
    "M12 14v.01",
    "M16 14v.01",
    "M8 17v.01",
    "M12 17v.01",
    "M16 17v.01",
  ],
}

const POMO = { work: 1500, rest: 300 } as const
type PomoMode = keyof typeof POMO
const DAYS = ["Lun", "Mar", "Mer", "Gio", "Ven"]

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
const minutesBetween = (a: string, b: string) => Math.round((Date.parse(`${a}Z`) - Date.parse(`${b}Z`)) / 60000)

function subscribeScheme(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)")
  mq.addEventListener("change", cb)
  return () => mq.removeEventListener("change", cb)
}

export function FocusClient({
  data,
  nowWall: initialNow,
  googleConnected,
  colleagues,
  currentUserName,
}: {
  data: FocusData
  nowWall: string
  googleConnected: boolean
  colleagues: { id: string; name: string }[]
  currentUserName: string
}) {
  const router = useRouter()
  const { targets } = data
  const [items, setItems] = useState(data.items)
  const [done, setDone] = useState<string[]>([])
  const [pin, setPin] = useState("")
  const [now, setNow] = useState({ wall: initialNow, ms: 0 })
  const [calling, setCalling] = useState<number | null>(null)
  const [stats, setStats] = useState(data.today)
  const [board, setBoard] = useState(data.board)
  const [week, setWeek] = useState(data.week)
  const [streak, setStreak] = useState(data.streak)
  const [toast, setToast] = useState<{ text: string; pts: string; key: number } | null>(null)
  const [dialog, setDialog] = useState<"appt" | "callback" | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [theme, setTheme] = useState<FocusTheme>(data.theme)
  const [dnd, setDnd] = useState(data.dnd)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [alertOff, setAlertOff] = useState<string[]>([])
  const [celebrate, setCelebrate] = useState(0)
  const [climb, setClimb] = useState(0)
  const [script, setScript] = useState<{ id: string; state: ScriptState } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  // Pomodoro
  const [pomoOpen, setPomoOpen] = useState(false)
  const [pMode, setPMode] = useState<PomoMode>("work")
  const [pLeft, setPLeft] = useState<Record<PomoMode, number>>({ ...POMO })
  const [pEnd, setPEnd] = useState<number | null>(null)
  const announced = useRef("")
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const settingsRef = useRef<HTMLDivElement>(null)

  const sysDark = useSyncExternalStore(
    subscribeScheme,
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => true
  )
  const dark = theme === "dark" || (theme === "system" && sysDark)

  // Tema su <html>: vale anche per le finestre aperte dal Focus
  useEffect(() => {
    const root = document.documentElement
    root.classList.add(dark ? "fx-theme-dark" : "fx-theme-light")
    return () => root.classList.remove("fx-theme-dark", "fx-theme-light")
  }, [dark])

  const play = (kind: FocusSound, force = false) => {
    if (!dnd || force) playSound(kind)
  }

  function showToast(text: string, pts = "", ms = 2600) {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ text, pts, key: Date.now() })
    toastTimer.current = setTimeout(() => setToast(null), ms)
  }

  // Orologio: ogni secondo (pomodoro, chiamata in corso, coda che si apre ai richiami)
  useEffect(() => {
    const tick = () => setNow({ wall: wallFromInstant(new Date()), ms: Date.now() })
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  // Fine del pomodoro o della pausa
  useEffect(() => {
    if (pEnd === null || now.ms < pEnd) return
    const wasWork = pMode === "work"
    // eslint-disable-next-line react-hooks/set-state-in-effect -- il tempo è finito: si passa alla fase successiva
    setPEnd(null)
    setPMode(wasWork ? "rest" : "work")
    setPLeft({ ...POMO })
    showToast(wasWork ? "Pomodoro finito. Pausa di 5 minuti." : "Pausa finita. Si riparte.", "", 3200)
    play("bell")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now.ms])

  useEffect(() => {
    if (!settingsOpen) return
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !settingsRef.current?.contains(e.target as Node)) setSettingsOpen(false)
    }
    document.addEventListener("pointerdown", close)
    document.addEventListener("keydown", close)
    return () => {
      document.removeEventListener("pointerdown", close)
      document.removeEventListener("keydown", close)
    }
  }, [settingsOpen])

  const queue = useMemo(
    () => focusQueue(items.filter((c) => !done.includes(c.id)), now.wall, [], pin),
    [items, done, now.wall, pin]
  )
  const cur = queue[0] ?? null

  // Script dell'autoscuola in chiamata
  useEffect(() => {
    if (!cur || script?.id === cur.id) return
    let live = true
    getScript(cur.id)
      .then((state) => live && setScript({ id: cur.id, state }))
      .catch(() => live && setScript({ id: cur.id, state: EMPTY_SCRIPT }))
    return () => {
      live = false
    }
  }, [cur, script?.id])

  // Avviso 15 minuti prima di ogni appuntamento, con suono anche con Non disturbare
  const soon = data.events.find((e) => {
    const n = minutesBetween(e.start, now.wall)
    return n > 0 && n <= 15 && !alertOff.includes(e.id)
  })
  useEffect(() => {
    if (soon && announced.current !== soon.id) {
      announced.current = soon.id
      playSound("call")
    }
  }, [soon])

  // ── Esiti ──

  /** Secondi da «Chiama» all'esito: si salvano con l'esito, per il report settimanale. */
  const callDuration = () => (calling ? secondsSince(calling) : undefined)

  async function log(outcome: OutcomeId, patch?: Partial<FocusItem>, message?: string) {
    if (!cur) return
    const id = cur.id
    setBusy(true)
    setError("")
    try {
      if (outcome !== "appuntamento" && outcome !== "da_richiamare") await recordOutcome(id, outcome, undefined, callDuration())
    } catch {
      setBusy(false)
      setError("Esito non salvato. Controlla la connessione e riprova.")
      return
    }
    setBusy(false)
    const pts = OUTCOMES[outcome].points
    const isAppt = outcome === "appuntamento"
    const appts = stats.appts + (isAppt ? 1 : 0)
    const goalReached = isAppt && appts === targets.dayAppts
    // Classifica di oggi
    const before = [...board].sort((a, b) => b.points - a.points)
    const nextBoard = board.map((p) => (p.id === data.me.id ? { ...p, points: p.points + pts } : p))
    const after = [...nextBoard].sort((a, b) => b.points - a.points || (a.id === data.me.id ? -1 : 1))
    const myBefore = before.find((p) => p.id === data.me.id)?.points ?? 0
    const passed = before.filter((p) => p.id !== data.me.id && p.points >= myBefore && p.points < myBefore + pts && p.points > 0)
    const rank = after.findIndex((p) => p.id === data.me.id) + 1
    if (passed.length) setClimb((k) => k + 1)
    setBoard(nextBoard)
    setStats({ calls: stats.calls + 1, appts, points: stats.points + pts })
    setCalling(null)
    setPin("")
    if (patch?.callbackWall) {
      // Richiamo fissato per oggi: torna in coda a quell'ora
      setItems((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)))
    } else {
      setDone((d) => [...d, id])
    }
    showToast(
      message ?? praiseText(outcome, { passed: passed.at(-1)?.name.split(" ")[0], rank, goalReached }),
      pts > 0 ? `+${pts}` : pts < 0 ? `−${-pts}` : ""
    )
    play(isAppt ? "appt" : "call")
    if (goalReached) {
      const todayIndex = (new Date(`${now.wall.slice(0, 10)}T00:00:00Z`).getUTCDay() + 6) % 7
      setTimeout(() => {
        play("goal")
        setCelebrate(Date.now())
        if (todayIndex < 5) setWeek((w) => w.map((v, i) => (i === todayIndex ? true : v)))
        setStreak((s) => s + 1)
        showToast(`${streak + 1 === 1 ? "1 giorno" : `${streak + 1} giorni`} di fila!`, "", 3000)
      }, 1050)
      setTimeout(() => setCelebrate(0), 4200)
    }
  }

  async function confirmCallback(wall: string, contact: "titolare" | "receptionist") {
    if (!cur) return
    setBusy(true)
    try {
      await setCallback(cur.id, wall, contact, "focus")
      await recordOutcome(cur.id, "da_richiamare", undefined, callDuration())
    } catch {
      setBusy(false)
      setError("Richiamo non salvato. Controlla la connessione e riprova.")
      return
    }
    setDialog(null)
    const today = wall.slice(0, 10) === now.wall.slice(0, 10)
    const tomorrow = new Date(Date.parse(`${now.wall.slice(0, 10)}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)
    const day = today ? "oggi" : wall.slice(0, 10) === tomorrow ? "domani" : `il ${Number(wall.slice(8, 10))}/${Number(wall.slice(5, 7))}`
    await log(
      "da_richiamare",
      today ? { callbackWall: wall.slice(0, 16), contact, kind: "da_richiamare", note: `Richiamo fissato in chiamata, con ${contact === "titolare" ? "il titolare" : "la receptionist"}.` } : undefined,
      `Lo richiami ${day} alle ${wall.slice(11, 16)}`
    )
  }

  async function addMore() {
    setLoadingMore(true)
    try {
      const more = await getMoreFocusItems(items.map((c) => c.id))
      setItems((list) => [...list, ...more])
      showToast(more.length ? `${more.length} contatti in più, si continua!` : "Non ci sono altri contatti da chiamare.", "", 2200)
    } catch {
      setError("Non sono riuscito a caricare altri contatti. Riprova.")
    }
    setLoadingMore(false)
  }

  function pickTheme(t: FocusTheme) {
    setTheme(t)
    void saveFocusSettings({ theme: t }).catch(() => {})
  }
  function toggleDnd() {
    const v = !dnd
    setDnd(v)
    if (!v) playSound("call")
    void saveFocusSettings({ dnd: v }).catch(() => {})
  }

  // ── Pomodoro ──
  const pRem = (m: PomoMode) => (pEnd !== null && pMode === m ? Math.max(0, Math.ceil((pEnd - now.ms) / 1000)) : pLeft[m])
  const running = pEnd !== null
  const started = running || pRem(pMode) < POMO[pMode]
  function pomoToggle() {
    if (running) {
      setPLeft({ ...pLeft, [pMode]: pRem(pMode) })
      setPEnd(null)
    } else setPEnd(Date.now() + pLeft[pMode] * 1000)
  }
  function pomoReset() {
    setPEnd(null)
    setPLeft({ ...pLeft, [pMode]: POMO[pMode] })
  }
  const resting = pMode === "rest" && (running || pRem("rest") < POMO.rest)
  const pomoDone = 1 - pRem(pMode) / POMO[pMode]

  const callSeconds = calling ? Math.max(0, Math.floor((now.ms - calling) / 1000)) : 0
  const heat = cur ? heatOf(cur) : null
  const when = cur ? whenLabel(cur, now.wall) : ""
  const late = cur ? isLate(cur, now.wall) : false

  return (
    <div
      className={`fo-in fixed inset-0 flex overflow-hidden bg-[color:var(--c-f9f9f9)] text-[color:var(--c-222222)] ${dark ? "fx-theme-dark" : "fx-theme-light"}`}
      style={{ colorScheme: dark ? "dark" : "light" }}
    >
      <main
        className="relative z-[1] flex min-w-0 flex-1 flex-col overflow-hidden transition-[opacity,transform,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={resting ? { opacity: 0, transform: "scale(0.98)", filter: "blur(4px)", pointerEvents: "none" } : undefined}
      >
        {/* Barra in alto */}
        <div className="px-7 pt-6">
          <div className="relative flex items-center justify-end gap-4">
            <div className="mr-auto flex items-center gap-2">
              <div ref={settingsRef} className="relative">
                <button
                  type="button"
                  onClick={() => setSettingsOpen((o) => !o)}
                  aria-haspopup="dialog"
                  aria-expanded={settingsOpen}
                  aria-label="Impostazioni"
                  title="Impostazioni"
                  className={`${ROUND} ${RING}`}
                >
                  <Icon paths={I.settings} size={20} />
                </button>
                {settingsOpen && (
                  <div
                    role="dialog"
                    aria-label="Impostazioni"
                    className={`fx-exp absolute top-[calc(100%+10px)] left-0 z-[8] box-border w-[260px] rounded-[22px] p-2 bg-[color:var(--c-ffffff)] shadow-[inset_0_0_0_1px_var(--c-dddddd),0_16px_40px_-16px_rgba(0,0,0,0.35)]`}
                  >
                    <button
                      type="button"
                      role="switch"
                      aria-checked={dnd}
                      onClick={toggleDnd}
                      className={`flex h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] px-3 text-left text-[14px] font-semibold text-[color:var(--c-222222)] hover:bg-[color:var(--c-f7f7f7)] ${RING}`}
                    >
                      <span>Non disturbare</span>
                      <SwitchTrack on={dnd} color="#3b3fb0" />
                    </button>
                    <div className="flex h-[52px] items-center justify-between gap-3 pr-2 pl-3">
                      <span className="text-[14px] font-semibold text-[color:var(--c-222222)]">Tema</span>
                      <div role="radiogroup" aria-label="Tema" className="flex gap-0.5 rounded-[14px] bg-[color:var(--c-f2f2f2)] p-[3px]">
                        {(
                          [
                            ["system", "Come il computer", I.system],
                            ["light", "Chiaro", I.sun],
                            ["dark", "Scuro", I.moon],
                          ] as const
                        ).map(([k, label, paths]) => (
                          <button
                            key={k}
                            type="button"
                            role="radio"
                            aria-checked={theme === k}
                            aria-label={label}
                            title={label}
                            onClick={() => pickTheme(k)}
                            className={`flex h-[34px] w-10 cursor-pointer items-center justify-center rounded-[11px] transition-colors duration-200 ${RING} ${
                              theme === k
                                ? "bg-[color:var(--c-thumb)] text-[color:var(--c-111111)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]"
                                : "text-[color:var(--c-8a8a8a)]"
                            }`}
                          >
                            <Icon paths={[...paths]} size={18} />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Pomodoro: chiuso è un cerchio con l'avanzamento sul bordo */}
              <div
                className={`box-border flex h-11 items-center rounded-full text-[14px] font-semibold ${SURFACE} ${pomoOpen ? "px-1" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => setPomoOpen((o) => !o)}
                  aria-expanded={pomoOpen}
                  aria-label="Pomodoro"
                  className={`relative flex cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-[color:var(--c-f7f7f7)] ${RING} ${pomoOpen ? "size-9" : "size-11"}`}
                >
                  <span aria-hidden="true" className="size-[22px] bg-[url(/focus/pomodoro.png)] bg-contain bg-center bg-no-repeat" />
                  {!pomoOpen && pomoDone > 0 && (
                    <svg aria-hidden="true" width="44" height="44" viewBox="0 0 44 44" className="absolute inset-0 -rotate-90">
                      <circle
                        cx="22"
                        cy="22"
                        r="21"
                        fill="none"
                        stroke={pMode === "work" ? "#3b3fb0" : "#1f9d55"}
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeDasharray={`${(2 * Math.PI * 21 * pomoDone).toFixed(1)} ${(2 * Math.PI * 21).toFixed(1)}`}
                      />
                    </svg>
                  )}
                </button>
                {pomoOpen && (
                  <div className="fx-exp flex items-center gap-2.5 pr-0.5">
                    <span className="flex flex-col pr-1 leading-[1.15]">
                      <span className="text-[15px] font-semibold text-[color:var(--c-111111)] tabular-nums">
                        {pMode === "rest" ? "Pausa" : "Focus"} {mmss(pRem(pMode))}
                      </span>
                      <span className="text-[11px] font-medium text-[color:var(--c-8a8a8a)]">
                        {pMode === "rest" ? "poi si riparte con 25 min" : "poi 5 min di pausa"}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={pomoReset}
                      aria-label="Stop"
                      title="Stop"
                      disabled={!started}
                      className={`flex size-8 cursor-pointer items-center justify-center rounded-full bg-[color:var(--c-ffffff)] text-[color:var(--c-6a6a6a)] transition-opacity duration-200 hover:bg-[color:var(--c-f7f7f7)] disabled:cursor-default ${RING} ${started ? "opacity-100" : "opacity-0"}`}
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                        <rect x="1" y="1" width="10" height="10" rx="2" fill="currentColor" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={pomoToggle}
                      aria-label={running ? "Pausa" : "Avvia"}
                      title={running ? "Pausa" : "Avvia"}
                      className={`flex size-8 cursor-pointer items-center justify-center rounded-full bg-[color:var(--c-ffffff)] text-[color:var(--c-111111)] hover:bg-[color:var(--c-f7f7f7)] ${RING}`}
                    >
                      <PlayPause running={running} size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Avviso 15 minuti prima */}
            {soon && (
              <div className="absolute top-0 left-1/2 z-[4] -translate-x-1/2">
                <div
                  role="alert"
                  className={`fx-exp box-border flex h-11 items-center gap-2.5 rounded-full pr-1 pl-4 whitespace-nowrap ${SURFACE}`}
                >
                  <Icon paths={I.bell} size={18} />
                  <span className="text-[14px] font-semibold">{alertText(soon.title, soon.demo, minutesBetween(soon.start, now.wall))}</span>
                  <button
                    type="button"
                    onClick={() => router.push("/pipeline")}
                    className={`h-9 cursor-pointer rounded-full bg-[#3b3fb0] px-3.5 text-[13px] font-semibold text-white hover:bg-[#32359a] ${RING}`}
                  >
                    Esci da Focus
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertOff((a) => [...a, soon.id])}
                    aria-label="Chiudi avviso"
                    title="Chiudi avviso"
                    className={`flex size-9 cursor-pointer items-center justify-center rounded-full text-[color:var(--c-6a6a6a)] hover:bg-[color:var(--c-f7f7f7)] ${RING}`}
                  >
                    <Icon paths={PATHS.x} size={18} />
                  </button>
                </div>
              </div>
            )}

            {/* Uscendo si torna sempre alla Pipeline, da qualunque pagina si sia entrati (Gabriele, 10/12/2026) */}
            <Link href="/pipeline" aria-label="Esci da Focus" title="Esci da Focus" className={`${ROUND} ${RING}`}>
              <Icon paths={PATHS.x} size={20} />
            </Link>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 items-stretch gap-7 p-7 max-lg:flex-col max-lg:overflow-y-auto">
          {/* Colonna sinistra */}
          <section className="fx-noscroll flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-y-auto max-lg:flex-none max-lg:overflow-visible">
            {cur && heat ? (
              <div key={cur.id} className={`fx-card flex shrink-0 flex-col gap-[22px] rounded-[28px] p-7 ${SURFACE}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <h1 className="m-0 text-[30px] leading-[1.15] font-bold tracking-[-0.4px] text-[color:var(--c-111111)]">{cur.name}</h1>
                    <span className="text-[15px] text-[color:var(--c-6a6a6a)]">{cur.place}</span>
                  </div>
                  <span className="flex max-w-[50%] shrink-0 flex-wrap justify-end gap-1.5 pt-1">
                    {/* «Da chiamare» non dice niente in Focus: sono tutte nuove chiamate (Gabriele) */}
                    {cur.kind !== "da_chiamare" && (
                      <span
                        className="inline-flex h-[26px] items-center self-start rounded-full px-2.5 text-[12px] font-semibold tracking-[0.2px]"
                        style={{ background: heat.color, color: heat.ink }}
                      >
                        {heat.label}
                      </span>
                    )}
                    {when && (
                      <span
                        className={`inline-flex h-[26px] items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold ${
                          late ? "bg-[color:var(--c-fdecea)] text-[color:var(--c-b3261e)]" : "bg-[color:var(--c-f2f2f2)] text-[color:var(--c-4a4a4a)]"
                        }`}
                      >
                        <Icon paths={I.clock} size={14} />
                        {when}
                      </span>
                    )}
                  </span>
                </div>
                {cur.note && (
                  <div className="flex flex-col gap-1.5 rounded-[18px] bg-[color:var(--c-f7f7f7)] px-[18px] py-4">
                    <span className="text-[12px] font-semibold tracking-[0.4px] text-[color:var(--c-6a6a6a)] uppercase">Dove eravate</span>
                    <span className="text-[15px] leading-[1.5] text-[color:var(--c-222222)]">{cur.note}</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-2.5 text-[22px] font-semibold tracking-[-0.2px] text-[color:var(--c-111111)]">
                    <Icon paths={I.phone} size={22} />
                    {cur.phone ?? "Telefono mancante"}
                  </span>
                  {cur.owner && <span className="text-[14px] text-[color:var(--c-6a6a6a)]">{cur.owner}</span>}
                </div>

                {calling === null ? (
                  <div className="flex flex-wrap gap-2.5">
                    <a
                      href={cur.phone ? `tel:${cur.phone.replace(/\s+/g, "")}` : undefined}
                      onClick={(e) => {
                        if (!cur.phone) e.preventDefault()
                        setCalling(Date.now())
                      }}
                      role={cur.phone ? undefined : "button"}
                      className={`flex h-14 cursor-pointer items-center gap-2.5 rounded-full bg-[color:var(--c-111111)] px-7 text-[16px] font-semibold text-[color:var(--c-on-ink)] no-underline transition-colors duration-150 hover:bg-[color:var(--c-2b2b2b)] ${RING}`}
                    >
                      <Icon paths={I.phone} size={20} />
                      Chiama
                    </a>
                    <Link
                      href={`/autoscuola/${cur.id}`}
                      className={`flex h-14 items-center gap-2 rounded-full px-6 text-[15px] font-semibold text-[color:var(--c-222222)] no-underline transition-colors duration-150 hover:bg-[color:var(--c-f7f7f7)] ${SURFACE} ${RING}`}
                    >
                      Scheda
                      <Icon paths={I.out} size={16} />
                    </Link>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <span className="flex items-center gap-2 text-[14px] font-semibold text-[#1f9d55]">
                      <span aria-hidden="true" className="size-2 rounded-full bg-[#1f9d55]" />
                      In chiamata {mmss(callSeconds).replace(/^0/, "")}
                    </span>
                    <div className="flex flex-col gap-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDialog("appt")}
                        className={`flex h-[60px] cursor-pointer items-center gap-3 rounded-[18px] bg-[#3b3fb0] px-[22px] text-left text-[17px] font-bold text-white transition-[background-color,transform] duration-150 hover:bg-[#32359a] active:scale-[0.98] disabled:cursor-default disabled:opacity-60 ${RING}`}
                      >
                        <Icon paths={I.calendar} size={22} />
                        <span className="flex-1">Appuntamento fissato</span>
                        <span className="rounded-full bg-white/[0.18] px-2.5 py-1 text-[14px] font-bold">+{OUTCOMES.appuntamento.points}</span>
                      </button>
                      <div className="grid grid-cols-3 gap-2.5 max-sm:grid-cols-1">
                        {(["da_richiamare", "non_risponde", "non_interessato"] as const).map((o) => (
                          <button
                            key={o}
                            type="button"
                            disabled={busy}
                            onClick={() => (o === "da_richiamare" ? setDialog("callback") : void log(o))}
                            className={`flex h-12 cursor-pointer items-center gap-2 rounded-[16px] px-3.5 text-left text-[14px] font-semibold whitespace-nowrap text-[color:var(--c-222222)] transition-colors duration-150 hover:bg-[color:var(--c-f7f7f7)] disabled:cursor-default disabled:opacity-60 ${SURFACE} ${RING}`}
                          >
                            <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: OUTCOMES[o].color }} />
                            <span className="flex-1 truncate">{OUTCOMES[o].label}</span>
                            <span className="text-[12px] font-semibold text-[color:var(--c-8a8a8a)]">
                              {OUTCOMES[o].points > 0 ? `+${OUTCOMES[o].points}` : OUTCOMES[o].points < 0 ? `−${-OUTCOMES[o].points}` : "0"}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                {error && (
                  <p role="alert" className="m-0 text-[14px] font-medium text-[color:var(--c-c13515)]">
                    {error}
                  </p>
                )}
              </div>
            ) : (
              <div className="fx-card flex flex-col items-start gap-2 rounded-[28px] bg-[color:var(--c-111111)] px-7 py-9 text-[color:var(--c-on-ink)]">
                <span className="text-[30px] font-bold tracking-[-0.4px]">Lista di oggi finita.</span>
                <span className="text-[15px] text-[color:var(--c-bdbdbd)]">
                  {stats.calls === 1 ? "1 chiamata" : `${stats.calls} chiamate`} e {formatPoints(stats.points)} punti. Ne vuoi altre?
                </span>
                <button
                  type="button"
                  onClick={addMore}
                  disabled={loadingMore}
                  className={`mt-3.5 flex h-[52px] cursor-pointer items-center gap-2 rounded-full bg-[color:var(--c-ffffff)] px-6 text-[15px] font-semibold text-[color:var(--c-111111)] disabled:cursor-default disabled:opacity-60 ${RING}`}
                >
                  <Icon paths={PATHS.plus} size={18} />
                  {loadingMore ? "Carico…" : "Aggiungi altre"}
                </button>
                {error && <p role="alert" className="m-0 text-[14px] font-medium text-[#ff7a5c]">{error}</p>}
              </div>
            )}

            {/* Classifica e Appuntamenti oggi, affiancate e della stessa altezza */}
            <div className="grid shrink-0 grid-cols-2 items-stretch gap-4 max-sm:grid-cols-1">
              <TodayBoard board={board} meId={data.me.id} week={week} nowWall={now.wall} climb={climb} />
              <ApptsCard appts={stats.appts} target={targets.dayAppts} celebrate={celebrate} targets={targets} />
            </div>
          </section>

          {/* Colonna destra: lo script, sempre visibile, scorre da solo (in verticale sta sotto e scorre la pagina) */}
          <div className="min-h-0 min-w-0 flex-1 max-lg:flex-none">
            {cur && script?.id === cur.id && (
              <div key={cur.id} className="fx-card box-border h-full overflow-y-auto pr-2 max-lg:h-auto max-lg:overflow-visible [scrollbar-width:thin]">
                <CallScript
                  autoscuolaId={cur.id}
                  initial={script.state}
                  values={{
                    autoscuola: cur.name,
                    venditore: currentUserName.split(" ")[0] ?? "",
                    città: cur.place.replace(/\s*\([A-Z]{2}\)$/, ""),
                    titolare: cur.owner?.replace(/^Titolare:\s*/, "") ?? "",
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Pausa del pomodoro */}
      <div
        aria-hidden={!resting}
        className="absolute inset-0 z-[2] flex items-center justify-center p-6 transition-[opacity,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={
          resting
            ? { opacity: 1, transform: "none", transitionDelay: "300ms" }
            : { opacity: 0, transform: "scale(0.96)", pointerEvents: "none" }
        }
      >
        <div className="flex flex-col items-center gap-[22px] rounded-[36px] bg-[color:var(--c-ffffff)] px-12 pt-9 pb-8 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)]">
          <span className="relative flex size-[120px] items-center justify-center">
            <svg aria-hidden="true" width="120" height="120" viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
              <circle cx="60" cy="60" r="56" fill="none" stroke={C("eeeeee")} strokeWidth="6" />
              <circle
                cx="60"
                cy="60"
                r="56"
                fill="none"
                stroke="#1f9d55"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray="351.86"
                strokeDashoffset={351.86 * (1 - pRem("rest") / POMO.rest)}
              />
            </svg>
            <span aria-hidden="true" className="size-[72px] bg-[url(/focus/pomodoro.png)] bg-contain bg-center bg-no-repeat" />
          </span>
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-[15px] font-medium text-[color:var(--c-4a4a4a)]">Pausa</span>
            <span className="text-[76px] leading-none font-extralight tracking-[-2px] text-[color:var(--c-111111)] tabular-nums">
              {mmss(pRem("rest"))}
            </span>
          </div>
          <button
            type="button"
            tabIndex={resting ? 0 : -1}
            onClick={pomoToggle}
            aria-label={running ? "Pausa" : "Avvia"}
            title={running ? "Pausa" : "Avvia"}
            className={`flex size-[72px] cursor-pointer items-center justify-center rounded-full ${RING} ${
              running ? "bg-[color:var(--c-fdeee0)] text-[#d9822b]" : "bg-[color:var(--c-e3f5ea)] text-[#1f9d55]"
            }`}
          >
            <PlayPause running={running} size={26} />
          </button>
          <button
            type="button"
            tabIndex={resting ? 0 : -1}
            onClick={() => {
              setPEnd(null)
              setPMode("work")
              setPLeft({ ...pLeft, rest: POMO.rest })
            }}
            className={`cursor-pointer rounded-full px-2.5 py-1.5 text-[14px] font-semibold text-[color:var(--c-4a4a4a)] ${RING}`}
          >
            Torna al lavoro
          </button>
        </div>
      </div>

      {toast && (
        <div
          key={toast.key}
          role="status"
          className="fx-toast fixed bottom-8 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-full bg-[color:var(--c-111111)] px-[22px] py-3.5 text-[15px] font-semibold whitespace-nowrap text-[color:var(--c-on-ink)] shadow-[0_16px_40px_-16px_rgba(0,0,0,0.4)] max-lg:left-1/2 lg:left-[calc(28px+(100vw-84px)/4)]"
        >
          <span>{toast.text}</span>
          {toast.pts && <span className="text-[#b9bcff]">{toast.pts}</span>}
        </div>
      )}

      {dialog === "callback" && cur && (
        <CallbackDialog
          initialContact={cur.contact}
          onConfirm={(wall, contact) => void confirmCallback(wall, contact)}
          onClose={() => setDialog(null)}
          isPending={busy}
        />
      )}
      {dialog === "appt" && cur && (
        <MeetingDialog
          autoscuola={{ id: cur.id, name: cur.name, email: cur.email }}
          heading="Fissa l'appuntamento"
          initialPreset="demo"
          colleagues={colleagues}
          currentUserName={currentUserName}
          googleConnected={googleConnected}
          callbackUrl="/focus"
          onCreated={(kind, eventId) => {
            // Esito e punti solo dopo «Crea evento», e solo per una Demo (come lo stato Appuntamento)
            if (kind !== "demo") return
            void recordOutcome(cur.id, "appuntamento", eventId, callDuration()).catch(() =>
              setError("Appuntamento creato, ma i punti non sono stati salvati. Riprova più tardi.")
            )
            void log("appuntamento")
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}

const secondsSince = (ms: number) => Math.round((Date.now() - ms) / 1000)

function alertText(title: string, demo: boolean, minutes: number) {
  const name = demo ? `la ${title.charAt(0).toLowerCase()}${title.slice(1)}` : `«${title}»`
  return `Tra ${minutes} ${minutes === 1 ? "minuto" : "minuti"} hai ${name}`
}

function PlayPause({ running, size }: { running: boolean; size: number }) {
  return running ? (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.5 .86l10.5 -6.5a1 1 0 0 0 0 -1.72l-10.5 -6.5a1 1 0 0 0 -1.5 .86z" fill="currentColor" />
    </svg>
  )
}

const FLAME = "M12 2c.6 3.2 4.8 5.6 4.8 10.4a4.8 4.8 0 0 1 -9.6 0c0 -2.2 1 -3.8 2.2 -5c.2 1.5 .9 2.6 1.8 3.1c-.3 -2.9 .2 -5.6 .8 -8.5z"

function TodayBoard({
  board,
  meId,
  week,
  nowWall,
  climb,
}: {
  board: FocusData["board"]
  meId: string
  week: boolean[]
  nowWall: string
  /** Cresce a ogni sorpasso: la propria riga si illumina. */
  climb: number
}) {
  const weekday = new Date(`${nowWall.slice(0, 10)}T00:00:00Z`).getUTCDay()
  const today = weekday >= 1 && weekday <= 5 ? weekday - 1 : -1
  const sorted = [...board].sort((a, b) => b.points - a.points || (a.id === meId ? -1 : b.id === meId ? 1 : a.name.localeCompare(b.name)))
  return (
    <div className={`overflow-hidden rounded-[28px] ${SURFACE}`}>
      <div className="box-border flex w-full flex-col gap-3.5 px-5 pt-4 pb-3">
        <div className="grid grid-cols-5 gap-2" role="img" aria-label={`Giorni con l'obiettivo raggiunto: ${week.filter(Boolean).length} su 5`}>
          {DAYS.map((label, i) => {
            const fire = week[i]
            const isToday = i === today
            return (
              <div key={label} className="flex flex-col items-center gap-1.5">
                <span
                  className={`flex size-9 items-center justify-center rounded-full transition-[background,box-shadow] duration-400 ${isToday && fire ? "fx-pop" : ""}`}
                  style={
                    fire
                      ? { background: "linear-gradient(135deg, #ff9500 0%, #ff5a1f 55%, #e0301e 100%)", boxShadow: "0 6px 14px -8px rgba(224,48,30,0.7)" }
                      : isToday
                        ? { background: C("ffffff"), boxShadow: "inset 0 0 0 2px #ff7a1a" }
                        : { background: C("f2f2f2") }
                  }
                >
                  {fire && (
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path d={FLAME} fill="#ffffff" />
                    </svg>
                  )}
                </span>
                <span
                  className="text-[12px]"
                  style={{ fontWeight: isToday ? 700 : 500, color: isToday ? C("111111") : C("8a8a8a") }}
                >
                  {isToday ? "Oggi" : label}
                </span>
              </div>
            )
          })}
        </div>
        <div className="flex flex-col gap-0.5 border-t border-[color:var(--c-efefef)] pt-2">
          <span className="px-2 pt-1 pb-1.5 text-[12px] font-semibold tracking-[0.4px] text-[color:var(--c-6a6a6a)] uppercase">
            Classifica di oggi
          </span>
          <div className="relative" style={{ height: board.length * 46 - 2 }}>
            {board.map((p) => {
              const i = sorted.findIndex((x) => x.id === p.id)
              const me = p.id === meId
              return (
                <div
                  key={p.id}
                  className="absolute inset-x-0 box-border flex items-center gap-2.5 rounded-[14px] p-2 transition-[top,background] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ top: i * 46, zIndex: me ? 2 : 1, background: me ? C("ecedfb") : C("ffffff") }}
                >
                  {me && climb > 0 && <span key={climb} aria-hidden="true" className="fx-climb pointer-events-none absolute inset-0 rounded-[14px]" />}
                  <span className="w-[18px] text-[13px] font-semibold tabular-nums" style={{ color: i === 0 ? C("b8901a") : C("a3a3a3") }}>
                    {i + 1}
                  </span>
                  <SalesAvatar person={p} size={28} />
                  <span
                    className="min-w-0 flex-1 truncate text-[14px] text-[color:var(--c-111111)]"
                    style={{ fontWeight: me ? 700 : 500 }}
                  >
                    {me ? "Tu" : shortName(p.name)}
                  </span>
                  {p.points !== 0 ? (
                    <span className="text-[14px] font-semibold text-[color:var(--c-111111)] tabular-nums">{formatPoints(p.points)}</span>
                  ) : (
                    <span className="text-[13px] font-medium whitespace-nowrap text-[color:var(--c-8a8a8a)]">
                      {me ? "Stai a fa le ninne 💤" : "Sta a fa le ninne 💤"}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function shortName(name: string) {
  const [first, last] = name.trim().split(/\s+/)
  return last ? `${first} ${last[0]}.` : first
}

function ApptsCard({
  appts,
  target,
  celebrate,
  targets,
}: {
  appts: number
  target: number
  celebrate: number
  targets: FocusData["targets"]
}) {
  const road = Math.min(1, appts / target)
  const confetti = useMemo(() => {
    const colors = ["#3b3fb0", "#ff9500", "#e0301e", "#1f9d55", "#ffd66b", "#111111", "#b9bcff"]
    return Array.from({ length: 26 }, (_, i) => {
      const a = ((-170 + ((i * 137) % 160)) * Math.PI) / 180
      const dist = 70 + ((i * 53) % 90)
      return {
        width: 5 + (i % 3) * 2,
        height: i % 2 ? 9 : 5,
        borderRadius: i % 4 === 0 ? 9999 : 1.5,
        background: colors[i % colors.length],
        "--dx": `${Math.round(Math.cos(a) * dist)}px`,
        "--dy": `${Math.round(Math.sin(a) * dist * 1.1) + 40}px`,
        "--r": `${((i * 97) % 540) - 270}deg`,
        "--t": `${900 + ((i * 71) % 600)}ms`,
        "--d": `${(i * 13) % 120}ms`,
      } as React.CSSProperties
    })
  }, [])
  const left = target - appts
  const calcLine = targets.custom
    ? `Dal Calcolatore: ${String(Math.round(targets.apptsDay * 10) / 10).replace(".", ",")} al giorno, ${formatPoints(targets.goal)} € netti al mese`
    : "Obiettivo standard: imposta il Calcolatore"
  return (
    <div className={`flex flex-col gap-[18px] rounded-[28px] bg-[color:var(--c-ffffff)] p-6 shadow-[inset_0_0_0_2px_#3b3fb0] ${celebrate ? "fx-glow" : ""}`}>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-[color:var(--c-6a6a6a)]">Appuntamenti oggi</span>
        <div className="flex items-baseline gap-2">
          <span className="text-[44px] leading-none font-bold tracking-[-1.5px] text-[color:var(--c-111111)] tabular-nums">{Math.min(appts, target)}</span>
          <span className="text-[22px] font-semibold tracking-[-0.3px] text-[color:var(--c-b5b5b5)]">/ {target}</span>
          {appts > target && (
            <span className="ml-1 self-center text-[12px] font-semibold text-[color:var(--c-violet)]">+{appts - target}</span>
          )}
        </div>
      </div>
      <div role="img" aria-label={`${appts} appuntamenti presi su ${target}`} className="relative pr-[30px]">
        <div className="relative h-[76px]">
          <div className="absolute inset-x-0 top-10 h-2 overflow-hidden rounded-full bg-[color:var(--c-eeeeee)]">
            <div
              className="h-full rounded-full bg-[#3b3fb0] transition-[width] duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ width: road >= 1 ? "100%" : road > 0 ? `calc(22px + (100% - 44px) * ${road})` : "0%" }}
            />
          </div>
          {Array.from({ length: target - 1 }, (_, i) => i + 1).map((k) => {
            const reached = appts >= k
            const x = `calc(22px + (100% - 44px) * ${k / target})`
            return (
              <span key={k} aria-hidden="true">
                <span
                  className="absolute top-11 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[background,box-shadow] duration-400"
                  style={{
                    left: x,
                    background: reached ? "#3b3fb0" : C("ffffff"),
                    boxShadow: reached ? `0 0 0 3px ${C("ffffff")}` : `inset 0 0 0 2px ${C("d4d4d4")}, 0 0 0 3px ${C("ffffff")}`,
                  }}
                />
                <span
                  className="absolute top-[58px] -translate-x-1/2 text-[11px] font-semibold tabular-nums transition-colors duration-400"
                  style={{ left: x, color: reached ? C("111111") : C("b5b5b5") }}
                >
                  {k}
                </span>
              </span>
            )
          })}
          <span
            className="absolute top-[58px] -translate-x-1/2 text-[11px] font-semibold tabular-nums"
            style={{ left: "calc(100% + 14px)", color: appts >= target ? C("111111") : C("b5b5b5") }}
            aria-hidden="true"
          >
            {target}
          </span>
          <div
            className="absolute top-[17px] transition-[left] duration-[1400ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ left: `calc((100% - 44px) * ${road})` }}
          >
            <svg width="44" height="25" viewBox="0 0 52 30" aria-hidden="true" className="block">
              <path d="M6 20 L6 15 Q6 12 9 11.5 L16 10.5 L22 4.5 Q24 3 27 3 L35 3 Q38 3 40 5 L45 11 Q49 12 49.5 15 L50 20 Q50 22 48 22 L8 22 Q6 22 6 20 Z" fill="#3b3fb0" />
              <path d="M24.5 6 Q25.5 5.2 27 5.2 L32 5.2 L32 11 L19.5 11 Z" fill="#c9cbf5" />
              <path d="M34.5 5.2 L35.5 5.2 Q37.5 5.2 38.7 6.6 L42.6 11 L34.5 11 Z" fill="#c9cbf5" />
              <rect x="46.5" y="13" width="3" height="2.4" rx="1.2" fill="#ffd66b" />
              <circle cx="15" cy="22" r="5.5" fill="#111111" />
              <circle cx="15" cy="22" r="2.2" fill="#d9d9d9" />
              <circle cx="40" cy="22" r="5.5" fill="#111111" />
              <circle cx="40" cy="22" r="2.2" fill="#d9d9d9" />
            </svg>
          </div>
        </div>
        <svg
          width="24"
          height="34"
          viewBox="0 0 24 34"
          aria-hidden="true"
          className={`absolute top-3.5 right-1 origin-[3px_34px] ${celebrate ? "fx-wave" : ""}`}
        >
          <rect x="2" y="1" width="2" height="33" rx="1" fill={C("111111")} />
          <g transform="translate(4 2)">
            <rect width="18" height="12" rx="1" fill="#ffffff" stroke="#111111" strokeWidth="1" />
            <rect x="0" y="0" width="4.5" height="4" fill="#111111" />
            <rect x="9" y="0" width="4.5" height="4" fill="#111111" />
            <rect x="4.5" y="4" width="4.5" height="4" fill="#111111" />
            <rect x="13.5" y="4" width="4.5" height="4" fill="#111111" />
            <rect x="0" y="8" width="4.5" height="4" fill="#111111" />
            <rect x="9" y="8" width="4.5" height="4" fill="#111111" />
          </g>
        </svg>
        {celebrate > 0 && (
          <div key={celebrate} aria-hidden="true" className="pointer-events-none absolute top-[18px] right-4 size-0">
            {confetti.map((style, i) => (
              <span key={i} className="fx-conf" style={style} />
            ))}
          </div>
        )}
      </div>
      <span className="text-[13px] text-[color:var(--c-6a6a6a)]">
        {left > 0
          ? `Ancora ${left} ${left === 1 ? "appuntamento" : "appuntamenti"} per oggi.`
          : "Obiettivo di oggi fatto. Ogni appuntamento in più è tutto in più."}
      </span>
      <div className="flex items-center justify-between gap-3 border-t border-[color:var(--c-efefef)] pt-3.5">
        <span className="flex min-w-0 items-center gap-2 text-[13px] text-[color:var(--c-6a6a6a)]">
          <Icon paths={I.calc} size={16} />
          <span className="truncate">{calcLine}</span>
        </span>
        <Link
          href="/calcolatore"
          className={`relative shrink-0 rounded-[6px] text-[13px] font-semibold text-[color:var(--c-111111)] underline underline-offset-[3px] after:absolute after:-inset-3 ${RING}`}
        >
          Cambia
        </Link>
      </div>
    </div>
  )
}
