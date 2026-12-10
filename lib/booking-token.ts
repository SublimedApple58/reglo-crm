import { createHmac, timingSafeEqual } from "node:crypto"
import { CRM_URL } from "@/lib/crm-url"

// Link personale di una demo prenotata online (/prenota/demo/<token>): id dell'attività firmato con AUTH_SECRET.

function secret() {
  const s = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!s) throw new Error("AUTH_SECRET mancante")
  return s
}

function sign(id: number) {
  return createHmac("sha256", secret()).update(`demo:${id}`).digest("base64url").slice(0, 22)
}

export function demoToken(activityId: number) {
  return `${activityId.toString(36)}-${sign(activityId)}`
}

export const manageUrl = (activityId: number) => `${CRM_URL}/prenota/demo/${demoToken(activityId)}`

export function demoIdOf(token: string): number | null {
  const m = /^([0-9a-z]{1,10})-([A-Za-z0-9_-]{22})$/.exec(token ?? "")
  if (!m) return null
  const id = parseInt(m[1], 36)
  if (!Number.isSafeInteger(id) || id <= 0) return null
  const a = Buffer.from(m[2])
  const b = Buffer.from(sign(id))
  return a.length === b.length && timingSafeEqual(a, b) ? id : null
}

