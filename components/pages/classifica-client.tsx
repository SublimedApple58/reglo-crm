"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import type { LeaderboardWeek } from "@/lib/actions/focus"
import { addDays, formatPoints, trendOf, weekBoard } from "@/lib/focus"
import { SantaHat, useChristmas } from "@/components/natale"
import { FOCUS, Icon, SalesAvatar } from "@/components/sales-ui"

// Classifica (specifiche CRM Sales, sezione 10; Classifica.dc.html e ClassificaVuota.dc.html 1:1).
// Ordinata per punti (Gabriele, 9/12/2026). Un giorno è completato con l'obiettivo di appuntamenti del Calcolatore.

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
const TARGET_ICON = ["M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0", "M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0", "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"]
const TROPHY = ["M8 21h8", "M12 17v4", "M7 4h10", "M17 4v8a5 5 0 0 1 -10 0v-8", "M5 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0", "M19 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"]
const CROWN = ["M12 6l4 6l5 -4l-2 10h-14l-2 -10l5 4z"]

const part = (day: string) => ({ d: Number(day.slice(8, 10)), m: Number(day.slice(5, 7)) - 1 })
const al = (d: number) => (d === 8 || d === 11 ? "all’" : "al ")

/** «Dal 7 all’11 dicembre», «Dal 29 dicembre al 2 gennaio». */
export function weekLabel(monday: string) {
  const a = part(monday)
  const b = part(addDays(monday, 4))
  return a.m === b.m ? `Dal ${a.d} ${al(b.d)}${b.d} ${MESI[b.m]}` : `Dal ${a.d} ${MESI[a.m]} ${al(b.d)}${b.d} ${MESI[b.m]}`
}

