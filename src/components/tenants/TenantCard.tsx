"use client";

import React from "react";
import {
  Banknote,
  BellRing,
  Building2,
  Copy,
  DoorOpen,
  Droplets,
  FileCheck2,
  FileText,
  KeyRound,
  MessageCircle,
  MessageSquare,
  Pencil,
  Phone,
  SlidersHorizontal,
  Trash2,
  Zap,
} from "lucide-react";
import { useBranding, useToast } from "@/components/providers/AppProviders";
import { LifecycleBadge, RentStatusBadge } from "@/components/ui/primitives";
import {
  buildSmsHref,
  buildTelHref,
  buildTenantReminderOrReceiptMessage,
  buildWhatsAppHref,
  formatDateDisplay,
  formatKsh,
} from "@/lib/format";
import type { TenantDTO } from "@/lib/types";

export interface TenantCardActions {
  onEdit: (t: TenantDTO) => void;
  onEditBill: (t: TenantDTO) => void;
  onCollectPayment: (t: TenantDTO) => void;
  onOpenStatement: (t: TenantDTO) => void;
  onVacateNotice: (t: TenantDTO) => void;
  onMarkVacant: (t: TenantDTO) => void;
  onReceiptMessage: (t: TenantDTO) => void;
  onDelete?: (t: TenantDTO) => void;
}

