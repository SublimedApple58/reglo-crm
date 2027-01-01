import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { getReport } from "@/lib/actions/report"
import { ReportClient } from "@/components/pages/admin/report-client"

// Report settimanale: ore lavorate, risultati e cose da chiarire (lib/report.ts). Solo admin.
export default async function ReportPage({ searchParams }: { searchParams: Promise<{ settimana?: string }> }) {
  const session = await auth()
  if (!session?.user) redirect("/sign-in")
  const role = (session.user as Record<string, unknown>).role
  if (role !== "admin" && role !== "both") redirect("/pipeline")

  const { settimana } = await searchParams
  const report = await getReport(settimana)
  return <ReportClient key={report.week} {...report} />
}
