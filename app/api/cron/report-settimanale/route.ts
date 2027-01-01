import { NextResponse } from "next/server"
import { addDays, currentWeek } from "@/lib/availability"
import { FIRST_FULL_WEEK } from "@/lib/report"
import { closeWeek } from "@/lib/report-data"

export const dynamic = "force-dynamic"
export const maxDuration = 60

// Ogni mattina (vercel.json): chiude la settimana appena finita. Di fatto lavora il lunedì; gli altri giorni
// serve solo se lunedì è andata male. Le settimane prima di FIRST_FULL_WEEK non si chiudono: mancano i dati.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 401 })
  }
  const week = addDays(currentWeek(), -7)
  if (week < FIRST_FULL_WEEK) return NextResponse.json({ week, closed: 0 })
  return NextResponse.json({ week, closed: await closeWeek(week) })
}
