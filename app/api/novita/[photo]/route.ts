import { NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { NOVITA_PHOTOS, type NovitaPhoto } from "@/lib/novita"
import { getFromR2 } from "@/lib/storage/r2"

// Foto del team nel popup «Novità»: solo dopo il login, come nella galleria, e solo queste quattro
export async function GET(_request: Request, props: { params: Promise<{ photo: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Non autorizzato" }, { status: 401 })

  const { photo } = await props.params
  if (!Object.hasOwn(NOVITA_PHOTOS, photo)) return NextResponse.json({ error: "Not found" }, { status: 404 })

  try {
    const bytes = await getFromR2(NOVITA_PHOTOS[photo as NovitaPhoto])
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=86400",
      },
    })
  } catch (err) {
    console.error("Novità image error:", err)
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }
}
