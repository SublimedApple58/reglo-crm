"use client";

import { SantaHat, SettledSnow } from "@/components/natale";
import { setSnow, useSnow } from "@/components/snow";
import { switchView } from "@/components/view-as-bar";
import { PATHS, type Person, SalesAvatar } from "@/components/sales-ui";
import { NovitaDialog } from "@/components/novita-dialog";
import { markNovitaSeen } from "@/lib/actions/novita";
import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { Menu } from "lucide-react";
import { getPipelineCounts } from "@/lib/actions/autoscuole";
import { getAdminStats } from "@/lib/actions/data";
import { getGoogleTasks } from "@/lib/actions/calendar";

// Tablet in verticale o finestra stretta: il menu parte a icone per lasciare spazio alla pagina (Surface di Aurora,
// 1/1/2027). Aprendolo lì si apre e basta: la scelta salvata resta quella dello schermo largo.
const TABLET = "(min-width: 768px) and (max-width: 1099px)";
function onTabletChange(notify: () => void) {
  const query = window.matchMedia(TABLET);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

// Cookie letto lato server in app/(dashboard)/layout.tsx: la sidebar nasce già
// aperta o chiusa, senza sfarfallio al caricamento.
export const SIDEBAR_COOKIE = "crm_sidebar";

// Chi cambia dei numeri senza cambiare pagina (es. Assegnazioni) lancia questo evento.
export const COUNTS_EVENT = "crm:counts";

// Misure, colori e icone del file di design (sidebar.dc.html), 1:1.
// Da chiusa le icone restano ancorate a sinistra, così non saltano mentre la colonna si stringe.
const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]";
const ROUND_BUTTON = `relative h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 after:absolute after:-inset-1 ${FOCUS}`;
const MENU_ITEM =
  "flex h-10 w-full cursor-pointer items-center gap-3 rounded-[12px] px-3 text-left text-[14px] font-medium transition-colors duration-150 focus-visible:bg-[#f0f0f0] focus-visible:outline-none active:bg-[#ebebeb]";

const NOTE =
  "rounded-full px-2 py-[3px] text-[11px] font-semibold tracking-[0.2px] whitespace-nowrap";
// Colori chiesti da Gabriele: blu per SOON, lime per NEW
const NOTE_COLORS = {
  SOON: "bg-[#dbeafe] text-[#1e40af]",
  NEW: "bg-[#d9f99d] text-[#3f6212]",
};

