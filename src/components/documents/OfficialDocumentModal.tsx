"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Download, FileText, Printer, Receipt, ScrollText, X } from "lucide-react";
import { jsPDF } from "jspdf";
import { useBranding, useToast } from "@/components/providers/AppProviders";
import { BrandLogo, RentStatusBadge } from "@/components/ui/primitives";
import {
  buildAgreementRef,
  buildStatementRef,
  formatBillingMonth,
  formatDateDisplay,
  formatKsh,
  formatOrdinal,
  getTodayDate,
} from "@/lib/format";
import type { AgencySettingsDTO, MonthlyBreakdownDTO, PaymentDTO } from "@/lib/types";

export type OfficialDocType = "statement" | "receipt" | "agreement";

export interface DocumentTenantInfo {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  nationalId?: string;
  moveInDate: string;
  plotName: string;
  plotLocation?: string;
  unitNumber: string;
  unitType?: string;
  waterType?: string;
  powerType?: string;
  rentAmount: number;
  depositAmount: number;
  depositPaid?: number;
  waterRate?: number;
  electricityRate?: number;
  penaltyRate?: number;
}

interface OfficialDocumentModalProps {
  open: boolean;
  onClose: () => void;
  initialType: OfficialDocType;
  tenant: DocumentTenantInfo | null;
  billing: MonthlyBreakdownDTO | null;
  payments: PaymentDTO[];
  selectedPayment?: PaymentDTO | null;
  allowSwitchType?: boolean;
  settingsOverride?: AgencySettingsDTO;
}

