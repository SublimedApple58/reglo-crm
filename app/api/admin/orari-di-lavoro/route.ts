import { NextResponse } from "next/server"
import { sql } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"

export const dynamic = "force-dynamic"

// Una tantum (Gabriele, 31/12/2026): applica drizzle/0025_orari_di_lavoro.sql (le due tabelle di
// «Quando lavoro», copiate da quelle attuali) senza psql. Solo admin. Senza ?esegui=1 dice solo se le
// tabelle ci sono; con ?esegui=1 esegue lo stesso SQL del file, che aggiunge soltanto e non fa niente se
// le tabelle esistono già. Da togliere dopo l'uso.
const MIGRATION = sql.raw(`DO $$
BEGIN
  IF to_regclass('public.work_recurring') IS NULL THEN
    CREATE TABLE public.work_recurring (
      user_id text NOT NULL REFERENCES public.users(id),
      from_week date NOT NULL CHECK (extract(isodow from from_week) = 1),
      slots integer[] NOT NULL,
      created_at timestamp DEFAULT now() NOT NULL,
      updated_at timestamp DEFAULT now() NOT NULL,
      PRIMARY KEY (user_id, from_week)
    );
    INSERT INTO public.work_recurring (user_id, from_week, slots)
      SELECT user_id, from_week, slots FROM public.availability_recurring;
  END IF;

  IF to_regclass('public.work_weeks') IS NULL THEN
    CREATE TABLE public.work_weeks (
      user_id text NOT NULL REFERENCES public.users(id),
      week date NOT NULL CHECK (extract(isodow from week) = 1),
      slots integer[] NOT NULL,
      created_at timestamp DEFAULT now() NOT NULL,
      updated_at timestamp DEFAULT now() NOT NULL,
      PRIMARY KEY (user_id, week)
    );
    INSERT INTO public.work_weeks (user_id, week, slots)
      SELECT user_id, week, slots FROM public.availability_weeks;
  END IF;
END $$;`)

async function status() {
  const result = await db.execute<{ work_recurring: string | null; work_weeks: string | null }>(
    sql`SELECT to_regclass('public.work_recurring')::text AS work_recurring, to_regclass('public.work_weeks')::text AS work_weeks`
  )
  const row = result.rows[0]
  const ready = !!row?.work_recurring && !!row?.work_weeks
  if (!ready) return { pronte: false }
  const counts = await db.execute<{ tabella: string; righe: number }>(sql`
    SELECT 'availability_recurring' AS tabella, count(*)::int AS righe FROM availability_recurring
    UNION ALL SELECT 'availability_weeks', count(*)::int FROM availability_weeks
    UNION ALL SELECT 'work_recurring', count(*)::int FROM work_recurring
    UNION ALL SELECT 'work_weeks', count(*)::int FROM work_weeks`)
  return { pronte: true, righe: Object.fromEntries(counts.rows.map((r) => [r.tabella, r.righe])) }
}

export async function GET(request: Request) {
  const session = await auth()
  const role = (session?.user as { role?: string } | undefined)?.role
  if (!session?.user || (role !== "admin" && role !== "both")) {
    return NextResponse.json({ error: "Solo per gli admin" }, { status: 403 })
  }
  const before = await status()
  if (new URL(request.url).searchParams.get("esegui") !== "1" || before.pronte) {
    return NextResponse.json({ ...before, messaggio: before.pronte ? "Tabelle già create: non serve fare niente." : "Tabelle mancanti: apri questo indirizzo con ?esegui=1 per crearle." })
  }
  await db.execute(MIGRATION)
  const after = await status()
  return NextResponse.json({ ...after, messaggio: after.pronte ? "Fatto: tabelle create e orari copiati." : "Qualcosa non è andato: tabelle ancora mancanti." })
}
