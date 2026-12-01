"use server"

import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { galleryItems } from "@/lib/db/schema"
import { CAPTION_MAX, type GalleryItem, photoUrl } from "@/lib/gallery"

// Tutto il team può modificare la galleria. Le foto si caricano da /api/gallery.

async function requireUser() {
  const session = await auth()
  if (!session?.user?.id) throw new Error("Non autorizzato")
  return session.user.id
}

export async function getGallery(): Promise<GalleryItem[]> {
  await requireUser()
  const rows = await db
    .select({ id: galleryItems.id, caption: galleryItems.caption, imageKey: galleryItems.imageKey })
    .from(galleryItems)
    .where(isNull(galleryItems.removedAt))
    .orderBy(asc(galleryItems.position), asc(galleryItems.createdAt), asc(galleryItems.id))
  return rows.map((r) => ({ id: r.id, caption: r.caption, photo: photoUrl(r.id, r.imageKey) }))
}

export async function saveCaption(id: string, caption: string) {
  await requireUser()
  if (typeof caption !== "string") throw new Error("Didascalia non valida")
  await db
    .update(galleryItems)
    .set({ caption: caption.trim().slice(0, CAPTION_MAX), updatedAt: new Date() })
    .where(and(eq(galleryItems.id, id), isNull(galleryItems.removedAt)))
  revalidatePath("/galleria")
}

/** Nasconde la polaroid: riga e foto restano, e si può rimettere con restoreGalleryItem. */
export async function removeGalleryItem(id: string) {
  const userId = await requireUser()
  await db
    .update(galleryItems)
    .set({ removedAt: new Date(), removedBy: userId })
    .where(and(eq(galleryItems.id, id), isNull(galleryItems.removedAt)))
  revalidatePath("/galleria")
}

export async function restoreGalleryItem(id: string) {
  await requireUser()
  await db
    .update(galleryItems)
    .set({ removedAt: null, removedBy: null })
    .where(and(eq(galleryItems.id, id), isNotNull(galleryItems.removedAt)))
  revalidatePath("/galleria")
}

/** Nuovo ordine, in un'unica istruzione. Le polaroid aggiunte nel frattempo da altri restano in fondo. */
export async function reorderGallery(ids: string[]) {
  await requireUser()
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 1000 || ids.some((id) => typeof id !== "string")) {
    throw new Error("Ordine non valido")
  }
  const order = sql.join(
    [...new Set(ids)].map((id, i) => sql`(${id}::text, ${i + 1}::int)`),
    sql`, `
  )
  await db.execute(sql`
    UPDATE gallery_items AS g
    SET position = COALESCE(v.position, ${ids.length}::int + g.position), updated_at = now()
    FROM gallery_items AS src LEFT JOIN (VALUES ${order}) AS v(id, position) ON v.id = src.id
    WHERE g.id = src.id AND g.removed_at IS NULL
  `)
  revalidatePath("/galleria")
}
