"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession, signOut } from "next-auth/react"
import {
  Kanban,
  Map,
  BarChart3,
  Calendar,
  CheckSquare,
  ArrowLeftRight,
  User,
  MoreHorizontal,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react"
import { getPipelineCounts } from "@/lib/actions/autoscuole"
import { getAdminStats } from "@/lib/actions/data"
import { getGoogleTasks } from "@/lib/actions/calendar"

// Cookie letto lato server in app/(dashboard)/layout.tsx: la sidebar nasce già
// aperta o chiusa, senza sfarfallio al caricamento.
export const SIDEBAR_COOKIE = "crm_sidebar"

type NavItem = {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  badgeKey?: keyof BadgeCounts
  /** Voce visibile ma non cliccabile, senza pagina collegata. */
  disabled?: boolean
  note?: string
}

const navItems: NavItem[] = [
  { label: "Pipeline", href: "/pipeline", icon: Kanban, badgeKey: "pipeline" },
  { label: "Mappa territorio", href: "/pipeline/mappa", icon: Map },
  { label: "Metriche", href: "/commissioni", icon: BarChart3, disabled: true, note: "Coming soon" },
  { label: "Calendario", href: "/calendario", icon: Calendar },
  { label: "Attività", href: "/attivita", icon: CheckSquare, badgeKey: "pendingTasks" },
  { label: "Profilo", href: "/profilo", icon: User },
]

const adminItems: NavItem[] = [
  { label: "Assegnazioni", href: "/admin/assegnazioni", icon: ArrowLeftRight, badgeKey: "unassigned" },
]

type BadgeCounts = {
  pipeline: number
  unassigned: number
  pendingTasks: number
}

export function AppSidebar({ defaultCollapsed = false }: { defaultCollapsed?: boolean }) {
  const pathname = usePathname()
  const { data: session } = useSession()
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [badges, setBadges] = useState<BadgeCounts>({ pipeline: 0, unassigned: 0, pendingTasks: 0 })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const menuRef = useRef<HTMLDivElement>(null)

  const role = (session?.user as Record<string, unknown>)?.role as string | undefined
  const showAdmin = role === "admin" || role === "both"
  const userName = session?.user?.name ?? "Sales"
  const territory = (session?.user as Record<string, unknown>)?.territory as string ?? ""
  const avatar = (session?.user as Record<string, unknown>)?.avatar as string | undefined

  // Load badge counts
  useEffect(() => {
    async function loadBadges() {
      try {
        const [counts, stats, tasks] = await Promise.all([getPipelineCounts(), getAdminStats(), getGoogleTasks()])
        const total = counts.reduce((sum, c) => sum + c.count, 0)
        const pendingTasks = tasks.filter((t) => t.status === "needsAction").length
        setBadges({ pipeline: total, unassigned: stats.unassigned, pendingTasks })
      } catch {
        // ignore
      }
    }
    loadBadges()
  }, [pathname]) // reload on navigation

  // Close menu on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])


  function toggleCollapsed(next: boolean) {
    setCollapsed(next)
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "closed" : "open"}; path=/; max-age=31536000; samesite=lax`
  }

  // Attiva solo la voce con l'href più lungo che matcha il pathname
  // (così /pipeline/mappa non accende anche «Pipeline»).
  function matchesPath(href: string) {
    return pathname === href || pathname.startsWith(href + "/")
  }

  function isActive(href: string) {
    if (!matchesPath(href)) return false
    return ![...navItems, ...adminItems].some(
      (item) => item.href.length > href.length && matchesPath(item.href)
    )
  }

  function getBadgeValue(key: keyof BadgeCounts) {
    return badges[key] || 0
  }

  return (
    <>
      {/* Barra mobile: sotto md la sidebar diventa un cassetto */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-12 items-center gap-2 border-b border-border-1 bg-bg px-2 md:hidden">
        <button
          type="button"
          aria-label="Apri il menu"
          onClick={() => setMobileOpen(true)}
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[10px] text-ink-900 transition-colors duration-150 hover:bg-surface-2"
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="text-[15px] font-semibold tracking-tight text-ink-900">REGLO</span>
      </div>
      <div
        aria-hidden
        onClick={() => setMobileOpen(false)}
        className={`fixed inset-0 z-40 bg-black/30 transition-opacity duration-200 md:hidden ${mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[248px] shrink-0 overflow-hidden border-r border-border-1 bg-bg transition-[width,translate] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] md:relative md:z-auto md:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "md:w-[52px]" : "md:w-[248px]"}`}
      >
        {/* Da chiusa (solo desktop) resta la striscia con il pulsante per riaprirla */}
        <button
          type="button"
          aria-label="Apri la barra laterale"
          title="Apri la barra laterale"
          onClick={() => toggleCollapsed(false)}
          className={`absolute top-[10px] left-[8px] z-10 hidden h-9 w-9 cursor-pointer items-center justify-center rounded-[10px] text-ink-600 transition-[opacity,visibility,background-color,color] duration-200 hover:bg-surface-2 hover:text-ink-900 md:flex ${collapsed ? "visible opacity-100" : "invisible opacity-0"}`}
        >
          <PanelLeftOpen className="h-[18px] w-[18px]" />
        </button>

        <div
          className={`flex h-full w-[248px] flex-col transition-[opacity,visibility] duration-200 ${collapsed ? "md:invisible md:opacity-0" : ""}`}
        >
        {/* Intestazione: solo il pulsante che chiude la colonna */}
        <div className="flex h-14 shrink-0 items-center justify-end px-2">
          <button
            type="button"
            aria-label="Chiudi il menu"
            onClick={() => setMobileOpen(false)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[10px] text-ink-900 transition-colors duration-150 hover:bg-surface-2 md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Chiudi la barra laterale"
            title="Chiudi la barra laterale"
            onClick={() => toggleCollapsed(true)}
            className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-[10px] text-ink-600 transition-colors duration-150 hover:bg-surface-2 hover:text-ink-900 md:flex"
          >
            <PanelLeftClose className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 pb-3">
          {navItems.map((item) => (
            <NavRow
              key={item.label}
              item={item}
              onNavigate={() => setMobileOpen(false)}
              isActive={isActive(item.href)}
              badgeValue={item.badgeKey ? getBadgeValue(item.badgeKey) : undefined}
              badgeDot={false}
            />
          ))}

          {/* Admin section */}
          {showAdmin && (
            <div className="mt-4">
              <div className="mb-1 px-2.5 py-1 text-[10.5px] font-semibold tracking-[0.5px] text-ink-400 uppercase">
                Admin
              </div>
              {adminItems.map((item) => (
                <NavRow
                  key={item.href}
                  item={item}
                  onNavigate={() => setMobileOpen(false)}
                  isActive={isActive(item.href)}
                  badgeValue={item.badgeKey ? getBadgeValue(item.badgeKey) : undefined}
                />
              ))}
            </div>
          )}
        </nav>

        {/* User card */}
        <div className="relative flex items-center gap-2.5 border-t border-border-1 px-4 py-3" ref={menuRef}>
          {avatar ? (
            <img src={avatar} alt="" className="h-8 w-8 rounded-full object-cover" />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
              {userName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-ink-900">{userName}</div>
            <div className="truncate text-[11px] text-ink-400">{territory}</div>
          </div>
          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex h-6 w-6 items-center justify-center rounded-md text-ink-400 hover:bg-surface-2 hover:text-ink-600"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {userMenuOpen && (
            <div className="absolute bottom-full left-3 z-50 mb-2 w-[180px] rounded-[10px] border border-border-1 bg-surface py-1 shadow-lg">
              <Link
                href="/profilo"
                onClick={() => setUserMenuOpen(false)}
                className="flex w-full items-center gap-2 px-3 py-2 text-[12.5px] text-ink-700 hover:bg-surface-2"
              >
                <User className="h-3.5 w-3.5" />
                Profilo
              </Link>
              <div className="my-1 h-px bg-border-1" />
              <button
                onClick={() => signOut({ callbackUrl: "/sign-in" })}
                className="flex w-full items-center gap-2 px-3 py-2 text-[12.5px] text-red-500 hover:bg-red-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          )}
        </div>
        </div>
      </aside>

    </>
  )
}

function NavRow({
  item,
  isActive,
  badgeValue,
  badgeDot,
  onNavigate,
}: {
  item: NavItem
  isActive: boolean
  badgeValue?: number
  badgeDot?: boolean
  onNavigate?: () => void
}) {
  const Icon = item.icon
  const paddingLeft = 10

  if (item.disabled) {
    return (
      <div
        aria-disabled="true"
        className="flex cursor-default items-center gap-2 rounded-[999px] py-[7px] pr-[10px] text-[13px] font-medium text-[#a8a8a8] select-none"
        style={{ paddingLeft }}
      >
        <Icon className="h-[16px] w-[16px] shrink-0" />
        <span className="flex-1">{item.label}</span>
        {item.note && (
          <span className="rounded-[5px] border border-border-1 px-[5px] py-px text-[10px] leading-[14px] font-medium whitespace-nowrap text-ink-400">
            {item.note}
          </span>
        )}
      </div>
    )
  }

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className="flex items-center gap-2 rounded-[999px] py-[7px] pr-[10px] text-[13px] font-medium transition-colors"
      style={{
        paddingLeft,
        color: isActive ? "#1a1a2e" : "#33334d",
        backgroundColor: isActive ? "#eeeef4" : "transparent",
        fontWeight: isActive ? 600 : 500,
      }}
    >
      <Icon className="h-[16px] w-[16px] shrink-0" />
      <span className="flex-1">{item.label}</span>
      {badgeValue !== undefined && badgeValue > 0 && (
        badgeDot ? (
          <span className="h-2 w-2 rounded-full bg-red-500" />
        ) : (
          <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-surface-2 px-1 font-mono text-[10px] text-ink-400">
            {badgeValue}
          </span>
        )
      )}
    </Link>
  )
}