function Icon({ paths, size = 20 }: { paths: string[]; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const PANEL = [
  "M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z",
  "M9 4v16",
];
const ICONS = {
  open: [...PANEL, "M14 10l2 2l-2 2"],
  close: [...PANEL, "M16 10l-2 2l2 2"],
  x: ["M18 6l-12 12", "M6 6l12 12"],
  home: [
    "M5 12l-2 0l9 -9l9 9l-2 0",
    "M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7",
    "M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6",
  ],
  pipeline: [
    "M4 4h6",
    "M14 4h6",
    "M4 10a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2z",
    "M14 10a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2z",
  ],
  mappa: ["M3 7l6 -3l6 3l6 -3v13l-6 3l-6 -3l-6 3v-13", "M9 4v13", "M15 7v13"],
  metriche: [
    "M3 13a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z",
    "M15 9a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z",
    "M9 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z",
  ],
  calendario: [
    "M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z",
    "M16 3v4",
    "M8 3v4",
    "M4 11h16",
  ],
  disponibilita: [
    "M11.795 21h-6.795a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v4",
    "M14 18a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
    "M15 3v4",
    "M7 3v4",
    "M3 11h16",
    "M18 16.496v1.504l1 1",
  ],
  attivita: [
    "M9 11l3 3l8 -8",
    "M20 12v6a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h9",
  ],
  classifica: [
    "M8 21h8",
    "M12 17v4",
    "M7 4h10",
    "M17 4v8a5 5 0 0 1 -10 0v-8",
    "M5 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
    "M19 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
  ],
  drive: [
    "M12 10l-6 10l-3 -5l6 -10z",
    "M9 15h12l-3 5h-12",
    "M15 15l-6 -10h6l6 10z",
  ],
  calcolatore: [
    "M4 5a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z",
    "M8 8a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1v1a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1z",
    "M8 14v.01",
    "M12 14v.01",
    "M16 14v.01",
    "M8 17v.01",
    "M12 17v.01",
    "M16 17v.01",
  ],
  galleria: [
    "M15 8h.01",
    "M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12z",
    "M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5",
    "M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3",
  ],
  profilo: [
    "M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0",
    "M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2",
  ],
  disponibilitaTeam: [
    "M5 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0",
    "M3 21v-2a4 4 0 0 1 4 -4h4",
    "M14 18a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
    "M18 16.5v1.5l1 1",
  ],
  assegnazioni: ["M7 10h14l-4 -4", "M17 14h-14l4 4"],
  fatture: [
    "M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16l-3 -2l-2 2l-2 -2l-2 2l-2 -2l-3 2",
    "M9 8h6",
    "M9 12h6",
  ],
  commissioni: [
    "M9 14c0 1.657 2.686 3 6 3s6 -1.343 6 -3s-2.686 -3 -6 -3s-6 1.343 -6 3z",
    "M9 14v4c0 1.656 2.686 3 6 3s6 -1.344 6 -3v-4",
    "M3 6c0 1.072 1.144 2.062 3 2.598s4.144 .536 6 0c1.856 -.536 3 -1.526 3 -2.598c0 -1.072 -1.144 -2.062 -3 -2.598s-4.144 -.536 -6 0c-1.856 .536 -3 1.526 -3 2.598z",
    "M3 6v10c0 .888 .772 1.45 2 2",
    "M3 11c0 .888 .772 1.45 2 2",
  ],
  report: [
    "M14 3v4a1 1 0 0 0 1 1h4",
    "M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z",
    "M9 17v-5",
    "M12 17v-1",
    "M15 17v-3",
  ],
  altro: [
    "M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
    "M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
    "M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
  ],
  neve: [
    "M12 3v18",
    "M4.2 7.5l15.6 9",
    "M19.8 7.5l-15.6 9",
    "M9.5 4.5l2.5 2.5l2.5 -2.5",
    "M9.5 19.5l2.5 -2.5l2.5 2.5",
  ],
  esci: [
    "M14 8v-2a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2 -2v-2",
    "M9 12h12l-3 -3",
    "M18 15l3 -3",
  ],
};

// «3.992»: in italiano il punto delle migliaia va forzato sui numeri di quattro cifre
function formatCount(value: number) {
  return String(value).replace(/\B(?=(\d{3})+$)/g, ".");
}

type NavItem = {
  label: string;
  href: string;
  icon: string[];
  badgeKey?: keyof BadgeCounts;
  /** Voce visibile ma non cliccabile, senza pagina collegata. */
  disabled?: boolean;
  note?: keyof typeof NOTE_COLORS;
  /** Si apre in una nuova scheda (Drive condiviso del team). */
  external?: boolean;
};

// Ordine e tag delle specifiche CRM Sales, sezione 12 (Sidebar.dc.html)
const DRIVE_URL = "https://drive.google.com/drive/folders/0AO7mn34VlK4AUk9PVA";
const navItems: NavItem[] = [
  { label: "Home", href: "/", icon: ICONS.home },
  {
    label: "Pipeline",
    href: "/pipeline",
    icon: ICONS.pipeline,
    badgeKey: "pipeline",
  },
  { label: "Calendario", href: "/calendario", icon: ICONS.calendario },
  {
    label: "Attività",
    href: "/attivita",
    icon: ICONS.attivita,
    badgeKey: "pendingTasks",
  },
  {
    label: "Classifica",
    href: "/classifica",
    icon: ICONS.classifica,
  },
  { label: "Disponibilità", href: "/disponibilita", icon: ICONS.disponibilita },
  { label: "Calcolatore", href: "/calcolatore", icon: ICONS.calcolatore },
  { label: "Drive", href: DRIVE_URL, icon: ICONS.drive, external: true },
  { label: "Galleria", href: "/galleria", icon: ICONS.galleria },
  // In arrivo: grigie e non cliccabili (Gabriele, 31/12/2026)
  { label: "Fatture e contratti", href: "", icon: ICONS.fatture, disabled: true },
  { label: "Commissioni", href: "", icon: ICONS.commissioni, disabled: true },
  { label: "Metriche e KPI", href: "", icon: ICONS.metriche, disabled: true },
];

const adminItems: NavItem[] = [
  {
    label: "Assegnazioni",
    href: "/admin/assegnazioni",
    icon: ICONS.assegnazioni,
    badgeKey: "unassigned",
  },
  {
    label: "Disponibilità team",
    href: "/admin/disponibilita-team",
    icon: ICONS.disponibilitaTeam,
  },
  { label: "Report", href: "/admin/report", icon: ICONS.report },
];

type BadgeCounts = {
  pipeline: number;
  unassigned: number;
  pendingTasks: number;
};

export function AppSidebar({
  defaultCollapsed = false,
  showNews = false,
  viewAsPeople = [],
}: {
  defaultCollapsed?: boolean;
  /** Card delle novità in fondo al menu (sezione 13, oggi «Arriva Timly»): finché non si chiude con la X. */
  showNews?: boolean;
  /** I sales di «Vedi come…» (solo per Gabriele, lib/view-as.ts). */
  viewAsPeople?: Person[];
}) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [badges, setBadges] = useState<BadgeCounts>({
    pipeline: 0,
    unassigned: 0,
    pendingTasks: 0,
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [wideCollapsed, setWideCollapsed] = useState(defaultCollapsed);
  const [tabletOpen, setTabletOpen] = useState(false);
  const tablet = useSyncExternalStore(onTabletChange, () => window.matchMedia(TABLET).matches, () => false);
  const collapsed = tablet ? !tabletOpen : wideCollapsed;
  const [newsVisible, setNewsVisible] = useState(showNews);
  const [newsOpen, setNewsOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const snow = useSnow();
  const menuRef = useRef<HTMLDivElement>(null);

  const role = (session?.user as Record<string, unknown>)?.role as
    string | undefined;
  const showAdmin = role === "admin" || role === "both";
  const userName = session?.user?.name ?? "Sales";
  const avatar = (session?.user as Record<string, unknown>)?.avatar as
    string | undefined;

  // Load badge counts
  useEffect(() => {
    async function loadBadges() {
      try {
        const [counts, stats, tasks] = await Promise.all([
          getPipelineCounts(),
          getAdminStats(),
          getGoogleTasks(),
        ]);
        const total = counts.reduce((sum, c) => sum + c.count, 0);
        const pendingTasks = tasks.filter(
          (t) => t.status === "needsAction",
        ).length;
        setBadges({
          pipeline: total,
          unassigned: stats.unassigned,
          pendingTasks,
        });
      } catch {
        // ignore
      }
    }
    loadBadges();
    window.addEventListener(COUNTS_EVENT, loadBadges);
    return () => window.removeEventListener(COUNTS_EVENT, loadBadges);
  }, [pathname]); // reload on navigation

  // Close menu on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function toggleCollapsed(next: boolean) {
    setUserMenuOpen(false);
    if (tablet) {
      setTabletOpen(!next);
      return;
    }
    setWideCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "closed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  }

  // Attiva solo la voce con l'href più lungo che matcha il pathname
  // (così /pipeline/mappa non accende anche «Pipeline»).
  function matchesPath(href: string) {
    return pathname === href || pathname.startsWith(href + "/");
  }

  function isActive(href: string) {
    if (!matchesPath(href)) return false;
    return ![...navItems, ...adminItems].some(
      (item) => item.href.length > href.length && matchesPath(item.href),
    );
  }

  function getBadgeValue(key: keyof BadgeCounts) {
    return badges[key] || 0;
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
        <span className="text-[15px] font-semibold tracking-tight text-ink-900">
          REGLO
        </span>
      </div>
      <div
        aria-hidden
        onClick={() => setMobileOpen(false)}
        className={`fixed inset-0 z-40 bg-black/30 transition-opacity duration-200 md:hidden ${mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[248px] shrink-0 flex-col overflow-hidden border-r border-[#efefef] bg-white leading-[normal] text-[#222222] transition-[width,translate] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] md:relative md:z-auto md:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "md:w-[72px]" : "md:w-[248px]"}`}
      >
        {/* Intestazione: pulsante che apre/chiude la colonna (X nel cassetto mobile) */}
        <div
          className={`flex h-16 shrink-0 items-center justify-end pr-3.5 transition-[padding] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${collapsed ? "md:pr-[17.5px]" : ""}`}
        >
          <button
            type="button"
            aria-label="Chiudi il menu"
            onClick={() => setMobileOpen(false)}
            className={`${ROUND_BUTTON} flex bg-white shadow-[inset_0_0_0_1px_#dddddd] hover:bg-[#f7f7f7] active:bg-[#ebebeb] md:hidden`}
          >
            <Icon paths={ICONS.x} size={18} />
          </button>
          <button
            type="button"
            aria-label={
              collapsed ? "Apri la barra laterale" : "Chiudi la barra laterale"
            }
            title={
              collapsed ? "Apri la barra laterale" : "Chiudi la barra laterale"
            }
            onClick={() => toggleCollapsed(!collapsed)}
            className={`${ROUND_BUTTON} hidden bg-white shadow-[inset_0_0_0_1px_#dddddd] hover:bg-[#f7f7f7] active:bg-[#ebebeb] md:flex`}
          >
            <Icon paths={collapsed ? ICONS.open : ICONS.close} size={18} />
          </button>
        </div>

        <nav
          aria-label="Navigazione CRM"
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
        >
          <div className="flex flex-col gap-0.5 px-3 py-1">
            {navItems.map((item) => (
              <NavRow
                key={item.label}
                item={item}
                collapsed={collapsed}
                onNavigate={() => setMobileOpen(false)}
                isActive={isActive(item.href)}
                badgeValue={
                  item.badgeKey ? getBadgeValue(item.badgeKey) : undefined
                }
              />
            ))}
          </div>

          {/* Admin section */}
          {showAdmin && (
            <div className="flex flex-col gap-0.5 px-3 pt-6 pb-1">
              <div
                className={`px-3 pb-2 text-[12px] font-semibold tracking-[0.4px] text-[#6a6a6a] uppercase ${collapsed ? "md:mx-2 md:mb-2.5 md:h-px md:bg-[#efefef] md:p-0" : ""}`}
              >
                <span className={collapsed ? "md:sr-only" : ""}>Admin</span>
              </div>
              {adminItems.map((item) => (
                <NavRow
                  key={item.label}
                  item={item}
                  collapsed={collapsed}
                  onNavigate={() => setMobileOpen(false)}
                  isActive={isActive(item.href)}
                  badgeValue={
                    item.badgeKey ? getBadgeValue(item.badgeKey) : undefined
                  }
                />
              ))}
            </div>
          )}
        </nav>

        {newsVisible && (
          <div
            className={`shrink-0 px-3 pt-1 pb-3 ${collapsed ? "md:hidden" : ""}`}
          >
            <div className="relative">
            <div className="relative overflow-hidden rounded-[18px] bg-white shadow-[inset_0_0_0_1px_#e6e6e6,0_10px_24px_-18px_rgba(0,0,0,0.35)] transition-shadow duration-150 hover:shadow-[inset_0_0_0_1px_#cfcfcf,0_12px_28px_-16px_rgba(0,0,0,0.4)]">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setNewsOpen(true);
                }}
                aria-haspopup="dialog"
                className="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#111111]"
              >
                {/* Novità del 10/12/2026: il logo di Timly con le tre mascotte (Gabriele) */}
                <div
                  aria-hidden="true"
                  style={{ backgroundImage: "url(/novita/timly-logo.jpg)" }}
                  className="h-28 bg-[#f4f1f4] bg-cover bg-center"
                />
                <div className="flex flex-col gap-1 px-3.5 pt-3 pb-3.5">
                  <span className={`${NOTE} self-start ${NOTE_COLORS.NEW}`}>
                    NEWS
                  </span>
                  <span className="mt-1 text-[14px] leading-[1.3] font-semibold text-[#111111]">
                    Arriva Timly
                  </span>
                  <span className="text-[13px] leading-[1.4] text-[#6a6a6a]">
                    Le demo si prenotano da sole. E poi campanella e Storico.
                  </span>
                  <span className="mt-1.5 flex items-center gap-1 text-[13px] font-semibold text-[#111111]">
                    Scopri le novità
                    <Icon
                      paths={["M5 12h14", "M13 18l6 -6", "M13 6l6 6"]}
                      size={14}
                    />
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewsVisible(false);
                  // Un secondo tentativo se la rete salta; se fallisce anche quello, la card torna al prossimo accesso
                  markNovitaSeen().catch(() =>
                    markNovitaSeen().catch(() => {}),
                  );
                }}
                aria-label="Chiudi la novità"
                title="Chiudi"
                className="absolute top-2 right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[rgba(255,255,255,0.92)] text-[#222222] shadow-[0_1px_4px_rgba(0,0,0,0.15)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
              >
                <Icon paths={["M18 6l-12 12", "M6 6l12 12"]} size={14} />
              </button>
            </div>
            <SettledSnow />
            </div>
          </div>
        )}
        {newsOpen && <NovitaDialog onClose={() => setNewsOpen(false)} />}

        {/* User card */}
        <div
          ref={menuRef}
          className={`relative flex shrink-0 items-center gap-2.5 border-t border-[#efefef] p-3 transition-[padding] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${collapsed ? "md:pl-[17.5px]" : ""}`}
        >
          <div className="relative h-9 w-9 shrink-0">
            {avatar ? (
              <img
                src={avatar}
                alt=""
                className="h-9 w-9 rounded-full object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111111] text-[13px] font-semibold text-white"
              >
                {userName
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()
                  .slice(0, 2)}
              </div>
            )}
            <SantaHat size={36} />
            {/* Da chiusa i tre puntini non ci sono: al profilo si va dalla foto */}
            {collapsed && (
              <Link
                href="/profilo"
                title="Profilo"
                aria-label="Profilo"
                className={`absolute inset-0 hidden rounded-full transition-colors duration-150 after:absolute after:-inset-1 hover:bg-white/20 active:bg-white/30 md:block ${FOCUS}`}
              />
            )}
          </div>
          <div
            className={`min-w-0 flex-1 truncate text-[14px] font-semibold ${collapsed ? "md:hidden" : ""}`}
          >
            {userName}
          </div>
          <button
            type="button"
            aria-label="Menu account"
            aria-expanded={userMenuOpen}
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className={`${ROUND_BUTTON} flex text-[#6a6a6a] hover:bg-[#f7f7f7] hover:text-[#222222] active:bg-[#ebebeb] aria-expanded:bg-[#f0f0f0] aria-expanded:text-[#111111] ${collapsed ? "md:hidden" : ""}`}
          >
            <Icon paths={ICONS.altro} size={18} />
          </button>

          {userMenuOpen && (
            <div className="absolute inset-x-3 bottom-full z-50 mb-2 origin-bottom rounded-[20px] bg-white p-2 shadow-[inset_0_0_0_1px_#dddddd] duration-150 animate-in fade-in zoom-in-95">
              <Link
                href="/profilo"
                onClick={() => {
                  setUserMenuOpen(false);
                  setMobileOpen(false);
                }}
                className={`${MENU_ITEM} hover:bg-[#f0f0f0]`}
              >
                <Icon paths={ICONS.profilo} />
                Profilo
              </Link>
              <Link
                href="/cestino"
                onClick={() => {
                  setUserMenuOpen(false);
                  setMobileOpen(false);
                }}
                className={`${MENU_ITEM} hover:bg-[#f0f0f0]`}
              >
                <Icon paths={PATHS.trash} />
                Cestino
              </Link>
              {viewAsPeople.length > 0 && (
                <div
                  role="group"
                  aria-label="Vedi come"
                  className="my-1 border-y border-[#efefef] py-1"
                >
                  <div className="px-3 pt-1.5 pb-1 text-[13px] text-[#6a6a6a]">
                    Vedi come
                  </div>
                  {viewAsPeople.map((p) => {
                    const on =
                      !!session?.user?.viewerId && session.user.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={on}
                        disabled={switching}
                        onClick={() => {
                          setSwitching(true);
                          switchView(on ? null : p.id).catch(() =>
                            setSwitching(false),
                          );
                        }}
                        className={`${MENU_ITEM} hover:bg-[#f0f0f0] disabled:opacity-50`}
                      >
                        <SalesAvatar person={p} size={24} />
                        <span className="min-w-0 flex-1 truncate">{p.name}</span>
                        {on && <Icon paths={["M5 12l5 5l10 -10"]} size={18} />}
                      </button>
                    );
                  })}
                </div>
              )}
              {snow.season && (
                <button
                  type="button"
                  onClick={() => {
                    setSnow(!snow.on);
                    setUserMenuOpen(false);
                  }}
                  className={`${MENU_ITEM} hover:bg-[#f0f0f0]`}
                >
                  <Icon paths={ICONS.neve} />
                  {snow.on ? "Spegni la neve" : "Accendi la neve"}
                </button>
              )}
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/sign-in" })}
                className={`${MENU_ITEM} text-[#c11a1a] hover:bg-[#fde8e8]`}
              >
                <Icon paths={ICONS.esci} />
                Logout
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

function NavRow({
  item,
  collapsed,
  isActive,
  badgeValue,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  isActive: boolean;
  badgeValue?: number;
  onNavigate?: () => void;
}) {
  // Sotto md il cassetto è sempre esteso: lo stato «chiusa» vale solo da md in su
  const row = `flex h-10 shrink-0 items-center gap-3 rounded-[12px] px-3 text-[14px] transition-[height,background-color,color] duration-150 ${collapsed ? "md:ml-[1.5px] md:h-11 md:w-11" : ""}`;
  const hideCollapsed = collapsed ? "md:hidden" : "";

  if (item.disabled) {
    return (
      <div
        title={`${item.label}, in arrivo`}
        aria-disabled="true"
        className={`${row} cursor-default font-medium text-[#a3a3a3] select-none`}
      >
        <Icon paths={item.icon} />
        <span className={`flex-1 whitespace-nowrap ${hideCollapsed}`}>
          {item.label}
        </span>
        {item.note && (
          <span
            className={`${NOTE} ${NOTE_COLORS[item.note]} ${hideCollapsed}`}
          >
            {item.note}
          </span>
        )}
      </div>
    );
  }

  if (item.external) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        title={`${item.label} condiviso (si apre in una nuova scheda)`}
        aria-label={
          collapsed ? `${item.label}, si apre in una nuova scheda` : undefined
        }
        onClick={onNavigate}
        className={`${row} font-medium text-[#222222] no-underline hover:bg-[#f7f7f7] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#111111] active:bg-[#ebebeb]`}
      >
        <Icon paths={item.icon} />
        <span className={`flex-1 whitespace-nowrap ${hideCollapsed}`}>
          {item.label}
        </span>
        <span className={`flex shrink-0 text-[#a3a3a3] ${hideCollapsed}`}>
          <Icon paths={["M17 7l-10 10", "M8 7l9 0l0 9"]} size={14} />
        </span>
      </a>
    );
  }

  return (
    <Link
      href={item.href}
      title={item.label}
      aria-label={collapsed ? item.label : undefined}
      aria-current={isActive ? "page" : undefined}
      onClick={onNavigate}
      className={`${row} focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#111111] active:bg-[#ebebeb] ${isActive ? "bg-[#f0f0f0] font-semibold text-[#111111]" : "font-medium text-[#222222] hover:bg-[#f7f7f7]"}`}
    >
      <Icon paths={item.icon} />
      <span className={`flex-1 whitespace-nowrap ${hideCollapsed}`}>
        {item.label}
      </span>
      {badgeValue !== undefined && badgeValue > 0 && (
        <span
          className={`text-[12px] font-medium text-[#6a6a6a] ${hideCollapsed}`}
        >
          {formatCount(badgeValue)}
        </span>
      )}
      {item.note && (
        <span className={`${NOTE} ${NOTE_COLORS[item.note]} ${hideCollapsed}`}>
          {item.note}
        </span>
      )}
    </Link>
  );
}
