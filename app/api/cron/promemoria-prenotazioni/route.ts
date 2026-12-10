import { NextResponse } from "next/server"
import { and, eq, gte, like, lt } from "drizzle-orm"
import { db } from "@/lib/db"
import { activities, autoscuole, users } from "@/lib/db/schema"
import { addDays } from "@/lib/availability"
import { BOOKING_MARK, bookingLabel } from "@/lib/booking"
import { manageUrl } from "@/lib/booking-token"
import { sendBookingReminder } from "@/lib/email"
import { instantFromWall, wallFromInstant } from "@/lib/rome-time"

export const dynamic = "force-dynamic"

// Cron giornaliero (vercel.json, 17:00 italiane): email di promemoria per le demo prenotate online
// che si tengono domani. Le demo cancellate dal CRM (stato «cancelled») non ricevono niente.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 401 })
  }

  const tomorrow = addDays(wallFromInstant(new Date()).slice(0, 10), 1)
  const from = instantFromWall(`${tomorrow}T00:00`)
  const to = instantFromWall(`${addDays(tomorrow, 1)}T00:00`)

  const rows = await db
    .select({
      id: activities.id,
      scheduledAt: activities.scheduledAt,
      meetLink: activities.meetLink,
      body: activities.body,
      autoscuola: autoscuole.name,
      email: autoscuole.email,
      salesName: users.name,
      salesEmail: users.email,
      salesPhone: users.phone,
    })
    .from(activities)
    .innerJoin(autoscuole, eq(activities.autoscuolaId, autoscuole.id))
    .innerJoin(users, eq(activities.userId, users.id))
    .where(
      and(
        eq(activities.type, "meeting"),
        eq(activities.status, "scheduled"),
        like(activities.body, `${BOOKING_MARK} da %`),
        gte(activities.scheduledAt, from),
        lt(activities.scheduledAt, to)
      )
    )

  let sent = 0
  for (const r of rows) {
    // Email e nome scritti dal prospect nella prenotazione (prime righe dell'attività)
    const lines = (r.body ?? "").split("\n")
    const name = lines[0].slice(`${BOOKING_MARK} da `.length)
    const email = lines.find((l) => l.startsWith("Email: "))?.slice(7) ?? r.email
    if (!email || !r.scheduledAt) continue
    try {
      if (
        await sendBookingReminder({
          to: email,
          name,
          autoscuola: r.autoscuola,
          when: bookingLabel(wallFromInstant(r.scheduledAt)),
          minutes: Number(lines.find((l) => l.startsWith("Durata: "))?.match(/\d+/)?.[0] ?? 45),
          meetLink: r.meetLink,
          manageLink: manageUrl(r.id),
          sales: { name: r.salesName, email: r.salesEmail, phone: r.salesPhone },
        })
      )
        sent++
    } catch (e) {
      console.error("Promemoria non inviato", e)
    }
  }

  return NextResponse.json({ found: rows.length, sent })
}
