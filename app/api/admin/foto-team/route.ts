import { NextResponse } from "next/server"
import { eq, inArray } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { users } from "@/lib/db/schema"

export const dynamic = "force-dynamic"

// Una tantum (Gabriele, 11/12/2026): foto nuove di Daniel, Gabriele Torta e Aurora, in public/team/.
// Solo admin. Senza ?esegui=1 mostra chi verrebbe cambiato; con ?esegui=1 aggiorna users.avatar.
// Da togliere dopo l'uso.
const PHOTOS: Record<string, string> = {
  "Daniel Di Marcantonio": "/team/daniel.jpg?v=1",
  "Gabriele Torta": "/team/gabriele-torta.jpg?v=1",
  "Aurora Montefiore": "/team/aurora.jpg?v=1",
}

export async function GET(request: Request) {
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role
  if (!session?.user || (role !== "admin" && role !== "both")) {
    return NextResponse.json({ error: "Solo per gli admin" }, { status: 403 })
  }
  const run = new URL(request.url).searchParams.get("esegui") === "1"
  const rows = await db
    .select({ id: users.id, name: users.name, avatar: users.avatar })
    .from(users)
    .where(inArray(users.name, Object.keys(PHOTOS)))
  if (run) {
    for (const r of rows) await db.update(users).set({ avatar: PHOTOS[r.name] }).where(eq(users.id, r.id))
  }
  return NextResponse.json(
    {
      fatto: run ? "Foto aggiornate" : "Prova: niente cambiato. Aggiungi ?esegui=1 per aggiornare.",
      trovati: rows.map((r) => ({ nome: r.name, prima: r.avatar, dopo: PHOTOS[r.name] })),
      nonTrovati: Object.keys(PHOTOS).filter((n) => !rows.some((r) => r.name === n)),
    },
    { headers: { "Cache-Control": "no-store" } }
  )
}
