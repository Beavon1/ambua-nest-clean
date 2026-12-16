"use client";

import React, { useState } from "react";
import { useBranding, useToast } from "@/components/providers/AppProviders";
import { Modal } from "@/components/ui/primitives";
import { DEFAULT_UNIT_TYPES, POWER_TYPES, WATER_TYPES } from "@/lib/constants";
import type { PlotDTO, UnitDTO } from "@/lib/types";

export function PlotFormModal({
  open,
  onClose,
  plot,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  plot?: PlotDTO | null;
  onSaved: (saved?: PlotDTO) => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [location, setLocation] = useState("");
  const [caretakerName, setCaretakerName] = useState("");
  const [caretakerPhone, setCaretakerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [prevKey, setPrevKey] = useState("");
  const key = open ? `1:${plot?.id ?? "new"}:${plot?.updatedAt ?? ""}` : "0";
  if (key !== prevKey) {
    setPrevKey(key);
    if (open) {
      setName(plot?.name ?? "");
      setCode(plot?.code ?? "");
      setLocation(plot?.location ?? "");
      setCaretakerName(plot?.caretakerName ?? "");
      setCaretakerPhone(plot?.caretakerPhone ?? "");
      setNotes(plot?.notes ?? "");
      setError("");
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const url = plot ? `/api/plots/${plot.id}` : "/api/plots";
      const method = plot ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, code, location, caretakerName, caretakerPhone, notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save plot.");
      toast(plot ? "Plot updated." : "Plot added successfully.", "success");
      onSaved(data);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save plot.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={plot ? "Edit Plot / Building" : "Add Plot / Building"}
      subtitle="Register a property or apartment building to organize its rental units."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="field-label">Plot / Building Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter plot or apartment name"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Plot Code</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Optional code"
              className="field-input"
            />
          </div>
        </div>

        <div>
          <label className="field-label">Location / Address</label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Estate, road, town / county"
            className="field-input"
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="field-label">Caretaker Name</label>
            <input
              type="text"
              value={caretakerName}
              onChange={(e) => setCaretakerName(e.target.value)}
              placeholder="Optional"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Caretaker Phone</label>
            <input
              type="tel"
              value={caretakerPhone}
              onChange={(e) => setCaretakerPhone(e.target.value)}
              placeholder="Optional"
              className="field-input"
            />
          </div>
        </div>

        <div>
          <label className="field-label">Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional property notes"
            className="field-input"
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-cream-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-cream-300 bg-white px-4 py-2 text-sm font-semibold text-ink-700 hover:bg-cream-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
          >
            {saving ? "Saving..." : plot ? "Save Changes" : "Add Plot"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function UnitFormModal({
  open,
  onClose,
  plots,
  defaultPlotId,
  unit,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  plots: Array<{ id: string; name: string }>;
  defaultPlotId?: string;
  unit?: UnitDTO | null;
  onSaved: () => void;
}) {
  const { settings, refreshSettings } = useBranding();
  const { toast } = useToast();

  const allTypes = Array.from(
    new Set<string>([...DEFAULT_UNIT_TYPES, ...(settings.customUnitTypes || [])])
  );

  const [plotId, setPlotId] = useState("");
  const [unitNumber, setUnitNumber] = useState("");
  const [unitTypeChoice, setUnitTypeChoice] = useState<string>("One Bedroom");
  const [customUnitType, setCustomUnitType] = useState("");
  const [waterType, setWaterType] = useState<"Postpaid" | "Prepaid">("Postpaid");
  const [powerType, setPowerType] = useState<"Prepaid" | "Postpaid">("Prepaid");
  const [status, setStatus] = useState<"vacant" | "occupied">("vacant");
  const [rentAmount, setRentAmount] = useState("0");
  const [depositAmount, setDepositAmount] = useState("0");
  const [defaultWaterBill, setDefaultWaterBill] = useState("0");
  const [defaultElectricityBill, setDefaultElectricityBill] = useState("0");
  const [defaultPenaltyFee, setDefaultPenaltyFee] = useState("0");
  const [notes, setNotes] = useState("");
  const [syncActiveTenant, setSyncActiveTenant] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [prevKey, setPrevKey] = useState("");
  const key = open ? `1:${unit?.id ?? "new"}:${unit?.updatedAt ?? ""}:${defaultPlotId ?? ""}` : "0";
  if (key !== prevKey) {
    setPrevKey(key);
    if (open) {
      setPlotId(unit?.plotId || defaultPlotId || plots[0]?.id || "");
      setUnitNumber(unit?.unitNumber ?? "");
      const existingType = unit?.unitType ?? "One Bedroom";
      if (allTypes.includes(existingType)) {
        setUnitTypeChoice(existingType);
        setCustomUnitType("");
      } else {
        setUnitTypeChoice("__custom__");
        setCustomUnitType(existingType);
      }
      setWaterType(unit?.waterType ?? "Postpaid");
      setPowerType(unit?.powerType ?? "Prepaid");
      setStatus(unit?.status ?? "vacant");
      setRentAmount(unit ? String(unit.rentAmount) : "");
      setDepositAmount(unit ? String(unit.depositAmount) : "");
      setDefaultWaterBill(unit ? String(unit.defaultWaterBill) : "0");
      setDefaultElectricityBill(unit ? String(unit.defaultElectricityBill) : "0");
      setDefaultPenaltyFee(unit ? String(unit.defaultPenaltyFee) : "0");
      setNotes(unit?.notes ?? "");
      setSyncActiveTenant(Boolean(unit?.currentTenantId));
      setError("");
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const finalType =
      unitTypeChoice === "__custom__" ? customUnitType.trim() : unitTypeChoice.trim();
    if (!finalType) {
      setError("Please enter a custom unit type.");
      return;
    }
    setSaving(true);
    try {
      const url = unit ? `/api/units/${unit.id}` : "/api/units";
      const method = unit ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plotId,
          unitNumber,
          unitType: finalType,
          waterType,
          powerType,
          status,
          rentAmount: Number(rentAmount || 0),
          depositAmount: Number(depositAmount || 0),
          defaultWaterBill: Number(defaultWaterBill || 0),
          defaultElectricityBill: Number(defaultElectricityBill || 0),
          defaultPenaltyFee: Number(defaultPenaltyFee || 0),
          notes,
          syncActiveTenant: unit ? syncActiveTenant : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save unit.");
      if (unitTypeChoice === "__custom__") {
        void refreshSettings();
      }
      toast(unit ? "Unit updated." : "Unit added successfully.", "success");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save unit.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={unit ? `Edit Unit ${unit.unitNumber}` : "Add House / Unit"}
      subtitle="Configure unit type, utility metering, occupancy status, and default billing rates."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="field-label">Plot / Building *</label>
            <select
              required
              value={plotId}
              onChange={(e) => setPlotId(e.target.value)}
              className="field-input"
            >
              <option value="">Select a plot...</option>
              {plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">House / Unit Number *</label>
            <input
              type="text"
              required
              value={unitNumber}
              onChange={(e) => setUnitNumber(e.target.value)}
              placeholder="e.g. A1, Hse 4, Shop 2"
              className="field-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="field-label">Unit Type *</label>
            <select
              value={unitTypeChoice}
              onChange={(e) => setUnitTypeChoice(e.target.value)}
              className="field-input"
            >
              {allTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              <option value="__custom__">+ Custom unit type...</option>
            </select>
            {unitTypeChoice === "__custom__" && (
              <input
                type="text"
                required
                value={customUnitType}
                onChange={(e) => setCustomUnitType(e.target.value)}
                placeholder="Enter custom type (e.g. Three Bedroom, Studio)"
                className="field-input mt-2"
              />
            )}
          </div>
          <div>
            <label className="field-label">Occupancy Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as "vacant" | "occupied")}
              className="field-input"
            >
              <option value="vacant">Vacant</option>
              <option value="occupied">Occupied</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="field-label">Water Type</label>
            <select
              value={waterType}
              onChange={(e) => setWaterType(e.target.value as "Postpaid" | "Prepaid")}
              className="field-input"
            >
              {WATER_TYPES.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Power / Electricity Type</label>
            <select
              value={powerType}
              onChange={(e) => setPowerType(e.target.value as "Prepaid" | "Postpaid")}
              className="field-input"
            >
              {POWER_TYPES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
          <div>
            <label className="field-label">Monthly Rent (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={rentAmount}
              onChange={(e) => setRentAmount(e.target.value)}
              placeholder="0"
              className="field-input tabular-nums"
            />
          </div>
          <div>
            <label className="field-label">Security Deposit (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              placeholder="0"
              className="field-input tabular-nums"
            />
          </div>
          <div>
            <label className="field-label">Water Bill (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={defaultWaterBill}
              onChange={(e) => setDefaultWaterBill(e.target.value)}
              placeholder="0"
              className="field-input tabular-nums"
            />
          </div>
          <div>
            <label className="field-label">Electricity Bill (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={defaultElectricityBill}
              onChange={(e) => setDefaultElectricityBill(e.target.value)}
              placeholder="0"
              className="field-input tabular-nums"
            />
          </div>
          <div className="col-span-2 sm:col-span-2">
            <label className="field-label">Penalty Fee (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={defaultPenaltyFee}
              onChange={(e) => setDefaultPenaltyFee(e.target.value)}
              placeholder="0"
              className="field-input tabular-nums"
            />
          </div>
        </div>

        {unit?.currentTenantId && (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-forest-100 bg-forest-50 px-3.5 py-2.5 text-xs text-forest-900">
            <input
              type="checkbox"
              checked={syncActiveTenant}
              onChange={(e) => setSyncActiveTenant(e.target.checked)}
              className="h-4 w-4 rounded accent-forest-900"
            />
            <span>
              Also update current tenant (<strong>{unit.currentTenantName}</strong>)&apos;s rates
              and current-month bill
            </span>
          </label>
        )}

        <div>
          <label className="field-label">Notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional meter number or notes"
            className="field-input"
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-cream-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-cream-300 bg-white px-4 py-2 text-sm font-semibold text-ink-700 hover:bg-cream-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || plots.length === 0}
            className="rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
          >
            {saving ? "Saving..." : unit ? "Save Unit" : "Add Unit"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
