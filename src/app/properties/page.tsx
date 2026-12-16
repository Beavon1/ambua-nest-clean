"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  DoorClosed,
  Droplets,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Zap,
} from "lucide-react";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { PlotFormModal, UnitFormModal } from "@/components/modals/PlotUnitModals";
import { useBranding, useToast } from "@/components/providers/AppProviders";
import { ConfirmDialog, EmptyState, UnitStatusBadge } from "@/components/ui/primitives";
import { DEFAULT_UNIT_TYPES, POWER_TYPES, WATER_TYPES } from "@/lib/constants";
import { formatKsh } from "@/lib/format";
import { fetchWithOfflineCache } from "@/lib/offline-cache";
import type { PlotDTO, UnitDTO } from "@/lib/types";

export default function PropertiesPage() {
  const { settings } = useBranding();
  const { toast } = useToast();

  const [plots, setPlots] = useState<PlotDTO[]>([]);
  const [units, setUnits] = useState<UnitDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPlotId, setSelectedPlotId] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [waterFilter, setWaterFilter] = useState("all");
  const [powerFilter, setPowerFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [plotModalOpen, setPlotModalOpen] = useState(false);
  const [editingPlot, setEditingPlot] = useState<PlotDTO | null>(null);
  const [deletingPlot, setDeletingPlot] = useState<PlotDTO | null>(null);

  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<UnitDTO | null>(null);
  const [deletingUnit, setDeletingUnit] = useState<UnitDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, uRes] = await Promise.all([
        fetchWithOfflineCache<{ plots: PlotDTO[] }>("/api/plots", "plots:all"),
        fetchWithOfflineCache<{ units: UnitDTO[] }>("/api/units", "units:all"),
      ]);
      setPlots(pRes.data.plots || []);
      setUnits(uRes.data.units || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load properties.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  const allUnitTypes = Array.from(
    new Set<string>([
      ...DEFAULT_UNIT_TYPES,
      ...(settings.customUnitTypes || []),
      ...units.map((u) => u.unitType),
    ])
  );

  const filteredUnits = units.filter((u) => {
    if (selectedPlotId && u.plotId !== selectedPlotId) return false;
    if (statusFilter !== "all" && u.status !== statusFilter) return false;
    if (typeFilter !== "all" && u.unitType !== typeFilter) return false;
    if (waterFilter !== "all" && u.waterType !== waterFilter) return false;
    if (powerFilter !== "all" && u.powerType !== powerFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = [u.unitNumber, u.unitType, u.plotName, u.currentTenantName ?? ""]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const occupiedCount = units.filter((u) => u.status === "occupied").length;
  const vacantCount = units.filter((u) => u.status === "vacant").length;

  const toggleUnitStatus = async (unit: UnitDTO) => {
    const next = unit.status === "occupied" ? "vacant" : "occupied";
    try {
      const res = await fetch(`/api/units/${unit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status.");
      toast(`Unit ${unit.unitNumber} marked as ${next}.`, "success");
      void loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update unit.", "error");
    }
  };

  const confirmDeletePlot = async () => {
    if (!deletingPlot) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/plots/${deletingPlot.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete plot.");
      if (selectedPlotId === deletingPlot.id) setSelectedPlotId("");
      toast(`Deleted plot "${deletingPlot.name}".`, "success");
      setDeletingPlot(null);
      void loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete plot.", "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteUnit = async () => {
    if (!deletingUnit) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/units/${deletingUnit.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete unit.");
      toast(`Deleted unit ${deletingUnit.unitNumber}.`, "success");
      setDeletingUnit(null);
      void loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete unit.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ManagerShell
      title="Plots & Units"
      subtitle="Manage buildings, houses, shops, utility metering, and occupancy"
      headerActions={
        <>
          <button
            type="button"
            onClick={() => {
              setEditingPlot(null);
              setPlotModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cream-300 bg-white px-3 py-2 text-xs font-semibold text-ink-900 hover:bg-cream-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Plot
          </button>
          <button
            type="button"
            disabled={plots.length === 0}
            onClick={() => {
              setEditingUnit(null);
              setUnitModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-800 disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Unit
          </button>
        </>
      }
    >
      {/* Mobile CTA Row */}
      <div className="mb-4 flex gap-2 md:hidden">
        <button
          type="button"
          onClick={() => {
            setEditingPlot(null);
            setPlotModalOpen(true);
          }}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-cream-300 bg-white px-3 py-2.5 text-xs font-semibold text-ink-900"
        >
          <Plus className="h-4 w-4" />
          Add Plot
        </button>
        <button
          type="button"
          disabled={plots.length === 0}
          onClick={() => {
            setEditingUnit(null);
            setUnitModalOpen(true);
          }}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest-900 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-45"
        >
          <Plus className="h-4 w-4" />
          Add Unit
        </button>
      </div>

      {/* Summary Counters */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total Plots", value: plots.length, tone: "text-ink-900" },
          { label: "Total Units", value: units.length, tone: "text-ink-900" },
          { label: "Occupied Units", value: occupiedCount, tone: "text-emerald-700" },
          { label: "Vacant Units", value: vacantCount, tone: "text-slate-700" },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-cream-300 bg-white p-4">
            <p className="text-xs font-semibold text-ink-500">{item.label}</p>
            <p className={`mt-1.5 text-2xl font-extrabold tabular-nums ${item.tone}`}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Plots Section */}
      <section className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold text-ink-900">Plots / Buildings ({plots.length})</h2>
          {selectedPlotId && (
            <button
              type="button"
              onClick={() => setSelectedPlotId("")}
              className="text-xs font-semibold text-forest-800 underline"
            >
              Show all plots
            </button>
          )}
        </div>

        {loading && plots.length === 0 ? (
          <div className="h-28 animate-pulse rounded-2xl border border-cream-200 bg-white" />
        ) : plots.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No plots or buildings yet"
            description="Create your first plot or apartment building to start adding rental units, shops, or caretaker rooms."
            actions={
              <button
                type="button"
                onClick={() => {
                  setEditingPlot(null);
                  setPlotModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-800"
              >
                <Plus className="h-4 w-4" />
                Add Your First Plot
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {plots.map((plot) => {
              const selected = selectedPlotId === plot.id;
              return (
                <div
                  key={plot.id}
                  onClick={() => setSelectedPlotId((cur) => (cur === plot.id ? "" : plot.id))}
                  className={`cursor-pointer rounded-2xl border p-4 transition ${
                    selected
                      ? "border-forest-900 bg-forest-50/70 ring-1 ring-forest-900"
                      : "border-cream-300 bg-white hover:border-forest-700/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-ink-900">{plot.name}</h3>
                        {plot.code && (
                          <span className="rounded bg-cream-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-700">
                            {plot.code}
                          </span>
                        )}
                      </div>
                      {plot.location && (
                        <p className="mt-1 flex items-center gap-1 truncate text-xs text-ink-500">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {plot.location}
                        </p>
                      )}
                      {plot.caretakerName && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-ink-500">
                          <Phone className="h-3 w-3 shrink-0" />
                          Caretaker: {plot.caretakerName}
                          {plot.caretakerPhone ? ` (${plot.caretakerPhone})` : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPlot(plot);
                          setPlotModalOpen(true);
                        }}
                        className="rounded-lg p-1.5 text-ink-500 hover:bg-cream-200 hover:text-ink-900"
                        aria-label={`Edit ${plot.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingPlot(plot)}
                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        aria-label={`Delete ${plot.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-cream-200 pt-2.5 text-xs">
                    <span className="font-semibold text-ink-700 tabular-nums">
                      {plot.totalUnits} {plot.totalUnits === 1 ? "unit" : "units"}
                    </span>
                    <span className="flex items-center gap-2 text-[11px] tabular-nums">
                      <span className="font-semibold text-emerald-700">
                        {plot.occupiedUnits} occupied
                      </span>
                      <span className="text-ink-400">•</span>
                      <span className="text-slate-600">{plot.vacantUnits} vacant</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Units Section */}
      {plots.length > 0 && (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-ink-900">
              Houses &amp; Units ({filteredUnits.length})
            </h2>
          </div>

          <div className="mb-4 grid grid-cols-1 gap-2.5 rounded-2xl border border-cream-300 bg-white p-3.5 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search unit / tenant..."
                className="field-input pl-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="field-input"
            >
              <option value="all">All Statuses</option>
              <option value="occupied">Occupied</option>
              <option value="vacant">Vacant</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="field-input"
            >
              <option value="all">All Unit Types</option>
              {allUnitTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              value={waterFilter}
              onChange={(e) => setWaterFilter(e.target.value)}
              className="field-input"
            >
              <option value="all">All Water</option>
              {WATER_TYPES.map((w) => (
                <option key={w} value={w}>
                  Water: {w}
                </option>
              ))}
            </select>
            <select
              value={powerFilter}
              onChange={(e) => setPowerFilter(e.target.value)}
              className="field-input"
            >
              <option value="all">All Power</option>
              {POWER_TYPES.map((p) => (
                <option key={p} value={p}>
                  Power: {p}
                </option>
              ))}
            </select>
          </div>

          {filteredUnits.length === 0 ? (
            <EmptyState
              icon={DoorClosed}
              title={units.length === 0 ? "No units added yet" : "No units match your filters"}
              description={
                units.length === 0
                  ? "Add houses, apartments, shops, or caretaker rooms with their rent, deposit, and utility rates."
                  : "Adjust the plot or filter selections above to view units."
              }
              actions={
                units.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUnit(null);
                      setUnitModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-800"
                  >
                    <Plus className="h-4 w-4" />
                    Add First Unit
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-cream-300 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-cream-200 bg-cream-50 text-[11px] font-bold tracking-wider text-ink-500 uppercase">
                      <th className="px-4 py-3">Unit / Plot</th>
                      <th className="px-3 py-3">Type &amp; Utilities</th>
                      <th className="px-3 py-3">Status / Tenant</th>
                      <th className="px-3 py-3 text-right">Rent</th>
                      <th className="px-3 py-3 text-right">Deposit</th>
                      <th className="px-3 py-3 text-right">Water / Power / Penalty</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-200">
                    {filteredUnits.map((u) => (
                      <tr key={u.id} className="hover:bg-cream-50/70">
                        <td className="px-4 py-3">
                          <p className="text-sm font-bold text-ink-900">{u.unitNumber}</p>
                          <p className="text-[11px] text-ink-500">{u.plotName}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-ink-800">{u.unitType}</p>
                          <p className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-500">
                            <span className="inline-flex items-center gap-0.5">
                              <Droplets className="h-3 w-3 text-sky-600" />
                              {u.waterType}
                            </span>
                            <span className="inline-flex items-center gap-0.5">
                              <Zap className="h-3 w-3 text-amber-600" />
                              {u.powerType}
                            </span>
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <UnitStatusBadge status={u.status} />
                          {u.currentTenantName && (
                            <p className="mt-1 text-[11px] font-medium text-ink-700">
                              {u.currentTenantName}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-bold text-ink-900 tabular-nums">
                          {formatKsh(u.rentAmount)}
                        </td>
                        <td className="px-3 py-3 text-right text-ink-700 tabular-nums">
                          {formatKsh(u.depositAmount)}
                        </td>
                        <td className="px-3 py-3 text-right text-[11px] text-ink-600 tabular-nums">
                          W: {formatKsh(u.defaultWaterBill)} • P:{" "}
                          {formatKsh(u.defaultElectricityBill)}
                          {u.defaultPenaltyFee > 0 ? ` • Pen: ${formatKsh(u.defaultPenaltyFee)}` : ""}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void toggleUnitStatus(u)}
                              className="rounded-lg border border-cream-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-700 hover:bg-cream-100"
                            >
                              Mark {u.status === "occupied" ? "Vacant" : "Occupied"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUnit(u);
                                setUnitModalOpen(true);
                              }}
                              className="rounded-lg border border-cream-300 p-1.5 text-ink-600 hover:bg-cream-100"
                              aria-label={`Edit unit ${u.unitNumber}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingUnit(u)}
                              className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                              aria-label={`Delete unit ${u.unitNumber}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      <PlotFormModal
        open={plotModalOpen}
        onClose={() => setPlotModalOpen(false)}
        plot={editingPlot}
        onSaved={() => void loadData()}
      />
      <UnitFormModal
        open={unitModalOpen}
        onClose={() => setUnitModalOpen(false)}
        plots={plots}
        defaultPlotId={selectedPlotId}
        unit={editingUnit}
        onSaved={() => void loadData()}
      />
      <ConfirmDialog
        open={Boolean(deletingPlot)}
        onClose={() => setDeletingPlot(null)}
        onConfirm={() => void confirmDeletePlot()}
        loading={busy}
        danger
        title="Delete Plot / Building?"
        description={
          deletingPlot
            ? `Deleting "${deletingPlot.name}" will also delete its ${deletingPlot.totalUnits} unit(s). Existing tenant records will remain unassigned.`
            : ""
        }
        confirmLabel="Delete Plot"
      />
      <ConfirmDialog
        open={Boolean(deletingUnit)}
        onClose={() => setDeletingUnit(null)}
        onConfirm={() => void confirmDeleteUnit()}
        loading={busy}
        danger
        title="Delete Unit?"
        description={
          deletingUnit
            ? `Delete Unit ${deletingUnit.unitNumber} from ${deletingUnit.plotName}?`
            : ""
        }
        confirmLabel="Delete Unit"
      />
    </ManagerShell>
  );
}
