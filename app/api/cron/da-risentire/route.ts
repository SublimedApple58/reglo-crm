import { NextResponse } from "next/server"
import { and, eq, inArray, isNotNull, lte } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { activities, autoscuole, users } from "@/lib/db/schema"
import { stageChangeText } from "@/lib/constants"
import { wallFromInstant } from "@/lib/rome-time"
import { groupIdsOf, visibleSede } from "@/lib/groups"

export const dynamic = "force-dynamic"

// Cron giornaliero (Vercel Cron, vercel.json): quando arriva il mese scelto, le autoscuole in
// «Da risentire più avanti» tornano in «Da richiamare». La prova invece non scade più da sola:
// alla fine il venditore sceglie «Contratto inviato» o «Non chiuso».
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 401 })
  }

  // recontact_at è la mezzanotte italiana scritta come UTC: si confronta con oggi in Italia
  const today = new Date(`${wallFromInstant(new Date()).slice(0, 10)}T00:00:00.000Z`)
  const due = await db
    .select({ id: autoscuole.id, assignedTo: autoscuole.assignedTo })
    .from(autoscuole)
    .where(and(eq(autoscuole.stageId, "da_risentire"), isNotNull(autoscuole.recontactAt), lte(autoscuole.recontactAt, today), visibleSede))

  if (due.length === 0) return NextResponse.json({ moved: 0 })

  // Chi firma la voce dello storico: il venditore assegnato o, in mancanza, un admin
  const [fallbackAdmin] = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.role, ["admin", "both"]))
    .limit(1)

  for (const a of due) {
    await db
      .update(autoscuole)
      .set({ stageId: "da_richiamare", recontactAt: null })
      // Sedi unite: si sposta tutto il gruppo, la voce di storico va sulla principale
      .where(and(inArray(autoscuole.id, await groupIdsOf(a.id)), eq(autoscuole.stageId, "da_risentire")))
    const actor = a.assignedTo ?? fallbackAdmin?.id
    if (actor) {
      await db.insert(activities).values({
        autoscuolaId: a.id,
        userId: actor,
        type: "stage_change",
        title: "Passaggio automatico a Da richiamare",
        body: `${stageChangeText("da_risentire", "da_richiamare")}\nÈ arrivato il mese di ricontatto.`,
        source: "automatico",
      })
    }
  }

  revalidatePath("/pipeline")
  return NextResponse.json({ moved: due.length, ids: due.map((a) => a.id) })
}
