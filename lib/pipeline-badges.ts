// Scadenze sulle card della Pipeline (specifiche CRM Sales, sezioni 3 e 11; Main.dc.html).
// Tutto in ora italiana "YYYY-MM-DDTHH:mm".
import { callbackLateMinutes, callbackWhen, lateText } from "@/lib/callback"
import { addMinutes } from "@/lib/rome-time"

const DAYS = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"]
const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]

/** «Demo Lun 14 dic · 15:00», «Demo oggi · 15:00». */
export function demoText(demoWall: string, nowWall: string) {
  const day = demoWall.slice(0, 10)
  const d = new Date(`${day}T00:00Z`)
  const label =
    day === nowWall.slice(0, 10)
      ? "oggi"
      : day === addMinutes(`${nowWall.slice(0, 10)}T00:00`, 24 * 60).slice(0, 10)
        ? "domani"
        : `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
  return `Demo ${label} · ${demoWall.slice(11, 16)}`
}

/**
 * Follow up di conferma, 24 ore prima della demo: esiste solo se la demo è stata fissata
 * più di 24 ore prima (sezione 3). Sparisce quando la demo è iniziata.
 */
export function followUpBadge(demoWall: string, createdWall: string, nowWall: string) {
  const fu = addMinutes(demoWall, -24 * 60)
  if (createdWall.slice(0, 16) > fu.slice(0, 16)) return null
  if (callbackLateMinutes(demoWall, nowWall) > 0) return null
  if (callbackLateMinutes(fu, nowWall) > 0) return { text: "Follow up: conferma in ritardo", late: true }
  return { text: `Follow up ${callbackWhen(fu, nowWall)}`, late: false }
}

/** No show: da richiamare entro 24 ore da quando è finita in No show. */
export function noShowBadge(sinceWall: string, nowWall: string) {
  const due = addMinutes(sinceWall, 24 * 60)
  const late = callbackLateMinutes(due, nowWall)
  return late ? { text: `In ritardo di ${lateText(late)}`, late: true } : { text: `Entro 24 ore: ${callbackWhen(due, nowWall)}`, late: false }
}