export function TenantCard({
  tenant,
  actions,
}: {
  tenant: TenantDTO;
  actions: TenantCardActions;
}) {
  const { settings } = useBranding();
  const { toast } = useToast();
  const b = tenant.billing;
  const reminderOrReceipt = buildTenantReminderOrReceiptMessage(tenant, settings);

  const copyAccessCode = async () => {
    try {
      await navigator.clipboard.writeText(tenant.accessCode);
      toast(`Copied access code ${tenant.accessCode}`, "success");
    } catch {
      toast(`Access code: ${tenant.accessCode}`, "info");
    }
  };

  return (
    <article className="flex flex-col rounded-2xl border border-cream-300 bg-white p-4 shadow-[0_1px_2px_rgba(18,53,36,0.04)] transition hover:border-forest-700/35 sm:p-5">
      {/* Top Row: Identity & Status */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-bold text-ink-900">{tenant.fullName}</h3>
            <RentStatusBadge status={b.paymentStatus} />
            {b.isOverdue && (
              <span className="inline-flex items-center rounded-full border border-red-300 bg-red-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                Overdue
              </span>
            )}
            {tenant.status !== "active" && <LifecycleBadge status={tenant.status} />}
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
            <span className="inline-flex items-center gap-1 font-semibold text-forest-900">
              <Building2 className="h-3.5 w-3.5 text-forest-700" />
              {tenant.plotName || "Unassigned"}
              {tenant.unitNumber ? ` • Unit ${tenant.unitNumber}` : ""}
            </span>
            {tenant.unitType && (
              <span className="rounded-md bg-cream-100 px-2 py-0.5 text-[11px] font-medium text-ink-700">
                {tenant.unitType}
              </span>
            )}
            {tenant.waterType && (
              <span className="inline-flex items-center gap-1 text-[11px]">
                <Droplets className="h-3 w-3 text-sky-600" />
                {tenant.waterType}
              </span>
            )}
            {tenant.powerType && (
              <span className="inline-flex items-center gap-1 text-[11px]">
                <Zap className="h-3 w-3 text-amber-600" />
                {tenant.powerType}
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-500">
            <span>{tenant.phone}</span>
            {tenant.nationalId && <span>ID: {tenant.nationalId}</span>}
            <span>Move-in: {formatDateDisplay(tenant.moveInDate)}</span>
            <button
              type="button"
              onClick={() => void copyAccessCode()}
              className="inline-flex items-center gap-1 rounded border border-cream-300 bg-cream-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-forest-900 hover:bg-forest-50"
              title="Copy Tenant Portal Access Code"
            >
              <KeyRound className="h-2.5 w-2.5" />
              {tenant.accessCode}
              <Copy className="h-2.5 w-2.5 opacity-60" />
            </button>
          </div>

          {tenant.status === "notice" && (
            <p className="mt-2 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] text-orange-900">
              <strong>Notice active</strong>
              {tenant.expectedVacateDate
                ? ` — expected vacate ${formatDateDisplay(tenant.expectedVacateDate)}`
                : ""}
              {tenant.noticeReason ? ` (${tenant.noticeReason})` : ""}
            </p>
          )}
        </div>

        {/* Right Balance Callout */}
        <div className="shrink-0 rounded-xl border border-cream-200 bg-cream-50 px-3.5 py-2 text-right">
          <p className="text-[10px] font-bold tracking-wider text-ink-400 uppercase">
            {b.creditAmount > 0 ? "Credit / Overpaid" : "Balance Due"}
          </p>
          <p
            className={`text-lg font-extrabold tabular-nums ${
              b.creditAmount > 0
                ? "text-sky-700"
                : b.balanceDue > 0
                  ? "text-red-700"
                  : "text-emerald-700"
            }`}
          >
            {b.creditAmount > 0 ? formatKsh(b.creditAmount) : formatKsh(b.balanceDue)}
          </p>
          {b.pendingPaid > 0 && (
            <p className="text-[10px] font-semibold text-amber-700 tabular-nums">
              +{formatKsh(b.pendingPaid)} pending approval
            </p>
          )}
        </div>
      </div>

      {/* Monthly Breakdown Strip */}
      <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl border border-cream-200 bg-cream-50/70 p-2.5 text-xs sm:grid-cols-6">
        <div>
          <span className="block text-[10px] font-medium text-ink-400">Rent</span>
          <span className="font-semibold text-ink-900 tabular-nums">{formatKsh(b.baseRent)}</span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-ink-400">Water</span>
          <span className="font-semibold text-ink-900 tabular-nums">{formatKsh(b.waterBill)}</span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-ink-400">Power</span>
          <span className="font-semibold text-ink-900 tabular-nums">
            {formatKsh(b.electricityBill)}
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-ink-400">Penalty</span>
          <span className="font-semibold text-ink-900 tabular-nums">{formatKsh(b.penaltyFee)}</span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-ink-400">Expected</span>
          <span className="font-bold text-ink-900 tabular-nums">{formatKsh(b.totalExpected)}</span>
        </div>
        <div>
          <span className="block text-[10px] font-medium text-ink-400">Paid</span>
          <span className="font-bold text-emerald-700 tabular-nums">{formatKsh(b.totalPaid)}</span>
        </div>
      </div>

      {/* All Quick Tenant Actions */}
      <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-cream-200 pt-3">
        <button
          type="button"
          onClick={() => actions.onCollectPayment(tenant)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-forest-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-forest-800"
        >
          <Banknote className="h-3.5 w-3.5 text-brass-400" />
          Collect Payment
        </button>

        <button
          type="button"
          onClick={() => actions.onOpenStatement(tenant)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-forest-200 bg-forest-50 px-2.5 py-1.5 text-xs font-semibold text-forest-900 transition hover:bg-forest-100"
        >
          <FileText className="h-3.5 w-3.5" />
          Statement
        </button>

        <button
          type="button"
          onClick={() => actions.onReceiptMessage(tenant)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cream-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-800 transition hover:bg-cream-100"
          title="Auto-Generated Full-Payment Receipt Message"
        >
          <FileCheck2 className="h-3.5 w-3.5 text-forest-700" />
          Receipt Msg
        </button>

        <a
          href={buildTelHref(tenant.phone)}
          className="inline-flex items-center gap-1 rounded-lg border border-cream-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-800 transition hover:bg-cream-100"
        >
          <Phone className="h-3.5 w-3.5 text-forest-700" />
          Call
        </a>

        <a
          href={buildWhatsAppHref(tenant.phone, reminderOrReceipt)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp
        </a>

        <a
          href={buildSmsHref(tenant.phone, reminderOrReceipt)}
          className="inline-flex items-center gap-1 rounded-lg border border-cream-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-800 transition hover:bg-cream-100"
        >
          <MessageSquare className="h-3.5 w-3.5 text-sky-700" />
          SMS
        </a>

        <button
          type="button"
          onClick={() => actions.onEdit(tenant)}
          className="inline-flex items-center gap-1 rounded-lg border border-cream-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:bg-cream-100"
        >
          <Pencil className="h-3.5 w-3.5" />
          Edit
        </button>

        <button
          type="button"
          onClick={() => actions.onEditBill(tenant)}
          className="inline-flex items-center gap-1 rounded-lg border border-cream-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:bg-cream-100"
          title="Adjust this month's rent, water, electricity, or penalty"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Bills
        </button>

        {tenant.status !== "vacated" && (
          <>
            <button
              type="button"
              onClick={() => actions.onVacateNotice(tenant)}
              className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-800 transition hover:bg-orange-100"
            >
              <BellRing className="h-3.5 w-3.5" />
              Vacate/Notice
            </button>

            <button
              type="button"
              onClick={() => actions.onMarkVacant(tenant)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <DoorOpen className="h-3.5 w-3.5" />
              Mark Vacant
            </button>
          </>
        )}

        {actions.onDelete && (
          <button
            type="button"
            onClick={() => actions.onDelete?.(tenant)}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50"
            aria-label={`Delete ${tenant.fullName}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </article>
  );
}
