"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  MapPin,
  MessageSquareWarning,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Search,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { PlotFormModal, UnitFormModal } from "@/components/modals/PlotUnitModals";
import { useBranding } from "@/components/providers/AppProviders";
import { InstallPromptBanner } from "@/components/pwa/InstallPromptBanner";
import { TenantCard } from "@/components/tenants/TenantCard";
import { useTenantActionModals } from "@/components/tenants/useTenantActionModals";
import { BrandLogo, EmptyState } from "@/components/ui/primitives";
import { DEFAULT_UNIT_TYPES, POWER_TYPES, WATER_TYPES } from "@/lib/constants";
import {
  formatBillingMonth,
  formatKsh,
  formatOrdinal,
  getCurrentMonth,
  getMonthOptions,
  shiftMonth,
} from "@/lib/format";
import { fetchWithOfflineCache } from "@/lib/offline-cache";
import type { DashboardResponseDTO, RentPaymentStatus } from "@/lib/types";

const EMPTY_DASHBOARD = (month: string): DashboardResponseDTO => ({
  billingMonth: month,
  kpis: {
    totalPlots: 0,
    totalUnits: 0,
    activeUnits: 0,
    vacantUnits: 0,
    totalTenants: 0,
    billedTenants: 0,
    expected: 0,
    collected: 0,
    balanceDue: 0,
    totalCredit: 0,
    overdueTenants: 0,
    totalAllTimeCollected: 0,
    collectionRate: 0,
    pendingPaymentsCount: 0,
    openRequestsCount: 0,
    statusBreakdown: { paid: 0, partial: 0, unpaid: 0, overpaid: 0, total: 0 },
  },
  plots: [],
  availableUnitTypes: [...DEFAULT_UNIT_TYPES],
  tenants: [],
  recentPayments: [],
  defaultDueDay: 5,
});

