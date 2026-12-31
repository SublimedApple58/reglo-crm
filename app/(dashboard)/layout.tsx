import { Providers } from "@/components/providers"
import { cookies } from "next/headers"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { Snow } from "@/components/snow"
import { ViewAsBar } from "@/components/view-as-bar"
import { getViewAsPeople } from "@/lib/actions/view-as"
import { shouldShowNovita } from "@/lib/actions/novita"

// Stesso nome usato da AppSidebar quando salva lo stato aperto/chiuso.
const SIDEBAR_COOKIE = "crm_sidebar"

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [cookieStore, showNews, viewAsPeople] = await Promise.all([cookies(), shouldShowNovita(), getViewAsPeople()])
  const sidebarCollapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "closed"

  return (
    <Providers>
      <div className="flex h-screen overflow-hidden">
        <AppSidebar defaultCollapsed={sidebarCollapsed} showNews={showNews} viewAsPeople={viewAsPeople} />
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto pt-12 md:pt-0">
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
      <ViewAsBar />
      <Snow />
    </Providers>
  )
}
