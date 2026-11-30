import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { MetricheClient } from "@/components/pages/metriche-client"

// «Commissioni» è diventata «Metriche» (30/11/2026): finché i founder non definiscono i
// numeri la pagina mostra solo un segnaposto sfocato. Nessun dato reale viene letto né
// inviato al browser. La vecchia pagina è in components/pages/commissioni-client.tsx.
export default async function MetrichePage() {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")

  return <MetricheClient />
}