export default function DashboardPage() {
  const { settings } = useBranding();
  const [billingMonth, setBillingMonth] = useState(getCurrentMonth);
  const [plotId, setPlotId] = useState("");
  const [unitType, setUnitType] = useState("all");
  const [waterType, setWaterType] = useState("all");
  const [powerType, setPowerType] = useState("all");
  const [search, setSearch] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"" | RentPaymentStatus>("");

  const [data, setData] = useState<DashboardResponseDTO>(() => EMPTY_DASHBOARD(getCurrentMonth()));
  const [loading, setLoading] = useState(true);
  const [fromCache, setFromCache] = useState(false);
  const [error, setError] = useState("");

  const [plotModalOpen, setPlotModalOpen] = useState(false);
  const [unitModalOpen, setUnitModalOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ month: billingMonth });
    if (plotId) params.set("plotId", plotId);
    if (unitType !== "all") params.set("unitType", unitType);
    if (waterType !== "all") params.set("waterType", waterType);
    if (powerType !== "all") params.set("powerType", powerType);
    if (search.trim()) params.set("search", search.trim());
    if (paymentStatus) params.set("paymentStatus", paymentStatus);

    const qs = params.toString();
    try {
      const res = await fetchWithOfflineCache<DashboardResponseDTO>(
        `/api/dashboard?${qs}`,
        `dashboard:${qs}`
      );
      setData(res.data);
      setFromCache(res.fromCache);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, [billingMonth, plotId, unitType, waterType, powerType, search, paymentStatus]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDashboard();
    }, search ? 200 : 0);
    return () => window.clearTimeout(timer);
  }, [loadDashboard, search]);

  const { actions, openAddTenant, openRecordPayment, modals } = useTenantActionModals(
    billingMonth,
    () => void loadDashboard()
  );

  const hasFilters = Boolean(
    plotId ||
      unitType !== "all" ||
      waterType !== "all" ||
      powerType !== "all" ||
      search.trim() ||
      paymentStatus
  );

  const resetFilters = () => {
    setPlotId("");
    setUnitType("all");
    setWaterType("all");
    setPowerType("all");
    setSearch("");
    setPaymentStatus("");
  };

  const [selectedYear, selectedMonthNum] = billingMonth.split("-");
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 7 }, (_, i) => String(currentYear - 3 + i));
  const monthOptions = getMonthOptions();

  const k = data.kpis;
  const sb = k.statusBreakdown;
  const pct = (count: number) => (sb.total > 0 ? (count / sb.total) * 100 : 0);

  const statusSegments: Array<{
    key: RentPaymentStatus;
    label: string;
    count: number;
    color: string;
    chip: string;
  }> = [
    {
      key: "paid",
      label: "Paid",
      count: sb.paid,
      color: "bg-emerald-600",
      chip: "text-emerald-800 bg-emerald-50 border-emerald-200",
    },
    {
      key: "partial",
      label: "Partial",
      count: sb.partial,
      color: "bg-amber-500",
      chip: "text-amber-800 bg-amber-50 border-amber-200",
    },
    {
      key: "unpaid",
      label: "Unpaid",
      count: sb.unpaid,
      color: "bg-red-600",
      chip: "text-red-800 bg-red-50 border-red-200",
    },
    {
      key: "overpaid",
      label: "Overpaid",
      count: sb.overpaid,
      color: "bg-sky-600",
      chip: "text-sky-800 bg-sky-50 border-sky-200",
    },
  ];

  return (
    <ManagerShell
      title="Manager Dashboard"
      subtitle={`Overview & rent collection • ${formatBillingMonth(billingMonth)}`}
      headerActions={
        <button
          type="button"
          onClick={openRecordPayment}
          className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-forest-800"
        >
          <Banknote className="h-4 w-4 text-brass-400" />
          Record Payment
        </button>
      }
    >
      <InstallPromptBanner />

      {/* Editable Agency Header Banner */}
      <section className="relative mb-5 overflow-hidden rounded-2xl border border-forest-800/20 bg-forest-900 text-white shadow-sm">
        {settings.bannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={settings.bannerUrl}
            alt={`${settings.agencyName} cover`}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}
        <div
          className={`absolute inset-0 ${
            settings.bannerUrl
              ? "bg-gradient-to-r from-forest-950/92 via-forest-900/78 to-forest-950/55"
              : "bg-gradient-to-br from-forest-950 via-forest-900 to-forest-800"
          }`}
        />

        <div className="relative z-10 flex flex-col justify-between gap-4 p-5 sm:p-6 md:flex-row md:items-end">
          <div className="flex items-start gap-3.5 sm:items-center">
            <BrandLogo
              logoUrl={settings.logoUrl}
              agencyName={settings.agencyName}
              size="xl"
              className="shadow-md ring-2 ring-white/25"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight text-white sm:text-2xl">
                  {settings.agencyName}
                </h2>
                {settings.tradingName && (
                  <span className="rounded-full border border-brass-400/40 bg-brass-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-brass-100">
                    {settings.tradingName}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-100/85">
                {settings.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-brass-400" />
                    {settings.address}
                  </span>
                )}
                {settings.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-brass-400" />
                    {settings.phone}
                  </span>
                )}
                {settings.paymentAccountNumber && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                    <CreditCard className="h-3.5 w-3.5 text-brass-400" />
                    {settings.paymentChannelLabel}: {settings.paymentAccountNumber}
                    {settings.paymentAccountName ? ` (${settings.paymentAccountName})` : ""}
                  </span>
                )}
                {!settings.address && !settings.phone && !settings.paymentAccountNumber && (
                  <span className="text-emerald-100/75">
                    {k.totalPlots} {k.totalPlots === 1 ? "plot" : "plots"} • {k.activeUnits} active{" "}
                    {k.activeUnits === 1 ? "unit" : "units"} • {k.totalTenants}{" "}
                    {k.totalTenants === 1 ? "tenant" : "tenants"}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPlotModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-forest-900 shadow-xs transition hover:bg-cream-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Plot
            </button>
            <button
              type="button"
              onClick={openAddTenant}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brass-500 px-3 py-2 text-xs font-bold text-forest-950 shadow-xs transition hover:bg-brass-400"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Tenant
            </button>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
            >
              <Palette className="h-3.5 w-3.5" />
              Edit Branding
            </Link>
          </div>
        </div>
      </section>

      {/* Pending Approvals / Requests Notification Strip (only when > 0) */}
      {(k.pendingPaymentsCount > 0 || k.openRequestsCount > 0) && (
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {k.pendingPaymentsCount > 0 && (
            <Link
              href="/payments?status=pending"
              className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 transition hover:bg-amber-100/80"
            >
              <span className="flex items-center gap-2.5 font-semibold">
                <Clock className="h-4.5 w-4.5 text-amber-600" />
                {k.pendingPaymentsCount} tenant payment{" "}
                {k.pendingPaymentsCount === 1 ? "confirmation awaits" : "confirmations await"}{" "}
                approval
              </span>
              <span className="text-xs font-bold underline">Review →</span>
            </Link>
          )}
          {k.openRequestsCount > 0 && (
            <Link
              href="/requests"
              className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950 transition hover:bg-sky-100/80"
            >
              <span className="flex items-center gap-2.5 font-semibold">
                <MessageSquareWarning className="h-4.5 w-4.5 text-sky-600" />
                {k.openRequestsCount} open maintenance{" "}
                {k.openRequestsCount === 1 ? "issue / notice" : "issues / notices"}
              </span>
              <span className="text-xs font-bold underline">View →</span>
            </Link>
          )}
        </div>
      )}

      {fromCache && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
          Showing offline cached snapshot. Changes will sync when your connection returns.
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Overview KPIs (6 cards) */}
      <section aria-label="Key performance indicators" className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-cream-300 bg-white p-4">
          <div className="flex items-center justify-between text-ink-500">
            <span className="text-xs font-semibold">Active Units</span>
            <Building2 className="h-4 w-4 text-forest-700" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-ink-900 tabular-nums">{k.activeUnits}</p>
          <p className="mt-1 truncate text-[11px] text-ink-500 tabular-nums">
            {k.totalPlots} {k.totalPlots === 1 ? "plot" : "plots"} • {k.vacantUnits} vacant
          </p>
        </div>

        <div className="rounded-2xl border border-cream-300 bg-white p-4">
          <div className="flex items-center justify-between text-ink-500">
            <span className="text-xs font-semibold">Expected</span>
            <Wallet className="h-4 w-4 text-forest-700" />
          </div>
          <p className="mt-2 truncate text-xl font-extrabold text-ink-900 tabular-nums sm:text-2xl">
            {formatKsh(k.expected)}
          </p>
          <p className="mt-1 truncate text-[11px] text-ink-500 tabular-nums">
            Rent + bills • {k.totalTenants} {k.totalTenants === 1 ? "tenant" : "tenants"}
          </p>
        </div>

        <div className="rounded-2xl border border-cream-300 bg-white p-4">
          <div className="flex items-center justify-between text-ink-500">
            <span className="text-xs font-semibold">Collected</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 truncate text-xl font-extrabold text-emerald-700 tabular-nums sm:text-2xl">
            {formatKsh(k.collected)}
          </p>
          <p className="mt-1 truncate text-[11px] text-ink-500 tabular-nums">
            {k.collectionRate}% of expected
          </p>
        </div>

        <div className="rounded-2xl border border-cream-300 bg-white p-4">
          <div className="flex items-center justify-between text-ink-500">
            <span className="text-xs font-semibold">Balance Due</span>
            <AlertCircle className="h-4 w-4 text-red-600" />
          </div>
          <p
            className={`mt-2 truncate text-xl font-extrabold tabular-nums sm:text-2xl ${
              k.balanceDue > 0 ? "text-red-700" : "text-ink-900"
            }`}
          >
            {formatKsh(k.balanceDue)}
          </p>
          <p className="mt-1 truncate text-[11px] text-ink-500 tabular-nums">
            {k.totalCredit > 0 ? `Credit: ${formatKsh(k.totalCredit)}` : "Unpaid this month"}
          </p>
        </div>

        <div className="rounded-2xl border border-cream-300 bg-white p-4">
          <div className="flex items-center justify-between text-ink-500">
            <span className="text-xs font-semibold">Overdue Tenants</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p
            className={`mt-2 text-2xl font-extrabold tabular-nums ${
              k.overdueTenants > 0 ? "text-red-700" : "text-ink-900"
            }`}
          >
            {k.overdueTenants}
          </p>
          <p className="mt-1 truncate text-[11px] text-ink-500">
            Due day: {formatOrdinal(settings.defaultDueDay || data.defaultDueDay || 5)}
          </p>
        </div>

        <div className="rounded-2xl border border-forest-800/15 bg-forest-900 p-4 text-white">
          <div className="flex items-center justify-between text-emerald-200">
            <span className="text-xs font-semibold">All-Time Collected</span>
            <TrendingUp className="h-4 w-4 text-brass-400" />
          </div>
          <p className="mt-2 truncate text-xl font-extrabold text-white tabular-nums sm:text-2xl">
            {formatKsh(k.totalAllTimeCollected)}
          </p>
          <p className="mt-1 truncate text-[11px] text-emerald-200/80">All approved payments</p>
        </div>
      </section>

      {/* Visual Rent Status Breakdown Bar */}
      <section className="mb-5 rounded-2xl border border-cream-300 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-ink-900">Rent Status Breakdown</h3>
            <p className="text-xs text-ink-500">
              {formatBillingMonth(billingMonth)} • {sb.total} billed{" "}
              {sb.total === 1 ? "tenant" : "tenants"}
              {paymentStatus ? ` (filtered: ${paymentStatus})` : ""}
            </p>
          </div>
          {paymentStatus && (
            <button
              type="button"
              onClick={() => setPaymentStatus("")}
              className="text-xs font-semibold text-forest-800 underline"
            >
              Show all statuses
            </button>
          )}
        </div>

        <div className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-cream-200">
          {sb.total > 0 &&
            statusSegments.map((seg) =>
              seg.count > 0 ? (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => setPaymentStatus((cur) => (cur === seg.key ? "" : seg.key))}
                  style={{ width: `${pct(seg.count)}%` }}
                  className={`${seg.color} h-full transition-all hover:opacity-85`}
                  title={`${seg.label}: ${seg.count} (${Math.round(pct(seg.count))}%)`}
                  aria-label={`Filter by ${seg.label}`}
                />
              ) : null
            )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {statusSegments.map((seg) => {
            const active = paymentStatus === seg.key;
            return (
              <button
                key={seg.key}
                type="button"
                onClick={() => setPaymentStatus((cur) => (cur === seg.key ? "" : seg.key))}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                  active
                    ? "border-forest-900 bg-forest-50 ring-1 ring-forest-900"
                    : "border-cream-200 bg-cream-50/70 hover:bg-cream-100"
                }`}
              >
                <span className="flex items-center gap-2 font-semibold text-ink-800">
                  <span className={`h-2.5 w-2.5 rounded-full ${seg.color}`} />
                  {seg.label}
                </span>
                <span className="font-bold text-ink-900 tabular-nums">
                  {seg.count}{" "}
                  <span className="font-normal text-ink-400">
                    ({Math.round(pct(seg.count))}%)
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filters Bar */}
      <section className="mb-5 rounded-2xl border border-cream-300 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {/* Billing Month & Year */}
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="field-label">Billing Month &amp; Year</label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBillingMonth((m) => shiftMonth(m, -1))}
                className="rounded-lg border border-cream-300 bg-cream-50 p-2 text-ink-700 hover:bg-cream-200"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                aria-label="Billing month"
                value={selectedMonthNum}
                onChange={(e) => setBillingMonth(`${selectedYear}-${e.target.value}`)}
                className="field-input flex-1"
              >
                {monthOptions.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Billing year"
                value={selectedYear}
                onChange={(e) => setBillingMonth(`${e.target.value}-${selectedMonthNum}`)}
                className="field-input w-24"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setBillingMonth((m) => shiftMonth(m, 1))}
                className="rounded-lg border border-cream-300 bg-cream-50 p-2 text-ink-700 hover:bg-cream-200"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div>
            <label className="field-label">Plot / Building</label>
            <select
              value={plotId}
              onChange={(e) => setPlotId(e.target.value)}
              className="field-input"
            >
              <option value="">All Plots</option>
              {data.plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Unit Type</label>
            <select
              value={unitType}
              onChange={(e) => setUnitType(e.target.value)}
              className="field-input"
            >
              <option value="all">All Unit Types</option>
              {data.availableUnitTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Water Type</label>
            <select
              value={waterType}
              onChange={(e) => setWaterType(e.target.value)}
              className="field-input"
            >
              <option value="all">All Water</option>
              {WATER_TYPES.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Power Type</label>
            <select
              value={powerType}
              onChange={(e) => setPowerType(e.target.value)}
              className="field-input"
            >
              <option value="all">All Power</option>
              {POWER_TYPES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by house/unit number, tenant name, phone, or access code..."
              className="field-input pl-9"
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cream-300 bg-cream-50 px-3 py-2 text-xs font-semibold text-ink-700 hover:bg-cream-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          )}
        </div>
      </section>

      {/* Tenant Rent Roll / Empty State */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-ink-900">
            Tenant Rent Roll — {formatBillingMonth(billingMonth)}
          </h3>
          <div className="flex items-center gap-2">
            {data.plots.length > 0 && (
              <button
                type="button"
                onClick={() => setUnitModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-cream-300 bg-white px-3 py-1.5 text-xs font-semibold text-ink-800 hover:bg-cream-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Unit
              </button>
            )}
            <button
              type="button"
              onClick={openRecordPayment}
              className="inline-flex items-center gap-1 rounded-xl border border-forest-200 bg-forest-50 px-3 py-1.5 text-xs font-semibold text-forest-900 hover:bg-forest-100 md:hidden"
            >
              <Banknote className="h-3.5 w-3.5" />
              Record Payment
            </button>
          </div>
        </div>

        {loading && data.tenants.length === 0 ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-2xl border border-cream-200 bg-white"
              />
            ))}
          </div>
        ) : data.tenants.length > 0 ? (
          <div className="space-y-3.5">
            {data.tenants.map((tenant) => (
              <TenantCard key={tenant.id} tenant={tenant} actions={actions} />
            ))}
          </div>
        ) : hasFilters ? (
          <EmptyState
            icon={Search}
            title="No tenants match these filters"
            description="Try adjusting your plot, unit type, utility type, billing month, or search query."
            actions={
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl bg-forest-900 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-800"
              >
                Clear All Filters
              </button>
            }
          />
        ) : data.plots.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="Your portfolio is empty — ready to set up"
            description="Start by adding your first plot or apartment building, create its rental units, and register your tenants. All records are saved in PostgreSQL and cached offline."
            actions={
              <>
                <button
                  type="button"
                  onClick={() => setPlotModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-800"
                >
                  <Plus className="h-4 w-4" />
                  Add Your First Plot
                </button>
                <button
                  type="button"
                  onClick={openAddTenant}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cream-300 bg-white px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-cream-100"
                >
                  <UserPlus className="h-4 w-4" />
                  Add Tenant
                </button>
              </>
            }
          />
        ) : (
          <EmptyState
            icon={Users}
            title={`No active tenants billed for ${formatBillingMonth(billingMonth)}`}
            description="Add units to your plots and assign tenants to begin tracking rent, utilities, and M-Pesa payments."
            actions={
              <>
                <button
                  type="button"
                  onClick={() => setUnitModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cream-300 bg-white px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-cream-100"
                >
                  <Plus className="h-4 w-4" />
                  Add Unit
                </button>
                <button
                  type="button"
                  onClick={openAddTenant}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-800"
                >
                  <UserPlus className="h-4 w-4" />
                  Add Tenant
                </button>
              </>
            }
          />
        )}
      </section>

      <PlotFormModal
        open={plotModalOpen}
        onClose={() => setPlotModalOpen(false)}
        onSaved={() => void loadDashboard()}
      />
      <UnitFormModal
        open={unitModalOpen}
        onClose={() => setUnitModalOpen(false)}
        plots={data.plots}
        onSaved={() => void loadDashboard()}
      />
      {modals}
    </ManagerShell>
  );
}
