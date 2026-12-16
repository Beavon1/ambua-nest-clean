"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/format";
import type {
  PaymentApprovalStatus,
  RentPaymentStatus,
  RequestStatus,
  TenantLifecycleStatus,
  UnitStatus,
} from "@/lib/types";

export function BrandLogo({
  logoUrl,
  agencyName,
  size = "md",
  className,
}: {
  logoUrl: string | null | undefined;
  agencyName: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const dims =
    size === "sm"
      ? "h-8 w-8 rounded-lg"
      : size === "md"
        ? "h-10 w-10 rounded-xl"
        : size === "lg"
          ? "h-14 w-14 rounded-xl"
          : "h-16 w-16 rounded-2xl";

  if (logoUrl) {
    return (
      <div
        className={cn(
          "shrink-0 overflow-hidden border border-white/20 bg-white flex items-center justify-center",
          dims,
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt={`${agencyName} logo`}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "shrink-0 overflow-hidden border border-brass-400/35 bg-forest-950 flex items-center justify-center",
        dims,
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/icon-192.png"
        alt={`${agencyName} emblem`}
        className="h-full w-full object-cover"
      />
    </div>
  );
}

const RENT_STATUS_STYLES: Record<
  RentPaymentStatus,
  { label: string; badge: string; dot: string }
> = {
  paid: {
    label: "Paid",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-600",
  },
  partial: {
    label: "Partial",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  unpaid: {
    label: "Unpaid",
    badge: "bg-red-50 text-red-800 border-red-200",
    dot: "bg-red-600",
  },
  overpaid: {
    label: "Overpaid",
    badge: "bg-sky-50 text-sky-800 border-sky-200",
    dot: "bg-sky-600",
  },
};

export function RentStatusBadge({
  status,
  className,
}: {
  status: RentPaymentStatus;
  className?: string;
}) {
  const s = RENT_STATUS_STYLES[status] ?? RENT_STATUS_STYLES.unpaid;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        s.badge,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} />
      {s.label}
    </span>
  );
}

export function LifecycleBadge({ status }: { status: TenantLifecycleStatus }) {
  if (status === "notice") {
    return (
      <span className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-xs font-semibold text-orange-800">
        On Notice
      </span>
    );
  }
  if (status === "vacated") {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
        Vacated
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-forest-100 bg-forest-50 px-2 py-0.5 text-xs font-semibold text-forest-800">
      Active
    </span>
  );
}

export function UnitStatusBadge({ status }: { status: UnitStatus }) {
  return status === "occupied" ? (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
      Occupied
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Vacant
    </span>
  );
}

export function ApprovalBadge({ status }: { status: PaymentApprovalStatus }) {
  if (status === "approved") {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
        Approved
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        Pending Approval
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-800">
      Rejected
    </span>
  );
}

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const map: Record<RequestStatus, { label: string; cls: string }> = {
    open: { label: "Open", cls: "border-amber-200 bg-amber-50 text-amber-800" },
    in_progress: { label: "In Progress", cls: "border-sky-200 bg-sky-50 text-sky-800" },
    resolved: { label: "Resolved", cls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
    dismissed: { label: "Dismissed", cls: "border-slate-200 bg-slate-100 text-slate-600" },
  };
  const item = map[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        item.cls
      )}
    >
      {item.label}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = "max-w-xl",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-forest-950/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        className={cn(
          "relative z-10 flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-cream-300 bg-white shadow-2xl sm:rounded-2xl",
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-cream-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-ink-900 sm:text-lg">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-500 sm:text-sm">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-500 transition hover:bg-cream-100 hover:text-ink-900"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  danger = false,
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-sm leading-relaxed text-ink-700">{description}</p>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="rounded-xl border border-cream-300 bg-white px-4 py-2 text-sm font-semibold text-ink-700 hover:bg-cream-100"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={cn(
            "rounded-xl px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-60",
            danger ? "bg-red-700 hover:bg-red-800" : "bg-forest-900 hover:bg-forest-800"
          )}
        >
          {loading ? "Please wait..." : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actions,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-cream-300 bg-cream-50 px-6 py-12 text-center",
        className
      )}
    >
      <div className="mb-4 flex h-13 w-13 items-center justify-center rounded-2xl border border-forest-100 bg-forest-50 text-forest-800">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-base font-bold text-ink-900">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-500">{description}</p>
      {actions && <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">{actions}</div>}
    </div>
  );
}