export function ClassificaClient({ data, todayIndex }: { data: LeaderboardWeek; todayIndex: number }) {
  const router = useRouter()
  const christmas = useChristmas()
  const target = (id: string) => data.targets[id]?.day ?? 1
  const rows = weekBoard(data.rows, data.people.map((p) => p.id), data.monday, target)
  const before = weekBoard(data.rows, data.people.map((p) => p.id), addDays(data.monday, -7), target)
  const person = (id: string) => data.people.find((p) => p.id === id)!
  // Vuota finché in settimana nessuno ha punti né appuntamenti (le sole chiamate «Non risponde» valgono 0)
  const empty = rows.every((r) => r.points === 0 && r.appts === 0)
  const scored = rows.filter((r) => r.points > 0)
  const canPrev = !!data.first && data.monday > data.first
  const canNext = !data.current
  const go = (monday: string | null) => router.push(monday ? `/classifica?settimana=${monday}` : "/classifica")
  const nav = (on: boolean) =>
    `flex size-10 items-center justify-center rounded-full bg-white shadow-[inset_0_0_0_1px_#dddddd] transition-colors duration-150 ${FOCUS} ${
      on ? "cursor-pointer text-[#222222] hover:bg-[#f0f0f0]" : "cursor-default text-[#cfcfcf]"
    }`

  return (
    <div className="mx-auto box-border flex max-w-[1180px] flex-col gap-7 px-4 pt-8 pb-12 sm:px-7">
      <div className="flex flex-col gap-5">
        <div className="min-w-[220px] flex-1">
          <h1 className="m-0 text-[28px] font-bold tracking-[-0.3px] text-[#111111]">Classifica</h1>
          <p className="mt-1 mb-0 text-[15px] text-[#6a6a6a]">Chi ha preso più appuntamenti, settimana per settimana</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => canPrev && go(addDays(data.monday, -7))} disabled={!canPrev} aria-label="Settimana precedente" className={nav(canPrev)}>
            <Icon paths={["M15 6l-6 6l6 6"]} size={20} />
          </button>
          <button type="button" onClick={() => canNext && go(addDays(data.monday, 7))} disabled={!canNext} aria-label="Settimana successiva" className={nav(canNext)}>
            <Icon paths={["M9 6l6 6l-6 6"]} size={20} />
          </button>
          <button
            type="button"
            onClick={() => go(null)}
            className={`h-10 cursor-pointer rounded-full bg-white px-[18px] text-[14px] font-semibold text-[#222222] shadow-[inset_0_0_0_1px_#dddddd] transition-colors duration-150 hover:bg-[#f0f0f0] ${FOCUS}`}
          >
            Questa settimana
          </button>
          <h2 aria-live="polite" className="m-0 ml-2 flex items-center gap-2.5 text-[18px] font-semibold text-[#111111]">
            {weekLabel(data.monday)}
            {data.current && <span className="text-[12px] font-semibold text-[#3b3fb0]">In corso</span>}
          </h2>
        </div>
      </div>

      {empty ? (
        <div className="flex flex-col items-center gap-3.5 rounded-[24px] bg-[#f7f7f7] px-6 py-10 text-center">
          <span className="flex size-[72px] items-center justify-center rounded-full bg-white text-[#b8901a] shadow-[inset_0_0_0_1px_#e3e3e3]">
            <Icon paths={TROPHY} size={32} />
          </span>
          <span className="text-[22px] font-bold tracking-[-0.3px] text-[#111111]">La classifica è ancora vuota</span>
          <span className="max-w-[460px] text-[15px] leading-[1.5] text-[#6a6a6a]">
            Si riempie con la modalità Focus: ogni chiamata vale punti e ogni giorno con l’obiettivo raggiunto allunga la serie.
          </span>
          <Link
            href="/focus"
            className={`mt-1.5 inline-flex h-12 items-center gap-2 rounded-full bg-[#3b3fb0] px-[22px] text-[15px] font-semibold text-white no-underline transition-colors duration-150 hover:bg-[#32359a] ${FOCUS}`}
          >
            <Icon paths={TARGET_ICON} size={20} />
            Inizia con Focus
          </Link>
        </div>
      ) : (
        scored.length > 0 && (
          <div key={data.monday} className="feed-in grid grid-cols-3 items-end gap-4 max-sm:grid-cols-1">
            {[1, 0, 2].map((i) => {
              const r = rows[i]
              if (!r) return <div key={i} />
              const p = person(r.userId)
              const first = i === 0
              return (
                <div
                  key={r.userId}
                  className={`flex flex-col items-center gap-2 rounded-[24px] text-center ${
                    first ? "bg-[#fffaf0] px-4 pt-6 pb-7 shadow-[inset_0_0_0_1px_#f1dfae] max-sm:order-first" : "bg-[#f7f7f7] px-4 pt-5 pb-[22px]"
                  }`}
                >
                  {first && (
                    <span className="text-[#b8901a]">
                      <Icon paths={CROWN} size={24} />
                    </span>
                  )}
                  <span className="relative flex rounded-full" style={{ boxShadow: `0 0 0 3px #ffffff, 0 0 0 ${first ? "5px #b8901a" : "4px #e3e3e3"}`, marginTop: christmas ? (first ? 22 : 10) : undefined }}>
                    <SalesAvatar person={p} size={first ? 72 : 56} />
                    <SantaHat size={first ? 72 : 56} />
                  </span>
                  <span className="text-[16px] font-bold text-[#111111]">{p.name}</span>
                  <span className="text-[13px] text-[#6a6a6a]">
                    {formatPoints(r.points)} punti, {r.appts} {r.appts === 1 ? "appuntamento" : "appuntamenti"}
                  </span>
                  <span
                    className="mt-1 font-bold tracking-[-0.5px]"
                    style={{ fontSize: first ? 28 : 22, color: first ? "#b8901a" : "#8a8a8a" }}
                  >
                    {i + 1}°
                  </span>
                </div>
              )
            })}
          </div>
        )
      )}

      <div key={`t${data.monday}`} className="feed-in overflow-hidden rounded-[24px] shadow-[inset_0_0_0_1px_#dddddd]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-[14px]">
            <thead>
              <tr className="text-left text-[12px] font-semibold tracking-[0.4px] text-[#6a6a6a] uppercase">
                <th className="w-10 pt-4 pr-3 pb-3 pl-6 font-semibold">#</th>
                <th className="px-3 pt-4 pb-3 font-semibold">Venditore</th>
                <th className="px-3 pt-4 pb-3 font-semibold">Appuntamenti</th>
                <th className="px-3 pt-4 pb-3 font-semibold">Giorni completati</th>
                <th className="px-3 pt-4 pb-3 text-right font-semibold">Punti</th>
                <th className="pt-4 pr-6 pb-3 pl-3 text-right font-semibold">Rispetto a prima</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const p = person(r.userId)
                const goal = data.targets[r.userId]?.week ?? 1
                const trend = trendOf(r.userId, rows, before)
                const doneDays = r.days.filter(Boolean).length
                return (
                  <tr key={r.userId} className="border-t border-[#efefef] transition-colors duration-150 hover:bg-[#fafafa]">
                    <td className="py-3.5 pr-3 pl-6 font-semibold tabular-nums" style={{ color: empty ? "#cfcfcf" : i === 0 && r.points > 0 ? "#b8901a" : "#a3a3a3" }}>
                      {i + 1}
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="flex items-center gap-2.5">
                        <span className="relative flex shrink-0">
                          <SalesAvatar person={p} size={32} />
                          <SantaHat size={32} />
                        </span>
                        <span className="font-semibold text-[#111111]">{p.name}</span>
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="flex items-center gap-2.5">
                        <span className="min-w-11 font-semibold text-[#111111] tabular-nums">
                          {r.appts} / {goal}
                        </span>
                        <span className="h-1.5 w-[110px] overflow-hidden rounded-full bg-[#eeeeee]">
                          <span className="block h-full rounded-full bg-[#3b3fb0]" style={{ width: `${Math.min(100, Math.round((r.appts / goal) * 100))}%` }} />
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <span role="img" aria-label={`${doneDays} giorni completati su 5`} className="flex items-center gap-[5px]">
                        {r.days.map((d, j) => (
                          <span
                            key={j}
                            className="size-3.5 rounded-full"
                            style={
                              d
                                ? { background: "linear-gradient(135deg, #ff9500, #e0301e)" }
                                : data.current && j > todayIndex
                                  ? { boxShadow: "inset 0 0 0 1.5px #e3e3e3" }
                                  : { background: "#eeeeee" }
                            }
                          />
                        ))}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-bold text-[#111111] tabular-nums">
                      {r.points !== 0 ? (
                        formatPoints(r.points)
                      ) : (
                        <span className="text-[13px] font-medium whitespace-nowrap text-[#8a8a8a]">Sta a fa le ninne 💤</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-6 pl-3 text-right">
                      {trend === null || empty ? (
                        <span className="text-[13px] font-semibold text-[#a3a3a3]">—</span>
                      ) : (
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                            trend > 0 ? "bg-[#e3f5ea] text-[#1f7a45]" : trend < 0 ? "bg-[#fdecea] text-[#b3261e]" : "bg-[#f2f2f2] text-[#6a6a6a]"
                          }`}
                        >
                          {trend > 0 ? `▲ ${trend}` : trend < 0 ? `▼ ${-trend}` : "Stabile"}
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="m-0 text-center text-[13px] text-[#8a8a8a]">
        Un giorno è completato quando si raggiunge l’obiettivo di appuntamenti del Calcolatore.
      </p>
    </div>
  )
}
