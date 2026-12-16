"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  ChevronDown,
  Download,
  ExternalLink,
  Eye,
  LayoutDashboard,
  Menu,
  MessageSquareWarning,
  Palette,
  ReceiptText,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useBranding, usePwa } from "@/components/providers/AppProviders";
import { BrandLogo } from "@/components/ui/primitives";
import { InstallGuideModal } from "@/components/pwa/InstallPromptBanner";
import { cn } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: "pending" | "requests";
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Overview", shortLabel: "Overview", icon: LayoutDashboard },
  { href: "/properties", label: "Plots & Units", shortLabel: "Plots", icon: Building2 },
  { href: "/tenants", label: "Tenants", shortLabel: "Tenants", icon: Users },
  {
    href: "/payments",
    label: "Payments Ledger",
    shortLabel: "Payments",
    icon: ReceiptText,
    badgeKey: "pending",
  },
  {
    href: "/requests",
    label: "Requests & Notices",
    shortLabel: "Requests",
    icon: MessageSquareWarning,
    badgeKey: "requests",
  },
  { href: "/settings", label: "Branding & Settings", shortLabel: "Settings", icon: Palette },
];

export function ManagerShell({
  title,
  subtitle,
  headerActions,
  children,
}: {
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { settings } = useBranding();
  const { isOnline, isStandalone, triggerInstall } = usePwa();
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [badges, setBadges] = useState({ pending: 0, requests: 0 });
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setViewMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    let active = true;
    const loadBadges = async () => {
      try {
        const [payRes, reqRes] = await Promise.all([
          fetch("/api/payments?status=pending", { cache: "no-store" }),
          fetch("/api/requests?status=open", { cache: "no-store" }),
        ]);
        if (!active) return;
        const payData = payRes.ok ? await payRes.json() : null;
        const reqData = reqRes.ok ? await reqRes.json() : null;
        setBadges({
          pending: payData?.counts?.pending ?? 0,
          requests: reqData?.openCount ?? 0,
        });
      } catch {
        // Ignore while offline
      }
    };
    void loadBadges();
    return () => {
      active = false;
    };
  }, [pathname]);

  const openTenantPortal = () => {
    setViewMenuOpen(false);
    setMoreOpen(false);
    try {
      window.sessionStorage.setItem("anr_from_manager", "1");
    } catch {
      // Ignore
    }
    router.push("/tenant");
  };

  const displayName = settings.tradingName || settings.agencyName || "Ambua Nest Realty";
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="app-shell-root flex min-h-screen bg-cream-100 text-ink-900">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-forest-900 text-white lg:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <BrandLogo logoUrl={settings.logoUrl} agencyName={settings.agencyName} size="md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight text-white">{displayName}</p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-emerald-200/75">
              {settings.tradingName && settings.agencyName !== settings.tradingName
                ? settings.agencyName
                : "Property & Rent System"}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const count = item.badgeKey ? badges[item.badgeKey] : 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-white/14 text-white shadow-xs ring-1 ring-white/15"
                    : "text-emerald-100/80 hover:bg-white/8 hover:text-white"
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon
                    className={cn(
                      "h-4.5 w-4.5 shrink-0",
                      active ? "text-brass-400" : "text-emerald-200/70"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {count > 0 && (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-forest-950 tabular-nums">
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/10 p-3">
          <button
            type="button"
            onClick={openTenantPortal}
            className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/6 px-3.5 py-2.5 text-xs font-semibold text-emerald-50 transition hover:bg-white/12"
          >
            <span className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-brass-400" />
              Tenant Portal (/tenant)
            </span>
            <ExternalLink className="h-3.5 w-3.5 opacity-70" />
          </button>

          {!isStandalone && (
            <button
              type="button"
              onClick={() => void triggerInstall()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brass-500/20 px-3.5 py-2 text-xs font-semibold text-brass-100 ring-1 ring-brass-400/30 transition hover:bg-brass-500/30"
            >
              <Download className="h-3.5 w-3.5" />
              Install App (PWA)
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Sticky Top Bar */}
        <header className="no-print sticky top-0 z-20 border-b border-forest-800/15 bg-forest-900 text-white lg:border-cream-300 lg:bg-white/95 lg:text-ink-900 lg:backdrop-blur">
          <div className="mx-auto flex h-15 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link href="/" className="lg:hidden">
                <BrandLogo logoUrl={settings.logoUrl} agencyName={settings.agencyName} size="sm" />
              </Link>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold sm:text-base lg:text-lg">{title}</h1>
                {subtitle && (
                  <p className="hidden truncate text-xs text-ink-500 lg:block">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Online / Offline status chip */}
              <span
                className={cn(
                  "hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex",
                  isOnline
                    ? "border-emerald-200/40 bg-emerald-500/15 text-emerald-100 lg:border-emerald-200 lg:bg-emerald-50 lg:text-emerald-800"
                    : "border-amber-300 bg-amber-100 text-amber-900"
                )}
                title={isOnline ? "Connected to database" : "Offline — using cached records"}
              >
                {isOnline ? (
                  <>
                    <Wifi className="h-3 w-3" />
                    Online
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3" />
                    Offline
                  </>
                )}
              </span>

              {/* Open View As Dropdown */}
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setViewMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 lg:border-cream-300 lg:bg-cream-50 lg:text-ink-900 lg:hover:bg-cream-200"
                  aria-expanded={viewMenuOpen}
                  aria-haspopup="menu"
                >
                  <Eye className="h-3.5 w-3.5 text-brass-400 lg:text-forest-800" />
                  <span className="whitespace-nowrap">Open View As</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-75" />
                </button>

                {viewMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-cream-300 bg-white py-1.5 text-ink-900 shadow-xl"
                  >
                    <div className="px-3 py-1 text-[10px] font-bold tracking-wider text-ink-400 uppercase">
                      Switch Workspace View
                    </div>
                    <Link
                      href="/"
                      role="menuitem"
                      onClick={() => setViewMenuOpen(false)}
                      className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-forest-900 hover:bg-forest-50"
                    >
                      <span className="flex items-center gap-2">
                        <LayoutDashboard className="h-4 w-4 text-forest-700" />
                        Manager Dashboard
                      </span>
                      <span className="rounded bg-forest-100 px-1.5 py-0.5 text-[10px] text-forest-900">
                        Active
                      </span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={openTenantPortal}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-ink-700 hover:bg-cream-100"
                    >
                      <span className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-forest-700" />
                        Tenant Page
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-ink-400" />
                    </button>
                  </div>
                )}
              </div>

              {headerActions && <div className="hidden items-center gap-2 md:flex">{headerActions}</div>}
            </div>
          </div>
          {!isOnline && (
            <div className="flex items-center justify-center gap-1.5 bg-amber-500 px-3 py-1 text-center text-[11px] font-semibold text-forest-950 sm:hidden">
              <WifiOff className="h-3 w-3" />
              Offline mode — showing cached data
            </div>
          )}
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-24 sm:px-6 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="no-print pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-cream-300 bg-white/95 backdrop-blur lg:hidden"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 items-center">
          {NAV_ITEMS.slice(0, 4).map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const count = item.badgeKey ? badges[item.badgeKey] : 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition",
                  active ? "text-forest-900" : "text-ink-500"
                )}
              >
                <span
                  className={cn(
                    "relative flex h-7 w-11 items-center justify-center rounded-full transition",
                    active ? "bg-forest-100 text-forest-900" : ""
                  )}
                >
                  <Icon className="h-4.5 w-4.5" />
                  {count > 0 && (
                    <span className="absolute -top-0.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-forest-950">
                      {count}
                    </span>
                  )}
                </span>
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cn(
              "relative flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition",
              isActive("/requests") || isActive("/settings") ? "text-forest-900" : "text-ink-500"
            )}
          >
            <span
              className={cn(
                "relative flex h-7 w-11 items-center justify-center rounded-full",
                isActive("/requests") || isActive("/settings") ? "bg-forest-100" : ""
              )}
            >
              <Menu className="h-4.5 w-4.5" />
              {badges.requests > 0 && (
                <span className="absolute -top-0.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-forest-950">
                  {badges.requests}
                </span>
              )}
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Sheet */}
      {moreOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-end bg-forest-950/50 lg:hidden">
          <div className="fixed inset-0" onClick={() => setMoreOpen(false)} />
          <div className="pb-safe relative z-10 w-full rounded-t-2xl border-t border-cream-300 bg-white p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-ink-900">More Options</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-lg p-1 text-ink-500 hover:bg-cream-100"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-1.5">
              <Link
                href="/requests"
                onClick={() => setMoreOpen(false)}
                className="flex items-center justify-between rounded-xl border border-cream-200 px-3.5 py-3 text-sm font-semibold text-ink-900 hover:bg-cream-50"
              >
                <span className="flex items-center gap-3">
                  <MessageSquareWarning className="h-4.5 w-4.5 text-forest-800" />
                  Requests &amp; Notices
                </span>
                {badges.requests > 0 && (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-forest-950">
                    {badges.requests}
                  </span>
                )}
              </Link>
              <Link
                href="/settings"
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-3 rounded-xl border border-cream-200 px-3.5 py-3 text-sm font-semibold text-ink-900 hover:bg-cream-50"
              >
                <Palette className="h-4.5 w-4.5 text-forest-800" />
                Agency Branding &amp; Settings
              </Link>
              <button
                type="button"
                onClick={openTenantPortal}
                className="flex w-full items-center justify-between rounded-xl border border-cream-200 px-3.5 py-3 text-sm font-semibold text-ink-900 hover:bg-cream-50"
              >
                <span className="flex items-center gap-3">
                  <Eye className="h-4.5 w-4.5 text-forest-800" />
                  Open View As → Tenant Page
                </span>
                <ExternalLink className="h-4 w-4 text-ink-400" />
              </button>
              {!isStandalone && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    void triggerInstall();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl bg-forest-900 px-3.5 py-3 text-sm font-semibold text-white"
                >
                  <Download className="h-4.5 w-4.5 text-brass-400" />
                  Install App
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <InstallGuideModal />
    </div>
  );
}
