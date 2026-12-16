"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";
import { useToast } from "@/components/providers/AppProviders";
import { Modal } from "@/components/ui/primitives";
import { PAYMENT_METHODS } from "@/lib/constants";
import { formatKsh, getCurrentMonth, getTodayDate, normalizePhone } from "@/lib/format";
import { parsePaymentSms } from "@/lib/sms-parser";
import type { PaymentDTO, TenantDTO } from "@/lib/types";

export function PaymentFormModal({
  open,
  onClose,
  preselectedTenant,
  defaultBillingMonth,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  preselectedTenant?: TenantDTO | null;
  defaultBillingMonth?: string;
  onSaved: (payment: PaymentDTO) => void;
}) {
  const { toast } = useToast();
  const [tenants, setTenants] = useState<TenantDTO[]>([]);
  const [rawSms, setRawSms] = useState("");
  const [parseNote, setParseNote] = useState("");

  const [tenantId, setTenantId] = useState("");
  const [billingMonth, setBillingMonth] = useState(defaultBillingMonth || getCurrentMonth());
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<string>("M-Pesa");
  const [transactionCode, setTransactionCode] = useState("");
  const [senderName, setSenderName] = useState("");
  const [paymentDate, setPaymentDate] = useState(getTodayDate());
  const [notes, setNotes] = useState("");

  const [dupWarning, setDupWarning] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [prevKey, setPrevKey] = useState("");
  const currentKey = open ? `1:${preselectedTenant?.id ?? ""}:${defaultBillingMonth ?? ""}` : "0";
  if (currentKey !== prevKey) {
    setPrevKey(currentKey);
    if (open) {
      const month =
        defaultBillingMonth || preselectedTenant?.billing.billingMonth || getCurrentMonth();
      setRawSms("");
      setParseNote("");
      setTenantId(preselectedTenant?.id ?? "");
      setBillingMonth(month);
      setAmount(
        preselectedTenant && preselectedTenant.billing.balanceDue > 0
          ? String(preselectedTenant.billing.balanceDue)
          : ""
      );
      setPaymentMethod("M-Pesa");
      setTransactionCode("");
      setSenderName(preselectedTenant?.fullName ?? "");
      setPaymentDate(getTodayDate());
      setNotes("");
      setDupWarning("");
      setError("");
    }
  }

  useEffect(() => {
    if (!open) return;
    const month = defaultBillingMonth || preselectedTenant?.billing.billingMonth || getCurrentMonth();
    let active = true;
    fetch(`/api/tenants?status=all&month=${encodeURIComponent(month)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { tenants: [] }))
      .then((d) => {
        if (active) setTenants(d.tenants || []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open, preselectedTenant, defaultBillingMonth]);

  // Live duplicate transaction code check
  useEffect(() => {
    if (!open) return;
    const code = transactionCode.trim().toUpperCase();
    if (code.length < 4) {
      const clearTimer = window.setTimeout(() => setDupWarning(""), 0);
      return () => window.clearTimeout(clearTimer);
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/payments?checkCode=${encodeURIComponent(code)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.exists && data.payment) {
          setDupWarning(
            `Duplicate! "${code}" is already recorded (${data.payment.receiptRef}, ${data.payment.paymentDate}).`
          );
        } else {
          setDupWarning("");
        }
      } catch {
        // Ignore offline
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [open, transactionCode]);

  const applySmsExtraction = (smsText: string) => {
    const parsed = parsePaymentSms(smsText);
    if (parsed.confidence === "none") {
      setParseNote("Could not detect M-Pesa/Bank fields automatically. Please fill them below.");
      return;
    }
    const extracted: string[] = [];
    if (parsed.transactionCode) {
      setTransactionCode(parsed.transactionCode);
      extracted.push(`Code: ${parsed.transactionCode}`);
    }
    if (parsed.amount !== null) {
      setAmount(String(parsed.amount));
      extracted.push(`Amount: ${formatKsh(parsed.amount)}`);
    }
    if (parsed.senderName) {
      setSenderName(parsed.senderName);
      extracted.push(`Sender: ${parsed.senderName}`);
    }
    if (parsed.paymentDate) {
      setPaymentDate(parsed.paymentDate);
      extracted.push(`Date: ${parsed.paymentDate}`);
    }
    setPaymentMethod(parsed.paymentMethod);

    // Try auto-matching tenant if none selected yet
    if (!tenantId && tenants.length > 0) {
      let matched: TenantDTO | undefined;
      if (parsed.senderPhone) {
        const norm = normalizePhone(parsed.senderPhone);
        matched = tenants.find((t) => t.phoneNormalized === norm);
      }
      if (!matched && parsed.accountHint) {
        const hint = parsed.accountHint.toLowerCase();
        matched = tenants.find((t) => t.unitNumber && t.unitNumber.toLowerCase() === hint);
      }
      if (!matched && parsed.senderName) {
        const sn = parsed.senderName.toLowerCase();
        matched = tenants.find((t) => t.fullName.toLowerCase() === sn);
      }
      if (matched) {
        setTenantId(matched.id);
        extracted.push(`Matched: ${matched.fullName}`);
      }
    }

    setParseNote(`Auto-filled — ${extracted.join(" • ")}`);
  };

  const handleTenantChange = (id: string) => {
    setTenantId(id);
    const found = tenants.find((t) => t.id === id);
    if (found) {
      if (!senderName) setSenderName(found.fullName);
      if (!amount && found.billing.balanceDue > 0) {
        setAmount(String(found.billing.balanceDue));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          billingMonth,
          amount: Number(amount),
          paymentMethod,
          transactionCode: transactionCode.trim().toUpperCase(),
          senderName,
          paymentDate,
          rawSms,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to record payment.");
      toast(`Payment recorded (${data.receiptRef}).`, "success");
      onSaved(data as PaymentDTO);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record payment.");
    } finally {
      setSaving(false);
    }
  };

  const selectedTenantObj =
    tenants.find((t) => t.id === tenantId) ??
    (preselectedTenant?.id === tenantId ? preselectedTenant : undefined);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record Payment"
      subtitle="Paste an M-Pesa or Bank SMS confirmation to auto-fill, or enter payment details manually."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* M-Pesa / Bank SMS Auto-Fill Box */}
        <div className="rounded-xl border border-forest-100 bg-forest-50/80 p-3.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-forest-900">
              <Sparkles className="h-3.5 w-3.5 text-brass-500" />
              M-Pesa / Bank SMS Auto-Fill (Optional)
            </label>
            <button
              type="button"
              onClick={() => applySmsExtraction(rawSms)}
              disabled={!rawSms.trim()}
              className="rounded-lg bg-forest-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-forest-800 disabled:opacity-40"
            >
              Extract Details
            </button>
          </div>
          <textarea
            rows={2}
            value={rawSms}
            onChange={(e) => setRawSms(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              if (pasted) {
                window.setTimeout(() => applySmsExtraction(pasted), 20);
              }
            }}
            placeholder="Paste M-Pesa or Bank SMS confirmation here to extract code, amount, sender name, and date..."
            className="field-input text-xs"
          />
          {parseNote && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-forest-800">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              {parseNote}
            </p>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="field-label">Tenant *</label>
            <select
              required
              value={tenantId}
              onChange={(e) => handleTenantChange(e.target.value)}
              className="field-input"
            >
              <option value="">
                {tenants.length === 0 ? "No tenants found — add a tenant first" : "Select tenant..."}
              </option>
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                  {t.unitNumber ? ` — Unit ${t.unitNumber}` : ""}
                  {t.plotName ? ` (${t.plotName})` : ""}
                </option>
              ))}
            </select>
            {selectedTenantObj && (
              <p className="mt-1 text-[11px] text-ink-500">
                Expected: {formatKsh(selectedTenantObj.billing.totalExpected)} • Paid:{" "}
                {formatKsh(selectedTenantObj.billing.totalPaid)} • Balance:{" "}
                <strong className="text-ink-900">
                  {formatKsh(selectedTenantObj.billing.balanceDue)}
                </strong>
              </p>
            )}
          </div>

          <div>
            <label className="field-label">Billing Month *</label>
            <input
              type="month"
              required
              value={billingMonth}
              onChange={(e) => setBillingMonth(e.target.value)}
              className="field-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label className="field-label">Amount (KSh) *</label>
            <input
              type="number"
              required
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="field-input font-semibold tabular-nums"
            />
          </div>
          <div>
            <label className="field-label">Payment Method *</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="field-input"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Payment Date *</label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="field-input"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="field-label">
              Transaction Code / Ref {paymentMethod === "Cash" ? "(Auto if blank)" : "*"}
            </label>
            <input
              type="text"
              required={paymentMethod !== "Cash"}
              value={transactionCode}
              onChange={(e) => setTransactionCode(e.target.value.toUpperCase())}
              placeholder={
                paymentMethod === "Cash" ? "Leave blank to auto-generate" : "Unique M-Pesa / Bank code"
              }
              className={`field-input font-mono uppercase ${
                dupWarning ? "border-red-500 ring-2 ring-red-200" : ""
              }`}
            />
            {dupWarning && (
              <p className="mt-1 flex items-start gap-1 text-[11px] font-semibold text-red-700">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {dupWarning}
              </p>
            )}
          </div>
          <div>
            <label className="field-label">Sender / Payer Name</label>
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Name of person who paid"
              className="field-input"
            />
          </div>
        </div>

        <div>
          <label className="field-label">Notes (Optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional payment note"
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
            disabled={saving || Boolean(dupWarning) || !tenantId}
            className="rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-50"
          >
            {saving ? "Recording..." : "Save Payment"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
