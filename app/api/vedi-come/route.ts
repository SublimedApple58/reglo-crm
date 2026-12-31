import { cookies } from "next/headers"
import { getViewAsPeople } from "@/lib/actions/view-as"
import { VIEW_COOKIE, VIEW_MAX_AGE } from "@/lib/view-as"

// «Vedi come…»: sceglie il sales da guardare (userId null = torna a sé stessi). È una route e non una server
// action perché un'action che tocca i cookie rilegge anche la pagina di partenza: ci metteva oltre 7 secondi.
export async function POST(request: Request) {
  const { userId } = (await request.json().catch(() => ({}))) as { userId?: string | null }
  const jar = await cookies()
  if (!userId) {
    jar.delete(VIEW_COOKIE)
    return Response.json({ ok: true })
  }
  const people = await getViewAsPeople()
  if (!people.some((p) => p.id === userId)) return Response.json({ error: "Non autorizzato" }, { status: 403 })
  jar.set(VIEW_COOKIE, userId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: VIEW_MAX_AGE,
  })
  return Response.json({ ok: true })
}
