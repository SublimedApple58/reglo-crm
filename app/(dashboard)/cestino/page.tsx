import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { CestinoClient } from "@/components/pages/cestino-client"
import { getTrash } from "@/lib/actions/autoscuole"
import { wallFromInstant, wallLabel } from "@/lib/rome-time"

export default async function CestinoPage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  const rows = await getTrash()
  return <CestinoClient rows={rows.map(({ deletedAt, ...r }) => ({ ...r, when: wallLabel(wallFromInstant(deletedAt)) }))} />
}
