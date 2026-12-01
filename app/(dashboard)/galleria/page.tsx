import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { getGallery } from "@/lib/actions/gallery"
import { GalleriaClient } from "@/components/pages/galleria-client"

export default async function GalleriaPage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  return <GalleriaClient items={await getGallery()} />
}