async function loadImageAsPngDataUrl(
  url: string
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("img load error"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 256;
    canvas.height = img.naturalHeight || 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return { dataUrl: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
  } catch {
    return null;
  }
}

export function OfficialDocumentSheet({
  docType,
  tenant,
  billing,
  payments,
  selectedPayment,
  settings,
}: {
  docType: OfficialDocType;
  tenant: DocumentTenantInfo;
  billing: MonthlyBreakdownDTO;
  payments: PaymentDTO[];
  selectedPayment?: PaymentDTO | null;
  settings: AgencySettingsDTO;
}) {
  const today = getTodayDate();
  const approvedPayments = payments.filter((p) => p.status === "approved");
  const monthApprovedPayments = approvedPayments.filter(
    (p) => p.billingMonth === billing.billingMonth
  );
  const receiptPayment = selectedPayment ?? monthApprovedPayments[0] ?? approvedPayments[0] ?? null;

  const docTitle =
    docType === "receipt"
      ? "OFFICIAL PAYMENT RECEIPT"
      : docType === "agreement"
        ? "TENANCY AGREEMENT SUMMARY"
        : "OFFICIAL RENT & UTILITY STATEMENT";

  const docRef =
    docType === "receipt"
      ? receiptPayment?.receiptRef ||
        `RCP-${billing.billingMonth.replace("-", "")}-${tenant.id.slice(0, 6).toUpperCase()}`
      : docType === "agreement"
        ? buildAgreementRef(tenant.id, tenant.moveInDate)
        : buildStatementRef(tenant.id, billing.billingMonth);

  const showStamp =
    Boolean(settings.stampUrl) &&
    ((docType === "receipt" && settings.showStampOnReceipts) ||
      (docType === "statement" && settings.showStampOnStatements) ||
      (docType === "agreement" && settings.showStampOnAgreements));

  const stampSize = Math.min(240, Math.max(60, settings.stampSizePx || 120));
  const stampOpacity = Math.min(100, Math.max(20, settings.stampOpacity || 92)) / 100;

  return (
    <div className="official-doc-sheet mx-auto w-full max-w-[780px] rounded-xl border border-cream-300 bg-white p-6 text-ink-900 shadow-sm sm:p-9">
      {/* Top Executive Accent Bar */}
      <div className="mb-6 h-1.5 w-full rounded-full bg-gradient-to-r from-forest-900 via-forest-700 to-brass-500" />

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-cream-300 pb-5 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3.5">
          <BrandLogo
            logoUrl={settings.logoUrl}
            agencyName={settings.agencyName}
            size="lg"
            className="border-cream-300"
          />
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-forest-900 sm:text-xl">
              {settings.agencyName || "Ambua Nest Realty Rent System"}
            </h2>
            {settings.tradingName && (
              <p className="text-xs font-semibold text-brass-500">
                Trading as: {settings.tradingName}
              </p>
            )}
            <div className="mt-1.5 space-y-0.5 text-xs text-ink-500">
              {settings.address && <p>{settings.address}</p>}
              <p>
                {[
                  settings.phone ? `Tel: ${settings.phone}` : "",
                  settings.email ? `Email: ${settings.email}` : "",
                ]
                  .filter(Boolean)
                  .join("  •  ")}
              </p>
              {settings.managerName && <p>Property Manager: {settings.managerName}</p>}
            </div>
          </div>
        </div>

        <div className="shrink-0 rounded-xl border border-cream-300 bg-cream-50 px-4 py-3 text-left sm:text-right">
          <p className="text-[11px] font-extrabold tracking-wider text-forest-900 uppercase">
            {docTitle}
          </p>
          <p className="mt-1 font-mono text-xs font-bold text-ink-900">Ref: {docRef}</p>
          <p className="mt-0.5 text-[11px] text-ink-500">
            Issued: {formatDateDisplay(today)}
          </p>
          {docType !== "agreement" && (
            <p className="text-[11px] text-ink-500">
              Period: {formatBillingMonth(billing.billingMonth)}
            </p>
          )}
        </div>
      </div>

      {/* Tenant & Property Info Grid */}
      <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-cream-200 bg-cream-50/70 p-4 text-xs sm:grid-cols-2">
        <div>
          <p className="text-[10px] font-bold tracking-wider text-ink-400 uppercase">
            Tenant Details
          </p>
          <p className="mt-1 text-sm font-bold text-ink-900">{tenant.fullName}</p>
          <p className="mt-0.5 text-ink-700">Phone: {tenant.phone}</p>
          {tenant.nationalId && <p className="text-ink-700">National ID: {tenant.nationalId}</p>}
          {tenant.email && <p className="text-ink-700">Email: {tenant.email}</p>}
        </div>
        <div className="sm:text-right">
          <p className="text-[10px] font-bold tracking-wider text-ink-400 uppercase">
            Property &amp; Unit
          </p>
          <p className="mt-1 text-sm font-bold text-ink-900">
            {tenant.plotName || "Assigned Property"}
            {tenant.unitNumber ? ` — Unit ${tenant.unitNumber}` : ""}
          </p>
          {tenant.plotLocation && <p className="mt-0.5 text-ink-700">{tenant.plotLocation}</p>}
          <p className="text-ink-700">
            {[
              tenant.unitType,
              tenant.waterType ? `Water: ${tenant.waterType}` : "",
              tenant.powerType ? `Power: ${tenant.powerType}` : "",
            ]
              .filter(Boolean)
              .join(" • ")}
          </p>
          <p className="text-ink-500">Move-in Date: {formatDateDisplay(tenant.moveInDate)}</p>
        </div>
      </div>

      {/* Body by Document Type */}
      {docType === "receipt" && (
        <div className="mt-6 space-y-5">
          {receiptPayment ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-4">
                <div>
                  <p className="text-[11px] font-bold tracking-wider text-emerald-800 uppercase">
                    Amount Received
                  </p>
                  <p className="mt-0.5 text-2xl font-extrabold text-forest-900 tabular-nums">
                    {formatKsh(receiptPayment.amount, true)}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <RentStatusBadge status={billing.paymentStatus} />
                  <p className="mt-1 font-mono text-xs font-semibold text-ink-700">
                    Txn Code: {receiptPayment.transactionCode}
                  </p>
                </div>
              </div>

              <table className="official-doc-table w-full border-collapse text-xs">
                <tbody>
                  <tr className="border-b border-cream-200">
                    <td className="py-2.5 font-semibold text-ink-500">Receipt Reference</td>
                    <td className="py-2.5 text-right font-mono font-semibold text-ink-900">
                      {receiptPayment.receiptRef}
                    </td>
                  </tr>
                  <tr className="border-b border-cream-200">
                    <td className="py-2.5 font-semibold text-ink-500">Payment Date</td>
                    <td className="py-2.5 text-right font-medium text-ink-900">
                      {formatDateDisplay(receiptPayment.paymentDate)}
                    </td>
                  </tr>
                  <tr className="border-b border-cream-200">
                    <td className="py-2.5 font-semibold text-ink-500">Payment Method</td>
                    <td className="py-2.5 text-right font-medium text-ink-900">
                      {receiptPayment.paymentMethod}
                    </td>
                  </tr>
                  <tr className="border-b border-cream-200">
                    <td className="py-2.5 font-semibold text-ink-500">Transaction Code</td>
                    <td className="py-2.5 text-right font-mono font-bold text-ink-900">
                      {receiptPayment.transactionCode}
                    </td>
                  </tr>
                  <tr className="border-b border-cream-200">
                    <td className="py-2.5 font-semibold text-ink-500">Paid By / Sender</td>
                    <td className="py-2.5 text-right font-medium text-ink-900">
                      {receiptPayment.senderName || tenant.fullName}
                    </td>
                  </tr>
                  <tr className="border-b border-cream-200">
                    <td className="py-2.5 font-semibold text-ink-500">Billing Month</td>
                    <td className="py-2.5 text-right font-medium text-ink-900">
                      {formatBillingMonth(receiptPayment.billingMonth)}
                    </td>
                  </tr>
                  <tr className="border-b border-cream-200">
                    <td className="py-2.5 font-semibold text-ink-500">
                      Total Billed ({formatBillingMonth(billing.billingMonth)})
                    </td>
                    <td className="py-2.5 text-right font-medium text-ink-900 tabular-nums">
                      {formatKsh(billing.totalExpected, true)}
                    </td>
                  </tr>
                  <tr className="border-b border-cream-200">
                    <td className="py-2.5 font-semibold text-ink-500">
                      Total Paid ({formatBillingMonth(billing.billingMonth)})
                    </td>
                    <td className="py-2.5 text-right font-semibold text-emerald-800 tabular-nums">
                      {formatKsh(billing.totalPaid, true)}
                    </td>
                  </tr>
                  <tr className="bg-cream-50">
                    <td className="px-2 py-2.5 font-bold text-ink-900">
                      {billing.creditAmount > 0 ? "Credit / Overpayment" : "Remaining Balance Due"}
                    </td>
                    <td className="px-2 py-2.5 text-right text-sm font-extrabold text-forest-900 tabular-nums">
                      {billing.creditAmount > 0
                        ? formatKsh(billing.creditAmount, true)
                        : formatKsh(billing.balanceDue, true)}
                    </td>
                  </tr>
                </tbody>
              </table>
              {receiptPayment.notes && (
                <p className="text-xs text-ink-500">
                  <strong className="text-ink-700">Note:</strong> {receiptPayment.notes}
                </p>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-cream-300 bg-cream-50 p-6 text-center text-xs text-ink-500">
              No approved payment has been recorded yet for this tenant. Record or approve a
              payment to issue a payment receipt, or switch to the Official Statement tab.
            </div>
          )}
        </div>
      )}

      {docType === "statement" && (
        <div className="mt-6 space-y-6">
          {/* Charges Breakdown */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold tracking-wider text-forest-900 uppercase">
                Charges Breakdown — {formatBillingMonth(billing.billingMonth)}
              </h3>
              <RentStatusBadge status={billing.paymentStatus} />
            </div>
            <table className="official-doc-table w-full border-collapse overflow-hidden rounded-lg border border-cream-300 text-xs">
              <thead>
                <tr className="bg-forest-900 text-white">
                  <th className="px-3.5 py-2 text-left font-semibold">Description</th>
                  <th className="px-3.5 py-2 text-right font-semibold">Amount (KSh)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                <tr>
                  <td className="px-3.5 py-2">Base Monthly Rent</td>
                  <td className="px-3.5 py-2 text-right tabular-nums">
                    {formatKsh(billing.baseRent, true)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2">Water Bill</td>
                  <td className="px-3.5 py-2 text-right tabular-nums">
                    {formatKsh(billing.waterBill, true)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2">Electricity Bill</td>
                  <td className="px-3.5 py-2 text-right tabular-nums">
                    {formatKsh(billing.electricityBill, true)}
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2">Late Penalty / Fees</td>
                  <td className="px-3.5 py-2 text-right tabular-nums">
                    {formatKsh(billing.penaltyFee, true)}
                  </td>
                </tr>
                {billing.otherCharges > 0 && (
                  <tr>
                    <td className="px-3.5 py-2">Other Charges</td>
                    <td className="px-3.5 py-2 text-right tabular-nums">
                      {formatKsh(billing.otherCharges, true)}
                    </td>
                  </tr>
                )}
                <tr className="bg-cream-50 font-bold">
                  <td className="px-3.5 py-2.5 text-ink-900">Total Expected (Rent + Bills)</td>
                  <td className="px-3.5 py-2.5 text-right text-ink-900 tabular-nums">
                    {formatKsh(billing.totalExpected, true)}
                  </td>
                </tr>
                <tr className="font-semibold text-emerald-800">
                  <td className="px-3.5 py-2">Less: Total Approved Payments</td>
                  <td className="px-3.5 py-2 text-right tabular-nums">
                    ({formatKsh(billing.totalPaid, true)})
                  </td>
                </tr>
                <tr className="bg-forest-50 text-sm font-extrabold text-forest-900">
                  <td className="px-3.5 py-2.5">
                    {billing.creditAmount > 0 ? "Overpaid / Credit Balance" : "Balance Due"}
                  </td>
                  <td className="px-3.5 py-2.5 text-right tabular-nums">
                    {billing.creditAmount > 0
                      ? formatKsh(billing.creditAmount, true)
                      : formatKsh(billing.balanceDue, true)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Payment History Ledger */}
          <div>
            <h3 className="mb-2 text-xs font-bold tracking-wider text-forest-900 uppercase">
              Payment History (Approved Transactions)
            </h3>
            {approvedPayments.length === 0 ? (
              <p className="rounded-lg border border-cream-200 bg-cream-50 px-3.5 py-3 text-xs text-ink-500">
                No approved payments recorded yet.
              </p>
            ) : (
              <table className="official-doc-table w-full border-collapse border border-cream-300 text-xs">
                <thead>
                  <tr className="bg-cream-100 text-ink-700">
                    <th className="px-3 py-2 text-left font-semibold">Date</th>
                    <th className="px-3 py-2 text-left font-semibold">Receipt Ref</th>
                    <th className="px-3 py-2 text-left font-semibold">Txn Code</th>
                    <th className="px-3 py-2 text-left font-semibold">Method</th>
                    <th className="px-3 py-2 text-left font-semibold">Period</th>
                    <th className="px-3 py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {approvedPayments.slice(0, 15).map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {formatDateDisplay(p.paymentDate)}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">{p.receiptRef}</td>
                      <td className="px-3 py-2 font-mono text-[11px] font-semibold">
                        {p.transactionCode}
                      </td>
                      <td className="px-3 py-2">{p.paymentMethod}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {formatBillingMonth(p.billingMonth)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatKsh(p.amount, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {docType === "agreement" && (
        <div className="mt-6 space-y-4 text-xs leading-relaxed text-ink-700">
          <p>
            This Tenancy Agreement Summary is made between{" "}
            <strong className="text-ink-900">
              {settings.agencyName || "Ambua Nest Realty Rent System"}
            </strong>{" "}
            (hereinafter referred to as the &ldquo;Managing Agent / Landlord&rdquo;) and{" "}
            <strong className="text-ink-900">{tenant.fullName}</strong>
            {tenant.nationalId ? ` (ID No. ${tenant.nationalId})` : ""} (hereinafter referred to as
            the &ldquo;Tenant&rdquo;) in respect of{" "}
            <strong className="text-ink-900">
              {tenant.plotName || "the Property"}
              {tenant.unitNumber ? `, Unit ${tenant.unitNumber}` : ""}
            </strong>
            {tenant.unitType ? ` (${tenant.unitType})` : ""}.
          </p>

          <table className="official-doc-table w-full border-collapse border border-cream-300 text-xs">
            <tbody className="divide-y divide-cream-200">
              <tr>
                <td className="bg-cream-50 px-3.5 py-2 font-semibold text-ink-700">
                  Commencement / Move-in Date
                </td>
                <td className="px-3.5 py-2 text-right font-semibold text-ink-900">
                  {formatDateDisplay(tenant.moveInDate)}
                </td>
              </tr>
              <tr>
                <td className="bg-cream-50 px-3.5 py-2 font-semibold text-ink-700">
                  Monthly Base Rent
                </td>
                <td className="px-3.5 py-2 text-right font-semibold text-ink-900 tabular-nums">
                  {formatKsh(tenant.rentAmount, true)}
                </td>
              </tr>
              <tr>
                <td className="bg-cream-50 px-3.5 py-2 font-semibold text-ink-700">
                  Refundable Security Deposit
                </td>
                <td className="px-3.5 py-2 text-right font-semibold text-ink-900 tabular-nums">
                  {formatKsh(tenant.depositAmount, true)}
                  {tenant.depositPaid !== undefined
                    ? ` (Paid: ${formatKsh(tenant.depositPaid)})`
                    : ""}
                </td>
              </tr>
              <tr>
                <td className="bg-cream-50 px-3.5 py-2 font-semibold text-ink-700">
                  Rent Due Day
                </td>
                <td className="px-3.5 py-2 text-right font-semibold text-ink-900">
                  On or before the {formatOrdinal(settings.defaultDueDay || 5)} of every month
                </td>
              </tr>
              <tr>
                <td className="bg-cream-50 px-3.5 py-2 font-semibold text-ink-700">
                  Late Payment Penalty
                </td>
                <td className="px-3.5 py-2 text-right font-semibold text-ink-900 tabular-nums">
                  {formatKsh(settings.latePenaltyAmount || tenant.penaltyRate || 0, true)}
                </td>
              </tr>
              <tr>
                <td className="bg-cream-50 px-3.5 py-2 font-semibold text-ink-700">
                  Utility Metering
                </td>
                <td className="px-3.5 py-2 text-right text-ink-900">
                  Water: {tenant.waterType || "As billed"} • Power:{" "}
                  {tenant.powerType || "As billed"}
                </td>
              </tr>
            </tbody>
          </table>

          <ol className="list-decimal space-y-1.5 pl-4 text-[11px] text-ink-700">
            <li>
              The Tenant agrees to pay monthly rent and applicable utility charges on or before the{" "}
              {formatOrdinal(settings.defaultDueDay || 5)} day of each calendar month via the
              designated agency payment channel below and retain the official transaction code.
            </li>
            <li>
              The Tenant shall keep the premises in good, clean, and tenantable condition and report
              any maintenance issues promptly to management.
            </li>
            <li>
              Either party intending to terminate the tenancy shall issue at least one (1) calendar
              month&apos;s written notice prior to vacating. The security deposit is refundable
              subject to inspection and settlement of all pending rent and utility bills.
            </li>
          </ol>
        </div>
      )}

      {/* Payment Details + Official Stamp & Signature Block */}
      <div className="mt-7 grid grid-cols-1 items-end gap-6 border-t border-cream-300 pt-5 sm:grid-cols-2">
        <div className="space-y-1.5 text-xs text-ink-600">
          {settings.paymentAccountNumber && (
            <div className="rounded-lg border border-cream-200 bg-cream-50 p-3">
              <p className="text-[10px] font-bold tracking-wider text-forest-900 uppercase">
                Official Payment Details
              </p>
              <p className="mt-1 font-semibold text-ink-900">
                {settings.paymentChannelLabel}:{" "}
                <span className="font-mono">{settings.paymentAccountNumber}</span>
              </p>
              {settings.paymentAccountName && (
                <p className="text-ink-700">Account Name: {settings.paymentAccountName}</p>
              )}
              {tenant.unitNumber && (
                <p className="text-[11px] text-ink-500">
                  Reference / Unit: {tenant.unitNumber}
                </p>
              )}
            </div>
          )}
          {docType === "agreement" && (
            <div className="pt-6">
              <div className="w-52 border-b border-ink-400" />
              <p className="mt-1 text-[11px] font-semibold text-ink-700">
                Tenant Signature — {tenant.fullName}
              </p>
              <p className="text-[10px] text-ink-400">Date: ______________________</p>
            </div>
          )}
          {docType !== "agreement" && settings.receiptFooterNote && (
            <p className="pt-1 text-[11px] italic text-ink-500">{settings.receiptFooterNote}</p>
          )}
        </div>

        <div className="relative flex flex-col items-start sm:items-end">
          {showStamp && settings.stampUrl && (
            <div className="mb-1 flex justify-center sm:pr-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={settings.stampUrl}
                alt="Official Company Stamp"
                className="official-doc-stamp pointer-events-none select-none object-contain"
                style={{
                  width: `${stampSize}px`,
                  height: `${stampSize}px`,
                  opacity: stampOpacity,
                  mixBlendMode: "multiply",
                }}
              />
            </div>
          )}
          <div className="w-56 border-b border-ink-400 pt-2" />
          <p className="mt-1 text-[11px] font-semibold text-ink-900">
            Authorized Signatory &amp; Official Stamp
          </p>
          <p className="text-[10px] text-ink-500">
            {settings.managerName ? `${settings.managerName} • ` : ""}
            {settings.tradingName || settings.agencyName}
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-cream-200 pt-3 text-[10px] text-ink-400">
        <span>Document Ref: {docRef}</span>
        <span>Generated by {settings.agencyName || "Ambua Nest Realty Rent System"}</span>
      </div>
    </div>
  );
}

export function OfficialDocumentModal({
  open,
  onClose,
  initialType,
  tenant,
  billing,
  payments,
  selectedPayment,
  allowSwitchType = true,
  settingsOverride,
}: OfficialDocumentModalProps) {
  const { settings: ctxSettings } = useBranding();
  const { toast } = useToast();
  const settings = settingsOverride ?? ctxSettings;
  const [docType, setDocType] = useState<OfficialDocType>(initialType);
  const [prevOpenKey, setPrevOpenKey] = useState(`${open}:${initialType}`);
  const [downloading, setDownloading] = useState(false);
  const mounted = typeof document !== "undefined";

  const openKey = `${open}:${initialType}`;
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    if (open) setDocType(initialType);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || !tenant || !billing) return null;

  const handlePrint = () => {
    document.body.classList.add("is-printing-document");
    const cleanup = () => {
      document.body.classList.remove("is-printing-document");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1000);
    }, 80);
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageW = 210;
      const margin = 15;
      let y = 14;

      // Top accent bar
      pdf.setFillColor(18, 53, 36);
      pdf.rect(margin, y, pageW - margin * 2, 2.5, "F");
      y += 9;

      // Logo
      const logoSrc = settings.logoUrl || "/icons/icon-192.png";
      const logoImg = await loadImageAsPngDataUrl(logoSrc);
      let textX = margin;
      if (logoImg) {
        pdf.addImage(logoImg.dataUrl, "PNG", margin, y, 16, 16);
        textX = margin + 20;
      }

      const approvedPayments = payments.filter((p) => p.status === "approved");
      const receiptPayment =
        selectedPayment ??
        approvedPayments.find((p) => p.billingMonth === billing.billingMonth) ??
        approvedPayments[0] ??
        null;

      const docTitle =
        docType === "receipt"
          ? "OFFICIAL PAYMENT RECEIPT"
          : docType === "agreement"
            ? "TENANCY AGREEMENT SUMMARY"
            : "OFFICIAL RENT STATEMENT";
      const docRef =
        docType === "receipt"
          ? receiptPayment?.receiptRef || `RCP-${billing.billingMonth.replace("-", "")}`
          : docType === "agreement"
            ? buildAgreementRef(tenant.id, tenant.moveInDate)
            : buildStatementRef(tenant.id, billing.billingMonth);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(14);
      pdf.setTextColor(18, 53, 36);
      pdf.text(settings.agencyName || "Ambua Nest Realty Rent System", textX, y + 5, {
        maxWidth: 105,
      });

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(90, 101, 95);
      let subY = y + 10;
      if (settings.tradingName) {
        pdf.text(`Trading as: ${settings.tradingName}`, textX, subY);
        subY += 4;
      }
      if (settings.address) {
        pdf.text(settings.address, textX, subY, { maxWidth: 100 });
        subY += 4;
      }
      const contactLine = [
        settings.phone ? `Tel: ${settings.phone}` : "",
        settings.email ? settings.email : "",
      ]
        .filter(Boolean)
        .join(" | ");
      if (contactLine) {
        pdf.text(contactLine, textX, subY);
        subY += 4;
      }

      // Right ref box
      pdf.setFillColor(246, 244, 239);
      pdf.setDrawColor(223, 217, 204);
      pdf.roundedRect(130, y - 1, pageW - margin - 130, 22, 2, 2, "FD");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(18, 53, 36);
      pdf.text(docTitle, pageW - margin - 3, y + 5, { align: "right" });
      pdf.setFont("courier", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(20, 28, 24);
      pdf.text(`Ref: ${docRef}`, pageW - margin - 3, y + 10.5, { align: "right" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(90, 101, 95);
      pdf.text(`Issued: ${formatDateDisplay(getTodayDate())}`, pageW - margin - 3, y + 15, {
        align: "right",
      });
      if (docType !== "agreement") {
        pdf.text(`Period: ${formatBillingMonth(billing.billingMonth)}`, pageW - margin - 3, y + 19, {
          align: "right",
        });
      }

      y = Math.max(subY, y + 25) + 4;
      pdf.setDrawColor(223, 217, 204);
      pdf.line(margin, y, pageW - margin, y);
      y += 6;

      // Tenant & unit box
      pdf.setFillColor(252, 251, 248);
      pdf.roundedRect(margin, y, pageW - margin * 2, 24, 2, 2, "FD");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(124, 135, 129);
      pdf.text("TENANT DETAILS", margin + 4, y + 5);
      pdf.text("PROPERTY & UNIT", pageW - margin - 4, y + 5, { align: "right" });

      pdf.setFontSize(10);
      pdf.setTextColor(20, 28, 24);
      pdf.text(tenant.fullName, margin + 4, y + 10.5);
      const unitHeading = `${tenant.plotName || "Property"}${
        tenant.unitNumber ? ` - Unit ${tenant.unitNumber}` : ""
      }`;
      pdf.text(unitHeading, pageW - margin - 4, y + 10.5, { align: "right" });

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(51, 64, 57);
      pdf.text(`Phone: ${tenant.phone}`, margin + 4, y + 15.5);
      if (tenant.nationalId) pdf.text(`ID: ${tenant.nationalId}`, margin + 4, y + 20);
      pdf.text(
        [tenant.unitType, `Move-in: ${formatDateDisplay(tenant.moveInDate)}`]
          .filter(Boolean)
          .join(" | "),
        pageW - margin - 4,
        y + 15.5,
        { align: "right" }
      );
      if (tenant.plotLocation) {
        pdf.text(tenant.plotLocation, pageW - margin - 4, y + 20, { align: "right" });
      }
      y += 32;

      const drawRow = (label: string, val: string, bold = false, bg?: [number, number, number]) => {
        if (bg) {
          pdf.setFillColor(bg[0], bg[1], bg[2]);
          pdf.rect(margin, y - 4.5, pageW - margin * 2, 7.5, "F");
        }
        pdf.setFont("helvetica", bold ? "bold" : "normal");
        pdf.setFontSize(9);
        pdf.setTextColor(20, 28, 24);
        pdf.text(label, margin + 3, y);
        pdf.text(val, pageW - margin - 3, y, { align: "right" });
        pdf.setDrawColor(236, 232, 222);
        pdf.line(margin, y + 3, pageW - margin, y + 3);
        y += 7.5;
      };

      if (docType === "receipt" && receiptPayment) {
        pdf.setFillColor(232, 245, 236);
        pdf.roundedRect(margin, y, pageW - margin * 2, 16, 2, 2, "F");
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8.5);
        pdf.setTextColor(20, 83, 45);
        pdf.text("AMOUNT RECEIVED", margin + 4, y + 6);
        pdf.setFontSize(15);
        pdf.text(formatKsh(receiptPayment.amount, true), margin + 4, y + 12.5);
        pdf.setFontSize(9);
        pdf.text(`STATUS: ${billing.paymentStatus.toUpperCase()}`, pageW - margin - 4, y + 9.5, {
          align: "right",
        });
        y += 24;
        drawRow("Receipt Reference", receiptPayment.receiptRef, true);
        drawRow("Transaction Code", receiptPayment.transactionCode, true);
        drawRow("Payment Method", receiptPayment.paymentMethod);
        drawRow("Payment Date", formatDateDisplay(receiptPayment.paymentDate));
        drawRow("Paid By / Sender", receiptPayment.senderName || tenant.fullName);
        drawRow("Billing Month", formatBillingMonth(receiptPayment.billingMonth));
        drawRow("Total Billed (Month)", formatKsh(billing.totalExpected, true));
        drawRow("Total Paid (Month)", formatKsh(billing.totalPaid, true));
        drawRow(
          billing.creditAmount > 0 ? "Credit / Overpayment" : "Remaining Balance Due",
          formatKsh(billing.creditAmount > 0 ? billing.creditAmount : billing.balanceDue, true),
          true,
          [242, 247, 244]
        );
      } else if (docType === "statement") {
        pdf.setFillColor(18, 53, 36);
        pdf.rect(margin, y - 4, pageW - margin * 2, 7.5, "F");
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8.5);
        pdf.setTextColor(255, 255, 255);
        pdf.text(`CHARGES — ${formatBillingMonth(billing.billingMonth).toUpperCase()}`, margin + 3, y + 0.5);
        pdf.text("AMOUNT", pageW - margin - 3, y + 0.5, { align: "right" });
        y += 8;
        drawRow("Base Monthly Rent", formatKsh(billing.baseRent, true));
        drawRow("Water Bill", formatKsh(billing.waterBill, true));
        drawRow("Electricity Bill", formatKsh(billing.electricityBill, true));
        drawRow("Late Penalty / Fees", formatKsh(billing.penaltyFee, true));
        if (billing.otherCharges > 0) {
          drawRow("Other Charges", formatKsh(billing.otherCharges, true));
        }
        drawRow("Total Expected", formatKsh(billing.totalExpected, true), true, [246, 244, 239]);
        drawRow("Total Approved Payments", `(${formatKsh(billing.totalPaid, true)})`, true);
        drawRow(
          billing.creditAmount > 0 ? "Credit / Overpayment" : "Balance Due",
          formatKsh(billing.creditAmount > 0 ? billing.creditAmount : billing.balanceDue, true),
          true,
          [242, 247, 244]
        );

        y += 6;
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(9);
        pdf.setTextColor(18, 53, 36);
        pdf.text("APPROVED PAYMENT HISTORY", margin, y);
        y += 6;
        if (approvedPayments.length === 0) {
          pdf.setFont("helvetica", "normal");
          pdf.setFontSize(8.5);
          pdf.setTextColor(90, 101, 95);
          pdf.text("No approved payments recorded yet.", margin, y);
          y += 8;
        } else {
          for (const p of approvedPayments.slice(0, 10)) {
            if (y > 220) break;
            drawRow(
              `${formatDateDisplay(p.paymentDate)}  |  ${p.transactionCode}  (${p.paymentMethod}, ${p.billingMonth})`,
              formatKsh(p.amount, true)
            );
          }
        }
      } else {
        drawRow("Move-in Date", formatDateDisplay(tenant.moveInDate), true);
        drawRow("Monthly Base Rent", formatKsh(tenant.rentAmount, true), true);
        drawRow("Security Deposit", formatKsh(tenant.depositAmount, true));
        drawRow(
          "Default Rent Due Day",
          `${formatOrdinal(settings.defaultDueDay || 5)} of each month`
        );
        drawRow("Late Penalty Amount", formatKsh(settings.latePenaltyAmount, true));
        drawRow(
          "Utilities",
          `Water: ${tenant.waterType || "As billed"} | Power: ${tenant.powerType || "As billed"}`
        );
        y += 4;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8.5);
        pdf.setTextColor(51, 64, 57);
        const terms = pdf.splitTextToSize(
          `The Tenant agrees to pay rent and applicable utility charges on or before the ${formatOrdinal(
            settings.defaultDueDay || 5
          )} of each month, maintain the premises in good order, and provide at least one calendar month's written notice prior to vacating.`,
          pageW - margin * 2
        );
        pdf.text(terms, margin, y);
        y += terms.length * 4.5 + 6;
      }

      // Footer / Stamp
      const footerY = Math.max(y + 12, 225);
      if (settings.paymentAccountNumber) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8.5);
        pdf.setTextColor(18, 53, 36);
        pdf.text("PAYMENT DETAILS", margin, footerY + 10);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(20, 28, 24);
        pdf.text(
          `${settings.paymentChannelLabel}: ${settings.paymentAccountNumber}`,
          margin,
          footerY + 15
        );
        if (settings.paymentAccountName) {
          pdf.text(`Account Name: ${settings.paymentAccountName}`, margin, footerY + 19.5);
        }
      }

      const showStamp =
        Boolean(settings.stampUrl) &&
        ((docType === "receipt" && settings.showStampOnReceipts) ||
          (docType === "statement" && settings.showStampOnStatements) ||
          (docType === "agreement" && settings.showStampOnAgreements));

      if (showStamp && settings.stampUrl) {
        const stampImg = await loadImageAsPngDataUrl(settings.stampUrl);
        if (stampImg) {
          const mmSize = Math.min(48, Math.max(18, (settings.stampSizePx || 120) * 0.24));
          pdf.addImage(
            stampImg.dataUrl,
            "PNG",
            pageW - margin - mmSize - 6,
            footerY - mmSize + 24,
            mmSize,
            mmSize
          );
        }
      }

      pdf.setDrawColor(124, 135, 129);
      pdf.line(pageW - margin - 58, footerY + 26, pageW - margin, footerY + 26);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(20, 28, 24);
      pdf.text("Authorized Signatory & Official Stamp", pageW - margin, footerY + 30.5, {
        align: "right",
      });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(90, 101, 95);
      pdf.text(
        `${settings.managerName ? `${settings.managerName} • ` : ""}${
          settings.tradingName || settings.agencyName
        }`,
        pageW - margin,
        footerY + 34.5,
        { align: "right" }
      );

      pdf.save(`${docRef}.pdf`);
      toast(`Downloaded ${docRef}.pdf`, "success");
    } catch (err) {
      console.error(err);
      toast("Could not generate PDF directly. Use Print / Save as PDF instead.", "error");
    } finally {
      setDownloading(false);
    }
  };

  const sheetProps = { docType, tenant, billing, payments, selectedPayment, settings };

  return (
    <>
      <div
        className="no-print fixed inset-0 z-50 flex flex-col bg-forest-950/65 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-label="Official Document Preview"
      >
        {/* Top Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-forest-900 px-4 py-3 text-white sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            {allowSwitchType ? (
              <div className="inline-flex rounded-xl bg-white/10 p-1">
                {(
                  [
                    { id: "statement", label: "Statement", icon: FileText },
                    { id: "receipt", label: "Receipt", icon: Receipt },
                    { id: "agreement", label: "Agreement", icon: ScrollText },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDocType(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        docType === tab.id
                          ? "bg-white text-forest-900 shadow-xs"
                          : "text-emerald-100 hover:bg-white/10"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-sm font-bold capitalize">Official {docType}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? "Exporting..." : "Download PDF"}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brass-500 px-3.5 py-1.5 text-xs font-bold text-forest-950 hover:bg-brass-400"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-emerald-100 hover:bg-white/15"
              aria-label="Close document preview"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Preview */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6" onClick={onClose}>
          <div onClick={(e) => e.stopPropagation()}>
            <OfficialDocumentSheet {...sheetProps} />
          </div>
        </div>
      </div>

      {/* Dedicated Print-Only Portal mounted directly under document.body */}
      {mounted &&
        createPortal(
          <div className="print-only-portal">
            <OfficialDocumentSheet {...sheetProps} />
          </div>,
          document.body
        )}
    </>
  );
}
