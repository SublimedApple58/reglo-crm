import authConfig from "@/lib/auth.config"
import NextAuth from "next-auth"

const { auth } = NextAuth(authConfig)

export async function proxy(request: Request) {
  const session = await auth()
  const { pathname } = new URL(request.url)

  const isSignIn = pathname.startsWith("/sign-in")
  const isApi = pathname.startsWith("/api")
  // Prenotazione online: pagine pubbliche, per i prospect (lib/booking.ts)
  const isPublic = pathname === "/prenota" || pathname.startsWith("/prenota/")
  const isStatic = pathname.startsWith("/_next") || pathname.includes(".")

  if (isStatic || isApi || isPublic) return

  if (!session?.user && !isSignIn) {
    return Response.redirect(new URL("/sign-in", request.url))
  }

  if (session?.user && isSignIn) {
    return Response.redirect(new URL("/", request.url))
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}
