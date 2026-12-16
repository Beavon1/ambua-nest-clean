"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Download,
  MessageCircle,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  OfficialDocumentModal,
  type DocumentTenantInfo,
} from "@/components/documents/OfficialDocumentModal";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { PaymentFormModal } from "@/components/modals/PaymentFormModal";
import { useBranding, useToast } from "@/components/providers/AppProviders";
import { ApprovalBadge, ConfirmDialog, EmptyState, Modal } from "@/components/ui/primitives";
import { PAYMENT_METHODS } from "@/lib/constants";
import {
  buildWhatsAppHref,
  formatBillingMonth,
  formatDateDisplay,
  formatKsh,
} from "@/lib/format";
import { fetchWithOfflineCache } from "@/lib/offline-cache";
import type { MonthlyBreakdownDTO, PaymentDTO } from "@/lib/types";

function PaymentsContent() {
  const searchParams = useSearchParams();
  const { settings } = useBranding();
  const { toast } = useToast();

  const initialStatus = searchParams.get("status") || "all";
  const [status, setStatus] = useState(initialStatus);
  const [month, setMonth] = useState("");
  const [method, setMethod] = useState("all");
  const [plotId, setPlotId] = useState("");
  const [search, setSearch] = useState("");

  const [payments, setPayments] = useState<PaymentDTO[]>([]);
  const [plots, setPlots] = useState<Array<{ id: string; name: string }>>([]);
  const [counts, setCounts] = useState({ all: 0, approved: 0, pending: 0, rejected: 0 });
  const [totals, setTotals] = useState({ approved: 0, pending: 0 });
  const [loading, setLoading] = useState(true);

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [rejecting, setRejecting] = useState<PaymentDTO | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [deleting, setDeleting] = useState<PaymentDTO | null>(null);
  const [busy, setBusy] = useState(false);

  const [receiptDoc, setReceiptDoc] = useState<{
    open: boolean;
    tenant: DocumentTenantInfo | null;
    billing: MonthlyBreakdownDTO | null;
    payments: PaymentDTO[];
    selected: PaymentDTO | null;
  }>({ open: false, tenant: null, billing: null, payments: [], selected: null });

  const loadPayments = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ status });
    if (month) params.set("month", month);
    if (method !== "all") params.set("method", method);
    if (plotId) params.set("plotId", plotId);
    if (search.trim()) params.set("search", search.trim());
    const qs = params.toString();

    try {
      const res = await fetchWithOfflineCache<{
        payments: PaymentDTO[];
        counts: { all: number; approved: number; pending: number; rejected: number };
        totals: { approved: number; pending: number };
      }>(`/api/payments?${qs}`, `payments:${qs}`);
      setPayments(res.data.payments || []);
      setCounts(res.data.counts || { all: 0, approved: 0, pending: 0, rejected: 0 });
      setTotals(res.data.totals || { approved: 0, pending: 0 });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to load payments.", "error");
    } finally {
      setLoading(false);
    }
  }, [status, month, method, plotId, search, toast]);

  useEffect(() => {
    fetch("/api/plots", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { plots: [] }))
      .then((d) => setPlots(d.plots || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadPayments(), search ? 200 : 0);
    return () => window.clearTimeout(t);
  }, [loadPayments, search]);

  const handleApprove = async (p: PaymentDTO) => {
    try {
      const res = await fetch(`/api/payments/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "approved" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to approve.");
      toast(`Approved ${p.transactionCode} (${formatKsh(p.amount)}).`, "success");
      void loadPayments();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to approve payment.", "error");
    }
  };

  const handleReject = async () => {
    if (!rejecting) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/payments/${rejecting.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "rejected", rejectionReason: rejectReason }),
      });
      if (!res.ok) throw new Error("Failed to reject payment.");
      toast(`Rejected ${rejecting.transactionCode}.`, "info");
      setRejecting(null);
      setRejectReason("");
      void loadPayments();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to reject.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/payments/${deleting.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete payment.");
      toast(`Deleted payment ${deleting.transactionCode}.`, "success");
      setDeleting(null);
      void loadPayments();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete.", "error");
    } finally {
      setBusy(false);
    }
  };

  const openReceipt = async (p: PaymentDTO) => {
    try {
      const res = await fetch(
        `/api/tenants/${p.tenantId}?month=${encodeURIComponent(p.billingMonth)}`,
        { cache: "no-store" }
      );
      if (!res.ok) throw new Error("Could not load tenant receipt details.");
      const data = await res.json();
      setReceiptDoc({
        open: true,
        tenant: data.tenant,
        billing: data.billing,
        payments: data.payments || [p],
        selected: p,
      });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to open receipt.", "error");
    }
  };

  const exportCsv = () => {
    if (payments.length === 0) return;
    const escape = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "Receipt Ref",
      "Date",
      "Billing Month",
      "Tenant",
      "Phone",
      "Plot",
      "Unit",
      "Method",
      "Transaction Code",
      "Sender",
      "Amount (KSh)",
      "Status",
      "Submitted By",
    ];
    const rows = payments.map((p) =>
      [
        p.receiptRef,
        p.paymentDate,
        p.billingMonth,
        p.tenantName,
        p.tenantPhone,
        p.plotName,
        p.unitNumber,
        p.paymentMethod,
        p.transactionCode,
        p.senderName,
        p.amount,
        p.status,
        p.submittedBy,
      ]
        .map(escape)
        .join(",")
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payments-ledger-${month || "all"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs = [
    { id: "all", label: "All", count: counts.all },
    { id: "pending", label: "Pending Approval", count: counts.pending },
    { id: "approved", label: "Approved", count: counts.approved },
    { id: "rejected", label: "Rejected", count: counts.rejected },
  ];

  return (
    <ManagerShell
      title="Payments Ledger"
      subtitle="Record payments, paste M-Pesa/Bank SMS to auto-fill, and approve tenant submissions"
      headerActions={
        <>
          {payments.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cream-300 bg-white px-3 py-2 text-xs font-semibold text-ink-800 hover:bg-cream-100"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => setPayModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-800"
          >
            <Sparkles className="h-3.5 w-3.5 text-brass-400" />
            Record / Paste M-Pesa SMS
          </button>
        </>
      }
    >
      {/* Mobile CTA */}
      <div className="mb-4 flex gap-2 md:hidden">
        <button
          type="button"
          onClick={() => setPayModalOpen(true)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest-900 px-3.5 py-2.5 text-xs font-semibold text-white"
        >
          <Sparkles className="h-4 w-4 text-brass-400" />
          Record / Paste M-Pesa SMS
        </button>
        {payments.length > 0 && (
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center justify-center rounded-xl border border-cream-300 bg-white px-3 py-2.5 text-xs font-semibold text-ink-800"
            aria-label="Export CSV"
          >
            <Download className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Totals Strip */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-cream-300 bg-white p-4">
          <p className="text-xs font-semibold text-ink-500">Approved Total (Filtered)</p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums">
            {formatKsh(totals.approved)}
          </p>
        </div>
        <div className="rounded-2xl border border-cream-300 bg-white p-4">
          <p className="text-xs font-semibold text-ink-500">Pending Approval</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-700 tabular-nums">
            {formatKsh(totals.pending)}
          </p>
        </div>
        <div className="rounded-2xl border border-cream-300 bg-white p-4">
          <p className="text-xs font-semibold text-ink-500">Transactions Shown</p>
          <p className="mt-1.5 text-2xl font-extrabold text-ink-900 tabular-nums">
            {payments.length}
          </p>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="mb-5 space-y-3 rounded-2xl border border-cream-300 bg-white p-4">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatus(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                status === t.id
                  ? "bg-forest-900 text-white"
                  : "bg-cream-100 text-ink-700 hover:bg-cream-200"
              }`}
            >
              {t.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  status === t.id
                    ? "bg-white/20 text-white"
                    : t.id === "pending" && t.count > 0
                      ? "bg-amber-400 font-bold text-forest-950"
                      : "bg-white text-ink-600"
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, ref, tenant, unit..."
              className="field-input pl-9"
            />
          </div>
          <div className="flex gap-1.5">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="field-input flex-1"
              aria-label="Filter by billing month"
            />
            {month && (
              <button
                type="button"
                onClick={() => setMonth("")}
                className="rounded-lg border border-cream-300 px-2.5 text-xs font-semibold text-ink-600 hover:bg-cream-100"
              >
                All
              </button>
            )}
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
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="field-input"
          >
            <option value="all">All Methods</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ledger Table */}
      {loading && payments.length === 0 ? (
        <div className="h-40 animate-pulse rounded-2xl border border-cream-200 bg-white" />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={counts.all === 0 ? "No payments recorded yet" : "No matching transactions"}
          description={
            counts.all === 0
              ? "Record a payment manually or paste an M-Pesa/Bank SMS confirmation to automatically extract the transaction code, amount, sender, and date. Duplicate codes are automatically blocked."
              : "No transactions match the selected tab or filter criteria."
          }
          actions={
            <button
              type="button"
              onClick={() => setPayModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-800"
            >
              <Plus className="h-4 w-4" />
              Record First Payment
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-cream-300 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-cream-200 bg-cream-50 text-[11px] font-bold tracking-wider text-ink-500 uppercase">
                  <th className="px-4 py-3">Date / Period</th>
                  <th className="px-3 py-3">Tenant / Unit</th>
                  <th className="px-3 py-3">Transaction Code</th>
                  <th className="px-3 py-3">Method / Sender</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {payments.map((p) => {
                  const waText = `Dear ${p.tenantName}, ${
                    settings.tradingName || settings.agencyName
                  } confirms receipt of ${formatKsh(p.amount)} via ${p.paymentMethod} (Code: ${
                    p.transactionCode
                  }, Ref: ${p.receiptRef}) for ${formatBillingMonth(
                    p.billingMonth
                  )}. Thank you!`;
                  return (
                    <tr key={p.id} className="hover:bg-cream-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold text-ink-900">
                          {formatDateDisplay(p.paymentDate)}
                        </p>
                        <p className="text-[11px] text-ink-500">
                          {formatBillingMonth(p.billingMonth)}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-bold text-ink-900">{p.tenantName}</p>
                        <p className="text-[11px] text-ink-500">
                          {[p.plotName, p.unitNumber ? `Unit ${p.unitNumber}` : ""]
                            .filter(Boolean)
                            .join(" • ") || "—"}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-mono font-bold text-forest-900">{p.transactionCode}</p>
                        <p className="font-mono text-[10px] text-ink-400">{p.receiptRef}</p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-ink-800">{p.paymentMethod}</p>
                        <p className="text-[11px] text-ink-500">
                          {p.senderName || "—"}
                          {p.submittedBy === "tenant" ? " • via Portal" : ""}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right text-sm font-extrabold text-ink-900 tabular-nums">
                        {formatKsh(p.amount)}
                      </td>
                      <td className="px-3 py-3">
                        <ApprovalBadge status={p.status} />
                        {p.rejectionReason && (
                          <p className="mt-1 max-w-[160px] truncate text-[10px] text-red-700">
                            {p.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {p.status === "pending" && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleApprove(p)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                              >
                                <Check className="h-3 w-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejecting(p);
                                  setRejectReason("");
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                              >
                                <X className="h-3 w-3" />
                                Reject
                              </button>
                            </>
                          )}
                          {p.status === "approved" && (
                            <>
                              <button
                                type="button"
                                onClick={() => void openReceipt(p)}
                                className="inline-flex items-center gap-1 rounded-lg border border-forest-200 bg-forest-50 px-2.5 py-1 text-[11px] font-semibold text-forest-900 hover:bg-forest-100"
                              >
                                <Printer className="h-3 w-3" />
                                Receipt
                              </button>
                              {p.tenantPhone && (
                                <a
                                  href={buildWhatsAppHref(p.tenantPhone, waText)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                                  title="Send receipt on WhatsApp"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleting(p)}
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                            aria-label={`Delete payment ${p.transactionCode}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PaymentFormModal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        onSaved={() => void loadPayments()}
      />

      <OfficialDocumentModal
        open={receiptDoc.open}
        onClose={() => setReceiptDoc((s) => ({ ...s, open: false }))}
        initialType="receipt"
        tenant={receiptDoc.tenant}
        billing={receiptDoc.billing}
        payments={receiptDoc.payments}
        selectedPayment={receiptDoc.selected}
      />

      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Reject Payment Confirmation"
        subtitle={
          rejecting
            ? `${rejecting.transactionCode} — ${formatKsh(rejecting.amount)} (${rejecting.tenantName})`
            : ""
        }
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="field-label">Reason (visible to tenant)</label>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Transaction code not found on M-Pesa statement"
              className="field-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejecting(null)}
              className="rounded-xl border border-cream-300 px-4 py-2 text-sm font-semibold text-ink-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReject()}
              className="rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
            >
              {busy ? "Rejecting..." : "Reject Payment"}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => void handleDelete()}
        loading={busy}
        danger
        title="Delete Payment Entry?"
        description={
          deleting
            ? `Delete payment ${deleting.transactionCode} (${formatKsh(
                deleting.amount
              )})? The tenant's balance will be recalculated immediately.`
            : ""
        }
        confirmLabel="Delete Payment"
      />
    </ManagerShell>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense
      fallback={
        <ManagerShell title="Payments Ledger">
          <div className="h-40 animate-pulse rounded-2xl border border-cream-200 bg-white" />
        </ManagerShell>
      }
    >
      <PaymentsContent />
    </Suspense>
  );
}
