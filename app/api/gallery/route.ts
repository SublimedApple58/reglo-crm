import { randomUUID } from "crypto"
import { NextResponse } from "next/server"
import { and, eq, isNull, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { galleryItems } from "@/lib/db/schema"
import { PHOTO_MAX_BYTES, photoUrl } from "@/lib/gallery"
import { uploadToR2 } from "@/lib/storage/r2"

/**
 * Carica una foto: con `id` la mette nella polaroid indicata, senza ne aggiunge una in fondo.
 * Il browser la manda già ridotta e in JPEG. Ogni foto è un file nuovo: nessuna viene sovrascritta o cancellata.
 */
export async function POST(request: Request) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: "Non autorizzato" }, { status: 401 })

  try {
    const form = await request.formData()
    const file = form.get("file")
    const id = form.get("id")
    if (!(file instanceof File)) return NextResponse.json({ error: "Foto mancante" }, { status: 400 })
    if (file.size > PHOTO_MAX_BYTES) return NextResponse.json({ error: "Foto troppo grande" }, { status: 413 })

    // Conta il contenuto, non il tipo dichiarato
    const body = Buffer.from(await file.arrayBuffer())
    if (body.length < 4 || body[0] !== 0xff || body[1] !== 0xd8 || body[2] !== 0xff) {
      return NextResponse.json({ error: "Formato non supportato" }, { status: 415 })
    }

    if (typeof id === "string" && id) {
      const [current] = await db
        .select({ id: galleryItems.id })
        .from(galleryItems)
        .where(and(eq(galleryItems.id, id), isNull(galleryItems.removedAt)))
      if (!current) return NextResponse.json({ error: "Polaroid non trovata" }, { status: 404 })
    }

    const imageKey = `gallery/${randomUUID()}.jpg`
    await uploadToR2(imageKey, body, "image/jpeg", true)

    const columns = { id: galleryItems.id, caption: galleryItems.caption }
    const [saved] =
      typeof id === "string" && id
        ? await db
            .update(galleryItems)
            .set({ imageKey, updatedAt: new Date() })
            .where(and(eq(galleryItems.id, id), isNull(galleryItems.removedAt)))
            .returning(columns)
        : await db
            .insert(galleryItems)
            .values({
              id: `g_${randomUUID()}`,
              imageKey,
              position: sql`(SELECT COALESCE(MAX(position), 0) + 1 FROM gallery_items)`,
              createdBy: session.user.id,
            })
            .returning(columns)
    if (!saved) return NextResponse.json({ error: "Polaroid non trovata" }, { status: 404 })

    revalidatePath("/galleria")
    return NextResponse.json({ item: { ...saved, photo: photoUrl(saved.id, imageKey) } })
  } catch (err) {
    console.error("Gallery upload error:", err)
    return NextResponse.json({ error: "Caricamento non riuscito" }, { status: 500 })
  }
}
