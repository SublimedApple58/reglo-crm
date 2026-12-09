import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { backfillCallbackEvents } from "@/lib/google/callback-events"

export const dynamic = "force-dynamic"
export const maxDuration = 300

// Solo admin, dal browser (Gabriele, 9/12/2026): rimette su Google Calendar i richiami futuri già
// fissati. Senza ?esegui=1 mostra solo l'elenco. Si può rilanciare senza creare doppioni.
export async function GET(request: Request) {
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role
  if (!session?.user || (role !== "admin" && role !== "both")) {
    return NextResponse.json({ error: "Solo per gli admin" }, { status: 403 })
  }
  const run = new URL(request.url).searchParams.get("esegui") === "1"
  const rows = await backfillCallbackEvents(run)
  return NextResponse.json(
    {
      fatto: run ? "Eventi creati su Google Calendar" : "Prova: nessun evento creato. Aggiungi ?esegui=1 all'indirizzo per crearli.",
      richiami: rows.length,
      senzaGoogle: rows.filter((r) => !r.google).length,
      elenco: rows,
    },
    { headers: { "Cache-Control": "no-store" } }
  )
}
