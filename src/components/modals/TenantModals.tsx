"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, MessageCircle, MessageSquare, Printer, RefreshCw } from "lucide-react";
import { useBranding, useToast } from "@/components/providers/AppProviders";
import { Modal } from "@/components/ui/primitives";
import {
  buildFullPaymentReceiptMessage,
  buildSmsHref,
  buildWhatsAppHref,
  formatBillingMonth,
  formatKsh,
  getTodayDate,
} from "@/lib/format";
import type { PaymentDTO, TenantDTO, UnitDTO } from "@/lib/types";

export function TenantFormModal({
  open,
  onClose,
  tenant,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  tenant?: TenantDTO | null;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [plots, setPlots] = useState<Array<{ id: string; name: string }>>([]);
  const [units, setUnits] = useState<UnitDTO[]>([]);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [moveInDate, setMoveInDate] = useState(getTodayDate());
  const [plotId, setPlotId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [rentAmount, setRentAmount] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [depositPaid, setDepositPaid] = useState("0");
  const [waterRate, setWaterRate] = useState("0");
  const [electricityRate, setElectricityRate] = useState("0");
  const [penaltyRate, setPenaltyRate] = useState("0");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [notes, setNotes] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [prevKey, setPrevKey] = useState("");
  const key = open ? `1:${tenant?.id ?? "new"}:${tenant?.updatedAt ?? ""}` : "0";
  if (key !== prevKey) {
    setPrevKey(key);
    if (open) {
      setFullName(tenant?.fullName ?? "");
      setPhone(tenant?.phone ?? "");
      setEmail(tenant?.email ?? "");
      setNationalId(tenant?.nationalId ?? "");
      setMoveInDate(tenant?.moveInDate ?? getTodayDate());
      setPlotId(tenant?.plotId ?? "");
      setUnitId(tenant?.unitId ?? "");
      setRentAmount(tenant ? String(tenant.rentAmount) : "");
      setDepositAmount(tenant ? String(tenant.depositAmount) : "");
      setDepositPaid(tenant ? String(tenant.depositPaid) : "0");
      setWaterRate(tenant ? String(tenant.waterRate) : "0");
      setElectricityRate(tenant ? String(tenant.electricityRate) : "0");
      setPenaltyRate(tenant ? String(tenant.penaltyRate) : "0");
      setEmergencyContact(tenant?.emergencyContact ?? "");
      setNotes(tenant?.notes ?? "");
      setAccessCode(tenant?.accessCode ?? "");
      setError("");
    }
  }

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([
      fetch("/api/plots", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { plots: [] })),
      fetch("/api/units", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { units: [] })),
    ])
      .then(([pData, uData]) => {
        if (!active) return;
        setPlots(pData.plots || []);
        setUnits(uData.units || []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open]);

  const availableUnits = units.filter((u) => {
    if (plotId && u.plotId !== plotId) return false;
    if (tenant?.unitId && u.id === tenant.unitId) return true;
    return !u.currentTenantId;
  });

  const handleSelectUnit = (selectedId: string) => {
    setUnitId(selectedId);
    const found = units.find((u) => u.id === selectedId);
    if (found) {
      setPlotId(found.plotId);
      setRentAmount(String(found.rentAmount));
      setDepositAmount(String(found.depositAmount));
      setWaterRate(String(found.defaultWaterBill));
      setElectricityRate(String(found.defaultElectricityBill));
      setPenaltyRate(String(found.defaultPenaltyFee));
    }
  };

  const handleRegenerateCode = async () => {
    if (!tenant) return;
    try {
      const res = await fetch(`/api/tenants/${tenant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerateAccessCode: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setAccessCode(data.accessCode);
      toast(`New access code: ${data.accessCode}`, "success");
      onSaved();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to regenerate code.", "error");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const url = tenant ? `/api/tenants/${tenant.id}` : "/api/tenants";
      const method = tenant ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone,
          email,
          nationalId,
          moveInDate,
          plotId: plotId || null,
          unitId: unitId || null,
          rentAmount: Number(rentAmount || 0),
          depositAmount: Number(depositAmount || 0),
          depositPaid: Number(depositPaid || 0),
          waterRate: Number(waterRate || 0),
          electricityRate: Number(electricityRate || 0),
          penaltyRate: Number(penaltyRate || 0),
          emergencyContact,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save tenant.");
      toast(
        tenant
          ? "Tenant updated."
          : `Tenant added! Portal Access Code: ${data.accessCode}`,
        "success"
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save tenant.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tenant ? `Edit Tenant — ${tenant.fullName}` : "Add New Tenant"}
      subtitle="Assign a plot & unit and set monthly rent and utility rates. A unique Tenant Portal access code is generated automatically."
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
            <label className="field-label">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Tenant full legal name"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Phone Number *</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="07XX XXX XXX or +254..."
              className="field-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label className="field-label">National ID / Passport</label>
            <input
              type="text"
              value={nationalId}
              onChange={(e) => setNationalId(e.target.value)}
              placeholder="ID number"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Move-in Date *</label>
            <input
              type="date"
              required
              value={moveInDate}
              onChange={(e) => setMoveInDate(e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Email (Optional)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="field-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-cream-200 bg-cream-50 p-3.5 sm:grid-cols-2">
          <div>
            <label className="field-label">Assigned Plot / Building</label>
            <select
              value={plotId}
              onChange={(e) => {
                setPlotId(e.target.value);
                setUnitId("");
              }}
              className="field-input"
            >
              <option value="">
                {plots.length === 0 ? "No plots created yet" : "Select plot..."}
              </option>
              {plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Assigned House / Unit</label>
            <select
              value={unitId}
              onChange={(e) => handleSelectUnit(e.target.value)}
              className="field-input"
            >
              <option value="">
                {availableUnits.length === 0 ? "No vacant units available" : "Select unit..."}
              </option>
              {availableUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.unitNumber} — {u.unitType} ({formatKsh(u.rentAmount)})
                  {!plotId ? ` • ${u.plotName}` : ""}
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
            <label className="field-label">Deposit Paid (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={depositPaid}
              onChange={(e) => setDepositPaid(e.target.value)}
              placeholder="0"
              className="field-input tabular-nums"
            />
          </div>
          <div>
            <label className="field-label">Water Rate / Bill (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={waterRate}
              onChange={(e) => setWaterRate(e.target.value)}
              placeholder="0"
              className="field-input tabular-nums"
            />
          </div>
          <div>
            <label className="field-label">Electricity Rate / Bill (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={electricityRate}
              onChange={(e) => setElectricityRate(e.target.value)}
              placeholder="0"
              className="field-input tabular-nums"
            />
          </div>
          <div>
            <label className="field-label">Default Penalty (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={penaltyRate}
              onChange={(e) => setPenaltyRate(e.target.value)}
              placeholder="0"
              className="field-input tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="field-label">Emergency Contact / Next of Kin</label>
            <input
              type="text"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              placeholder="Name & phone (optional)"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional lease notes"
              className="field-input"
            />
          </div>
        </div>

        {tenant && accessCode && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-100 bg-forest-50 px-3.5 py-2.5 text-xs">
            <div>
              <span className="text-ink-500">Tenant Portal Access Code: </span>
              <span className="font-mono font-bold text-forest-900">{accessCode}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleRegenerateCode()}
              className="inline-flex items-center gap-1 rounded-lg border border-forest-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-forest-900 hover:bg-forest-100"
            >
              <RefreshCw className="h-3 w-3" />
              Regenerate
            </button>
          </div>
        )}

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
            {saving ? "Saving..." : tenant ? "Save Changes" : "Add Tenant"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function MonthlyBillModal({
  open,
  onClose,
  tenant,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  tenant: TenantDTO | null;
  onSaved: () => void;
}) {
  const { settings } = useBranding();
  const { toast } = useToast();
  const [baseRent, setBaseRent] = useState("0");
  const [waterBill, setWaterBill] = useState("0");
  const [electricityBill, setElectricityBill] = useState("0");
  const [penaltyFee, setPenaltyFee] = useState("0");
  const [otherCharges, setOtherCharges] = useState("0");
  const [notes, setNotes] = useState("");
  const [updateDefaults, setUpdateDefaults] = useState(false);
  const [saving, setSaving] = useState(false);

  const [prevKey, setPrevKey] = useState("");
  const key =
    open && tenant
      ? `1:${tenant.id}:${tenant.billing.billingMonth}:${tenant.billing.totalExpected}`
      : "0";
  if (key !== prevKey) {
    setPrevKey(key);
    if (open && tenant) {
      setBaseRent(String(tenant.billing.baseRent));
      setWaterBill(String(tenant.billing.waterBill));
      setElectricityBill(String(tenant.billing.electricityBill));
      setPenaltyFee(String(tenant.billing.penaltyFee));
      setOtherCharges(String(tenant.billing.otherCharges));
      setNotes(tenant.billing.notes || "");
      setUpdateDefaults(false);
    }
  }

  if (!tenant) return null;

  const total =
    Number(baseRent || 0) +
    Number(waterBill || 0) +
    Number(electricityBill || 0) +
    Number(penaltyFee || 0) +
    Number(otherCharges || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/tenants/${tenant.id}/bill`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billingMonth: tenant.billing.billingMonth,
          baseRent: Number(baseRent || 0),
          waterBill: Number(waterBill || 0),
          electricityBill: Number(electricityBill || 0),
          penaltyFee: Number(penaltyFee || 0),
          otherCharges: Number(otherCharges || 0),
          notes,
          updateDefaults,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save bill.");
      toast(`Updated ${formatBillingMonth(tenant.billing.billingMonth)} bill.`, "success");
      onSaved();
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save bill.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Monthly Bill — ${formatBillingMonth(tenant.billing.billingMonth)}`}
      subtitle={`${tenant.fullName}${tenant.unitNumber ? ` • Unit ${tenant.unitNumber}` : ""}`}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">Base Rent (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={baseRent}
              onChange={(e) => setBaseRent(e.target.value)}
              className="field-input tabular-nums"
            />
          </div>
          <div>
            <label className="field-label">Water Bill (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={waterBill}
              onChange={(e) => setWaterBill(e.target.value)}
              className="field-input tabular-nums"
            />
          </div>
          <div>
            <label className="field-label">Electricity Bill (KSh)</label>
            <input
              type="number"
              min="0"
              step="any"
              value={electricityBill}
              onChange={(e) => setElectricityBill(e.target.value)}
              className="field-input tabular-nums"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="field-label">Penalty Fee (KSh)</label>
              {settings.latePenaltyAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setPenaltyFee(String(settings.latePenaltyAmount))}
                  className="mb-1 text-[10px] font-semibold text-forest-800 underline"
                >
                  Apply {formatKsh(settings.latePenaltyAmount)}
                </button>
              )}
            </div>
            <input
              type="number"
              min="0"
              step="any"
              value={penaltyFee}
              onChange={(e) => setPenaltyFee(e.target.value)}
              className="field-input tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="field-label">Other Charges (Garbage / Service, KSh)</label>
          <input
            type="number"
            min="0"
            step="any"
            value={otherCharges}
            onChange={(e) => setOtherCharges(e.target.value)}
            className="field-input tabular-nums"
          />
        </div>

        <div>
          <label className="field-label">Bill Note</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Water meter reading"
            className="field-input"
          />
        </div>

        <div className="flex items-center justify-between rounded-xl bg-forest-50 px-4 py-2.5 text-sm">
          <span className="font-semibold text-forest-900">Total Expected This Month</span>
          <span className="font-extrabold text-forest-900 tabular-nums">{formatKsh(total)}</span>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-700">
          <input
            type="checkbox"
            checked={updateDefaults}
            onChange={(e) => setUpdateDefaults(e.target.checked)}
            className="h-4 w-4 rounded accent-forest-900"
          />
          Also save rent/utility amounts as this tenant&apos;s ongoing monthly defaults
        </label>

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
            {saving ? "Saving..." : "Save Bill"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function VacateNoticeModal({
  open,
  onClose,
  tenant,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  tenant: TenantDTO | null;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [noticeDate, setNoticeDate] = useState(getTodayDate());
  const [expectedVacateDate, setExpectedVacateDate] = useState("");
  const [noticeReason, setNoticeReason] = useState("");
  const [saving, setSaving] = useState(false);

  const [prevKey, setPrevKey] = useState("");
  const key = open && tenant ? `1:${tenant.id}:${tenant.updatedAt}` : "0";
  if (key !== prevKey) {
    setPrevKey(key);
    if (open && tenant) {
      setNoticeDate(tenant.noticeDate || getTodayDate());
      setExpectedVacateDate(tenant.expectedVacateDate || "");
      setNoticeReason(tenant.noticeReason || "");
    }
  }

  if (!tenant) return null;

  const submitAction = async (action: "set_notice" | "cancel_notice") => {
    setSaving(true);
    try {
      const res = await fetch(`/api/tenants/${tenant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          noticeDate,
          expectedVacateDate: expectedVacateDate || null,
          noticeReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update notice.");
      toast(
        action === "set_notice" ? "Vacate notice recorded." : "Vacate notice cleared.",
        "success"
      );
      onSaved();
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to update notice.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Vacate / Notice Management"
      subtitle={`${tenant.fullName}${tenant.unitNumber ? ` • Unit ${tenant.unitNumber}` : ""}`}
      maxWidth="max-w-md"
    >
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label">Notice Given Date</label>
            <input
              type="date"
              value={noticeDate}
              onChange={(e) => setNoticeDate(e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Expected Vacate Date</label>
            <input
              type="date"
              value={expectedVacateDate}
              onChange={(e) => setExpectedVacateDate(e.target.value)}
              className="field-input"
            />
          </div>
        </div>
        <div>
          <label className="field-label">Reason / Notes</label>
          <textarea
            rows={3}
            value={noticeReason}
            onChange={(e) => setNoticeReason(e.target.value)}
            placeholder="Optional notice details or inspection notes"
            className="field-input"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cream-200 pt-3">
          {tenant.status === "notice" ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitAction("cancel_notice")}
              className="rounded-xl border border-cream-300 bg-white px-3 py-2 text-xs font-semibold text-ink-700 hover:bg-cream-100"
            >
              Cancel Notice
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-cream-300 bg-white px-3.5 py-2 text-sm font-semibold text-ink-700 hover:bg-cream-100"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitAction("set_notice")}
              className="rounded-xl bg-orange-700 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Notice"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function ReceiptMessageModal({
  open,
  onClose,
  tenant,
  latestPayment,
  onOpenPrintable,
}: {
  open: boolean;
  onClose: () => void;
  tenant: TenantDTO | null;
  latestPayment?: PaymentDTO | null;
  onOpenPrintable?: () => void;
}) {
  const { settings } = useBranding();
  const { toast } = useToast();
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  const [prevKey, setPrevKey] = useState("");
  const key =
    open && tenant
      ? `1:${tenant.id}:${tenant.billing.billingMonth}:${latestPayment?.id ?? ""}:${settings.updatedAt}`
      : "0";
  if (key !== prevKey) {
    setPrevKey(key);
    if (open && tenant) {
      setMessage(buildFullPaymentReceiptMessage(tenant, settings, latestPayment));
      setCopied(false);
    }
  }

  if (!tenant) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      toast("Receipt message copied to clipboard.", "success");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("Could not copy automatically. Please select and copy the text.", "error");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Auto-Generated Receipt Message"
      subtitle={`Ready to share with ${tenant.fullName} (${tenant.phone})`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <textarea
          rows={11}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="field-input font-mono text-xs leading-relaxed"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest-900 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-forest-800"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied!" : "Copy Message"}
          </button>
          <a
            href={buildWhatsAppHref(tenant.phone, message)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </a>
          <a
            href={buildSmsHref(tenant.phone, message)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cream-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-ink-800 hover:bg-cream-100"
          >
            <MessageSquare className="h-4 w-4" />
            SMS
          </a>
          {onOpenPrintable && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPrintable();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-forest-200 bg-forest-50 px-3.5 py-2.5 text-xs font-semibold text-forest-900 hover:bg-forest-100"
            >
              <Printer className="h-4 w-4" />
              Stamped Receipt
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
