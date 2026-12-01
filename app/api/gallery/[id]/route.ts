import { NextResponse } from "next/server"
import { and, eq, isNull } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { galleryItems } from "@/lib/db/schema"
import { getFromR2 } from "@/lib/storage/r2"

// Le foto della galleria si vedono solo dopo il login (proxy.ts non controlla /api)
export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Non autorizzato" }, { status: 401 })

  const { id } = await props.params
  const [item] = await db
    .select({ imageKey: galleryItems.imageKey })
    .from(galleryItems)
    .where(and(eq(galleryItems.id, id), isNull(galleryItems.removedAt)))
  if (!item?.imageKey?.startsWith("gallery/")) return NextResponse.json({ error: "Not found" }, { status: 404 })

  try {
    const bytes = await getFromR2(item.imageKey)
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        // Solo nel browser di chi la guarda, mai nella cache condivisa; l'indirizzo cambia con la foto
        "Cache-Control": "private, max-age=86400",
      },
    })
  } catch (err) {
    console.error("Gallery image error:", err)
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }
}
