"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, UserPlus, Users } from "lucide-react";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { TenantCard } from "@/components/tenants/TenantCard";
import { useTenantActionModals } from "@/components/tenants/useTenantActionModals";
import { EmptyState } from "@/components/ui/primitives";
import { getCurrentMonth } from "@/lib/format";
import { fetchWithOfflineCache } from "@/lib/offline-cache";
import type { TenantDTO } from "@/lib/types";

export default function TenantsPage() {
  const [billingMonth, setBillingMonth] = useState(getCurrentMonth);
  const [status, setStatus] = useState("all");
  const [plotId, setPlotId] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [search, setSearch] = useState("");

  const [tenants, setTenants] = useState<TenantDTO[]>([]);
  const [plots, setPlots] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ month: billingMonth, status });
    if (plotId) params.set("plotId", plotId);
    if (paymentStatus !== "all") params.set("paymentStatus", paymentStatus);
    if (search.trim()) params.set("search", search.trim());
    const qs = params.toString();
    try {
      const res = await fetchWithOfflineCache<{
        tenants: TenantDTO[];
        plots: Array<{ id: string; name: string }>;
      }>(`/api/tenants?${qs}`, `tenants:${qs}`);
      setTenants(res.data.tenants || []);
      setPlots(res.data.plots || []);
    } finally {
      setLoading(false);
    }
  }, [billingMonth, status, plotId, paymentStatus, search]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadTenants(), search ? 200 : 0);
    return () => window.clearTimeout(t);
  }, [loadTenants, search]);

  const { actions, openAddTenant, modals } = useTenantActionModals(
    billingMonth,
    () => void loadTenants()
  );

  const tabs = [
    { id: "all", label: "All" },
    { id: "active", label: "Active" },
    { id: "notice", label: "On Notice" },
    { id: "vacated", label: "Vacated" },
  ];

  return (
    <ManagerShell
      title="Tenant Management"
      subtitle="Register tenants, manage access codes, statements, notices, and quick actions"
      headerActions={
        <button
          type="button"
          onClick={openAddTenant}
          className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-800"
        >
          <UserPlus className="h-4 w-4 text-brass-400" />
          Add Tenant
        </button>
      }
    >
      <div className="mb-4 flex items-center justify-between gap-2 md:hidden">
        <span className="text-xs font-semibold text-ink-500">
          {tenants.length} {tenants.length === 1 ? "tenant" : "tenants"}
        </span>
        <button
          type="button"
          onClick={openAddTenant}
          className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-3.5 py-2 text-xs font-semibold text-white"
        >
          <UserPlus className="h-4 w-4 text-brass-400" />
          Add Tenant
        </button>
      </div>

      {/* Status Tabs + Filters */}
      <div className="mb-5 space-y-3 rounded-2xl border border-cream-300 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-cream-100 p-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatus(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  status === tab.id
                    ? "bg-forest-900 text-white shadow-xs"
                    : "text-ink-700 hover:text-ink-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="hidden text-xs font-semibold text-ink-500 md:inline tabular-nums">
            Showing {tenants.length} {tenants.length === 1 ? "tenant" : "tenants"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, ID, unit, code..."
              className="field-input pl-9"
            />
          </div>
          <select
            value={plotId}
            onChange={(e) => setPlotId(e.target.value)}
            className="field-input"
          >
            <option value="">All Plots</option>
            {plots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            className="field-input"
          >
            <option value="all">All Payment Statuses</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="unpaid">Unpaid</option>
            <option value="overpaid">Overpaid</option>
          </select>
          <input
            type="month"
            value={billingMonth}
            onChange={(e) => setBillingMonth(e.target.value || getCurrentMonth())}
            className="field-input"
            aria-label="Billing month"
          />
        </div>
      </div>

      {loading && tenants.length === 0 ? (
        <div className="space-y-3">
          <div className="h-36 animate-pulse rounded-2xl border border-cream-200 bg-white" />
        </div>
      ) : tenants.length === 0 ? (
        <EmptyState
          icon={Users}
          title={
            status === "all" && !search && !plotId && paymentStatus === "all"
              ? "No tenants registered yet"
              : "No tenants match your selection"
          }
          description={
            status === "all" && !search && !plotId && paymentStatus === "all"
              ? "Add your first tenant with their phone number, National ID, move-in date, and assigned unit. Each tenant receives a unique access code for the Tenant Portal."
              : "Try changing the status tab, plot filter, or search term."
          }
          actions={
            <button
              type="button"
              onClick={openAddTenant}
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-800"
            >
              <UserPlus className="h-4 w-4" />
              Add Tenant
            </button>
          }
        />
      ) : (
        <div className="space-y-3.5">
          {tenants.map((tenant) => (
            <TenantCard key={tenant.id} tenant={tenant} actions={actions} />
          ))}
        </div>
      )}

      {modals}
    </ManagerShell>
  );
}
