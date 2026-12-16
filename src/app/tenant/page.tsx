"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BellRing,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Droplets,
  FileText,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Printer,
  ScrollText,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from "lucide-react";
import {
  OfficialDocumentModal,
  type OfficialDocType,
} from "@/components/documents/OfficialDocumentModal";
import { useBranding, usePwa, useToast } from "@/components/providers/AppProviders";
import { InstallGuideModal } from "@/components/pwa/InstallPromptBanner";
import {
  ApprovalBadge,
  BrandLogo,
  LifecycleBadge,
  Modal,
  RentStatusBadge,
  RequestStatusBadge,
} from "@/components/ui/primitives";
import { PAYMENT_METHODS } from "@/lib/constants";
import {
  formatBillingMonth,
  formatDateDisplay,
  formatKsh,
  formatOrdinal,
  getCurrentMonth,
  getTodayDate,
} from "@/lib/format";
import { fetchWithOfflineCache, removeCachedData } from "@/lib/offline-cache";
import { parsePaymentSms } from "@/lib/sms-parser";
import type { PaymentDTO, TenantPortalResponseDTO } from "@/lib/types";

export default function TenantPortalPage() {
  const { settings: globalSettings } = useBranding();
  const { isStandalone, triggerInstall } = usePwa();
  const { toast } = useToast();

  const [fromManager, setFromManager] = useState(false);
  const [checking, setChecking] = useState(true);
  const [portal, setPortal] = useState<TenantPortalResponseDTO | null>(null);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);

  // Login state
  const [loginMode, setLoginMode] = useState<"phone_unit" | "code">("phone_unit");
  const [phone, setPhone] = useState("");
  const [unitNumber, setUnitNumber] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  // Payment confirmation modal
  const [payOpen, setPayOpen] = useState(false);
  const [rawSms, setRawSms] = useState("");
  const [parseNote, setParseNote] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("M-Pesa");
  const [payCode, setPayCode] = useState("");
  const [paySender, setPaySender] = useState("");
  const [payDate, setPayDate] = useState(getTodayDate());
  const [payMonth, setPayMonth] = useState(getCurrentMonth());
  const [payNotes, setPayNotes] = useState("");
  const [payError, setPayError] = useState("");
  const [submittingPay, setSubmittingPay] = useState(false);

  // Maintenance / Notice modal
  const [reqOpen, setReqOpen] = useState(false);
  const [reqType, setReqType] = useState<"maintenance" | "notice">("maintenance");
  const [reqPriority, setReqPriority] = useState<"low" | "normal" | "urgent">("normal");
  const [reqSubject, setReqSubject] = useState("");
  const [reqDesc, setReqDesc] = useState("");
  const [reqDate, setReqDate] = useState("");
  const [reqError, setReqError] = useState("");
  const [submittingReq, setSubmittingReq] = useState(false);

  // Official document modal
  const [docModal, setDocModal] = useState<{
    open: boolean;
    type: OfficialDocType;
    payment: PaymentDTO | null;
  }>({ open: false, type: "statement", payment: null });

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        setFromManager(window.sessionStorage.getItem("anr_from_manager") === "1");
      } catch {
        // Ignore
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const loadPortal = useCallback(async (month: string) => {
    setChecking(true);
    try {
      const res = await fetchWithOfflineCache<TenantPortalResponseDTO>(
        `/api/tenant-portal/me?month=${encodeURIComponent(month)}`,
        `tenant_portal_me:${month}`
      );
      setPortal(res.data);
    } catch {
      setPortal(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadPortal(selectedMonth);
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadPortal, selectedMonth]);

  // Always prefer live globalSettings so branding/stamp edits update immediately
  const settings = globalSettings.updatedAt >= (portal?.settings?.updatedAt ?? "")
    ? globalSettings
    : portal?.settings ?? globalSettings;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setLoggingIn(true);
    try {
      const payload =
        loginMode === "code"
          ? { mode: "code", accessCode: accessCode.trim().toUpperCase() }
          : { mode: "phone_unit", phone: phone.trim(), unitNumber: unitNumber.trim() };
      const res = await fetch("/api/tenant-portal/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in failed.");
      toast(`Welcome, ${data.tenantName}!`, "success");
      await loadPortal(selectedMonth);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/tenant-portal/logout", { method: "POST" }).catch(() => undefined);
    await removeCachedData("tenant_portal_me:");
    setPortal(null);
    setPhone("");
    setUnitNumber("");
    setAccessCode("");
    toast("Signed out of Tenant Portal.", "info");
  };

  const openPayModal = () => {
    setRawSms("");
    setParseNote("");
    setPayAmount(portal && portal.billing.balanceDue > 0 ? String(portal.billing.balanceDue) : "");
    setPayMethod("M-Pesa");
    setPayCode("");
    setPaySender(portal?.tenant.fullName ?? "");
    setPayDate(getTodayDate());
    setPayMonth(portal?.billingMonth ?? getCurrentMonth());
    setPayNotes("");
    setPayError("");
    setPayOpen(true);
  };

  const handleExtractSms = (text: string) => {
    const parsed = parsePaymentSms(text);
    if (parsed.confidence === "none") {
      setParseNote("Could not extract details automatically. Please fill the fields below.");
      return;
    }
    const found: string[] = [];
    if (parsed.transactionCode) {
      setPayCode(parsed.transactionCode);
      found.push(parsed.transactionCode);
    }
    if (parsed.amount !== null) {
      setPayAmount(String(parsed.amount));
      found.push(formatKsh(parsed.amount));
    }
    if (parsed.senderName) setPaySender(parsed.senderName);
    if (parsed.paymentDate) setPayDate(parsed.paymentDate);
    setPayMethod(parsed.paymentMethod);
    setParseNote(`Extracted: ${found.join(" • ")}`);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayError("");
    setSubmittingPay(true);
    try {
      const res = await fetch("/api/tenant-portal/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billingMonth: payMonth,
          amount: Number(payAmount),
          paymentMethod: payMethod,
          transactionCode: payCode.trim().toUpperCase(),
          senderName: paySender,
          paymentDate: payDate,
          rawSms,
          notes: payNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit payment confirmation.");
      toast("Payment confirmation sent for manager approval!", "success");
      setPayOpen(false);
      await loadPortal(selectedMonth);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqError("");
    setSubmittingReq(true);
    try {
      const res = await fetch("/api/tenant-portal/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: reqType,
          priority: reqPriority,
          subject: reqSubject,
          description: reqDesc,
          preferredDate: reqDate || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit request.");
      toast(
        reqType === "notice" ? "Notice sent to management." : "Maintenance issue reported.",
        "success"
      );
      setReqOpen(false);
      setReqSubject("");
      setReqDesc("");
      setReqDate("");
      await loadPortal(selectedMonth);
    } catch (err) {
      setReqError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmittingReq(false);
    }
  };

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      toast(`${label} copied.`, "success");
    } catch {
      // Ignore
    }
  };

  return (
    <div className="app-shell-root min-h-screen bg-cream-100 text-ink-900">
      {/* Editable Agency Banner Photo & Logo Header (Zero manager stats or other tenants) */}
      <header className="no-print relative overflow-hidden bg-forest-900 text-white">
        {settings.bannerUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={settings.bannerUrl}
            alt={`${settings.agencyName} banner`}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}
        <div
          className={`absolute inset-0 ${
            settings.bannerUrl
              ? "bg-gradient-to-r from-forest-950/92 via-forest-900/80 to-forest-950/60"
              : "bg-gradient-to-br from-forest-950 via-forest-900 to-forest-800"
          }`}
        />

        <div className="relative z-10 mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brass-400/40 bg-forest-950/50 px-3 py-1 text-[11px] font-semibold text-brass-100 backdrop-blur-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-brass-400" />
              Official Tenant Portal
            </span>
            <div className="flex items-center gap-2">
              {!isStandalone && (
                <button
                  type="button"
                  onClick={() => void triggerInstall()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  Install App
                </button>
              )}
              {fromManager && (
                <Link
                  href="/"
                  onClick={() => {
                    try {
                      window.sessionStorage.removeItem("anr_from_manager");
                    } catch {
                      // Ignore
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-forest-900 hover:bg-cream-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Manager View
                </Link>
              )}
              {portal && (
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <BrandLogo
              logoUrl={settings.logoUrl}
              agencyName={settings.agencyName}
              size="xl"
              className="shadow-lg ring-2 ring-white/30"
            />
            <div className="min-w-0">
              <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                {settings.agencyName}
              </h1>
              {settings.tradingName && (
                <p className="text-xs font-semibold text-brass-400">{settings.tradingName}</p>
              )}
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
                {settings.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-brass-400" />
                    {settings.email}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 pb-16 sm:px-6">
        {checking && !portal ? (
          <div className="mx-auto max-w-md space-y-3 rounded-2xl border border-cream-300 bg-white p-8">
            <div className="h-5 w-1/2 animate-pulse rounded bg-cream-200" />
            <div className="h-10 animate-pulse rounded-xl bg-cream-100" />
            <div className="h-10 animate-pulse rounded-xl bg-cream-100" />
          </div>
        ) : !portal ? (
          /* Tenant Sign-In Card */
          <div className="mx-auto max-w-md rounded-2xl border border-cream-300 bg-white p-6 shadow-sm sm:p-7">
            <h2 className="text-lg font-extrabold text-ink-900">Access Your Tenant Account</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-500">
              View your monthly rent &amp; utility breakdown, download official stamped receipts and
              statements, submit M-Pesa payment confirmations, or report maintenance issues.
            </p>

            <div className="mt-4 grid grid-cols-2 rounded-xl bg-cream-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setLoginMode("phone_unit");
                  setLoginError("");
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  loginMode === "phone_unit"
                    ? "bg-forest-900 text-white shadow-xs"
                    : "text-ink-700"
                }`}
              >
                Phone + Unit No.
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMode("code");
                  setLoginError("");
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  loginMode === "code" ? "bg-forest-900 text-white shadow-xs" : "text-ink-700"
                }`}
              >
                Access Code
              </button>
            </div>

            <form onSubmit={handleLogin} className="mt-4 space-y-3.5">
              {loginError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                  {loginError}
                </div>
              )}

              {loginMode === "phone_unit" ? (
                <>
                  <div>
                    <label className="field-label">Registered Phone Number</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="07XX XXX XXX or +254..."
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label">House / Unit Number</label>
                    <input
                      type="text"
                      required
                      value={unitNumber}
                      onChange={(e) => setUnitNumber(e.target.value)}
                      placeholder="Enter your assigned unit number"
                      className="field-input"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="field-label">Unique Tenant Access Code</label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-400" />
                    <input
                      type="text"
                      required
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                      placeholder="ANR-XXXXXX"
                      className="field-input pl-9 font-mono uppercase tracking-wider"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full rounded-xl bg-forest-900 py-2.5 text-sm font-bold text-white transition hover:bg-forest-800 disabled:opacity-60"
              >
                {loggingIn ? "Signing in..." : "Open My Tenant Dashboard"}
              </button>
            </form>

            <p className="mt-4 text-center text-[11px] text-ink-400">
              For your privacy, only your own tenancy and payment records are displayed. Contact{" "}
              {settings.phone || "your property manager"} if you need your access code.
            </p>
          </div>
        ) : (
          /* Personalized Tenant Dashboard */
          <div className="space-y-5">
            {/* Welcome & Month Selector */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cream-300 bg-white p-4 sm:p-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold text-ink-900">
                    Welcome, {portal.tenant.fullName}
                  </h2>
                  <LifecycleBadge status={portal.tenant.status} />
                  <RentStatusBadge status={portal.billing.paymentStatus} />
                </div>
                <p className="mt-0.5 text-xs text-ink-500">
                  Private tenancy account • {portal.tenant.phone}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-ink-500">Billing Month:</label>
                <select
                  value={portal.billingMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="field-input w-auto"
                >
                  {portal.availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatBillingMonth(m)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Assigned Unit & Lease Summary */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-cream-300 bg-white p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-500">
                  <Building2 className="h-3.5 w-3.5 text-forest-700" />
                  Assigned Plot
                </p>
                <p className="mt-1 truncate text-sm font-bold text-ink-900">
                  {portal.tenant.plotName || "—"}
                </p>
                {portal.tenant.plotLocation && (
                  <p className="truncate text-[11px] text-ink-500">{portal.tenant.plotLocation}</p>
                )}
              </div>
              <div className="rounded-2xl border border-cream-300 bg-white p-4">
                <p className="text-[11px] font-semibold text-ink-500">House / Unit Number</p>
                <p className="mt-1 text-lg font-extrabold text-forest-900">
                  {portal.tenant.unitNumber || "—"}
                </p>
                <p className="flex items-center gap-2 text-[10px] text-ink-500">
                  {portal.tenant.waterType && (
                    <span className="inline-flex items-center gap-0.5">
                      <Droplets className="h-2.5 w-2.5 text-sky-600" />
                      {portal.tenant.waterType}
                    </span>
                  )}
                  {portal.tenant.powerType && (
                    <span className="inline-flex items-center gap-0.5">
                      <Zap className="h-2.5 w-2.5 text-amber-600" />
                      {portal.tenant.powerType}
                    </span>
                  )}
                </p>
              </div>
              <div className="rounded-2xl border border-cream-300 bg-white p-4">
                <p className="text-[11px] font-semibold text-ink-500">Unit Type</p>
                <p className="mt-1 text-sm font-bold text-ink-900">
                  {portal.tenant.unitType || "—"}
                </p>
                <p className="text-[11px] text-ink-500 tabular-nums">
                  Deposit: {formatKsh(portal.tenant.depositAmount)}
                </p>
              </div>
              <div className="rounded-2xl border border-cream-300 bg-white p-4">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-500">
                  <Calendar className="h-3.5 w-3.5 text-forest-700" />
                  Lease / Move-in Date
                </p>
                <p className="mt-1 text-sm font-bold text-ink-900">
                  {formatDateDisplay(portal.tenant.moveInDate)}
                </p>
                <p className="text-[11px] text-ink-500">
                  Due: {formatOrdinal(settings.defaultDueDay || 5)} monthly
                </p>
              </div>
            </div>

            {/* Current Month Breakdown + Quick Actions */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <section className="rounded-2xl border border-cream-300 bg-white p-5 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-200 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-ink-900">
                      {formatBillingMonth(portal.billingMonth)} Breakdown
                    </h3>
                    <p className="text-xs text-ink-500">
                      Rent, utilities, penalties, and verified payments
                    </p>
                  </div>
                  <RentStatusBadge status={portal.billing.paymentStatus} className="px-3 py-1" />
                </div>

                <dl className="mt-3 divide-y divide-cream-200 text-sm">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-ink-600">Base Rent</dt>
                    <dd className="font-semibold text-ink-900 tabular-nums">
                      {formatKsh(portal.billing.baseRent)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-ink-600">Water Bill</dt>
                    <dd className="font-semibold text-ink-900 tabular-nums">
                      {formatKsh(portal.billing.waterBill)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-ink-600">Electricity Bill</dt>
                    <dd className="font-semibold text-ink-900 tabular-nums">
                      {formatKsh(portal.billing.electricityBill)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-ink-600">Penalties</dt>
                    <dd className="font-semibold text-ink-900 tabular-nums">
                      {formatKsh(portal.billing.penaltyFee)}
                    </dd>
                  </div>
                  {portal.billing.otherCharges > 0 && (
                    <div className="flex justify-between py-2.5">
                      <dt className="text-ink-600">Other Charges</dt>
                      <dd className="font-semibold text-ink-900 tabular-nums">
                        {formatKsh(portal.billing.otherCharges)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between py-2.5 font-bold">
                    <dt className="text-ink-900">Total Billed</dt>
                    <dd className="text-ink-900 tabular-nums">
                      {formatKsh(portal.billing.totalExpected)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="font-semibold text-emerald-800">Total Paid (Approved)</dt>
                    <dd className="font-bold text-emerald-700 tabular-nums">
                      {formatKsh(portal.billing.totalPaid)}
                    </dd>
                  </div>
                  {portal.billing.pendingPaid > 0 && (
                    <div className="flex justify-between py-2 text-xs text-amber-800">
                      <dt>Awaiting Manager Approval</dt>
                      <dd className="font-semibold tabular-nums">
                        {formatKsh(portal.billing.pendingPaid)}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="mt-3 flex items-center justify-between rounded-xl bg-forest-50 px-4 py-3">
                  <span className="text-sm font-bold text-forest-900">
                    {portal.billing.creditAmount > 0
                      ? "Overpaid / Credit Balance"
                      : "Remaining Balance Due"}
                  </span>
                  <span
                    className={`text-xl font-extrabold tabular-nums ${
                      portal.billing.creditAmount > 0
                        ? "text-sky-700"
                        : portal.billing.balanceDue > 0
                          ? "text-red-700"
                          : "text-emerald-700"
                    }`}
                  >
                    {portal.billing.creditAmount > 0
                      ? formatKsh(portal.billing.creditAmount)
                      : formatKsh(portal.billing.balanceDue)}
                  </span>
                </div>
              </section>

              {/* Actions & How to Pay */}
              <aside className="space-y-4">
                <div className="space-y-2.5 rounded-2xl border border-cream-300 bg-white p-5">
                  <h3 className="text-sm font-bold text-ink-900">Tenant Actions</h3>
                  <button
                    type="button"
                    onClick={openPayModal}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-forest-800"
                  >
                    <Send className="h-4 w-4 text-brass-400" />
                    Send Payment Confirmation / M-Pesa Code
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocModal({ open: true, type: "statement", payment: null })}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-forest-200 bg-forest-50 px-4 py-2.5 text-xs font-bold text-forest-900 transition hover:bg-forest-100"
                  >
                    <FileText className="h-4 w-4" />
                    Official Statement &amp; Receipt (PDF)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocModal({ open: true, type: "agreement", payment: null })}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-cream-300 bg-white px-4 py-2 text-xs font-semibold text-ink-800 transition hover:bg-cream-100"
                  >
                    <ScrollText className="h-4 w-4 text-forest-700" />
                    Tenancy Agreement Summary
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReqError("");
                      setReqOpen(true);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs font-bold text-orange-900 transition hover:bg-orange-100"
                  >
                    <Wrench className="h-4 w-4" />
                    Report Maintenance Issue / Send Notice
                  </button>
                </div>

                {settings.paymentAccountNumber && (
                  <div className="rounded-2xl border border-forest-100 bg-forest-900 p-5 text-white">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brass-400 uppercase">
                      <CreditCard className="h-3.5 w-3.5" />
                      How to Pay
                    </p>
                    <p className="mt-2 text-xs text-emerald-100/80">
                      {settings.paymentChannelLabel}
                    </p>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="font-mono text-lg font-extrabold tracking-wide">
                        {settings.paymentAccountNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(settings.paymentAccountNumber, "Account number")
                        }
                        className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
                        aria-label="Copy account number"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {settings.paymentAccountName && (
                      <p className="mt-1.5 text-xs text-emerald-100">
                        Account Name: <strong>{settings.paymentAccountName}</strong>
                      </p>
                    )}
                    {portal.tenant.unitNumber && (
                      <p className="mt-0.5 text-[11px] text-emerald-200/80">
                        Use Unit <strong>{portal.tenant.unitNumber}</strong> as your reference.
                      </p>
                    )}
                  </div>
                )}
              </aside>
            </div>

            {/* Payment History Ledger */}
            <section className="overflow-hidden rounded-2xl border border-cream-300 bg-white">
              <div className="flex items-center justify-between border-b border-cream-200 px-5 py-4">
                <h3 className="text-base font-bold text-ink-900">Payment History Ledger</h3>
                <span className="text-xs text-ink-500 tabular-nums">
                  {portal.payments.length}{" "}
                  {portal.payments.length === 1 ? "record" : "records"}
                </span>
              </div>
              {portal.payments.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-ink-500">
                  No payments recorded yet. Once you pay, click &ldquo;Send Payment Confirmation /
                  M-Pesa Code&rdquo; above to notify management.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-cream-200 bg-cream-50 text-[11px] font-bold text-ink-500 uppercase">
                        <th className="px-5 py-2.5">Date</th>
                        <th className="px-3 py-2.5">Transaction Code</th>
                        <th className="px-3 py-2.5">Method</th>
                        <th className="px-3 py-2.5">Period</th>
                        <th className="px-3 py-2.5 text-right">Amount</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-5 py-2.5 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cream-200">
                      {portal.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-5 py-3 whitespace-nowrap font-medium">
                            {formatDateDisplay(p.paymentDate)}
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-mono font-bold text-forest-900">
                              {p.transactionCode}
                            </p>
                            <p className="font-mono text-[10px] text-ink-400">{p.receiptRef}</p>
                          </td>
                          <td className="px-3 py-3">{p.paymentMethod}</td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {formatBillingMonth(p.billingMonth)}
                          </td>
                          <td className="px-3 py-3 text-right font-bold text-ink-900 tabular-nums">
                            {formatKsh(p.amount)}
                          </td>
                          <td className="px-3 py-3">
                            <ApprovalBadge status={p.status} />
                            {p.rejectionReason && (
                              <p className="mt-0.5 text-[10px] text-red-700">
                                {p.rejectionReason}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right">
                            {p.status === "approved" ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDocModal({ open: true, type: "receipt", payment: p })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-forest-200 bg-forest-50 px-2.5 py-1 text-[11px] font-semibold text-forest-900 hover:bg-forest-100"
                              >
                                <Printer className="h-3 w-3" />
                                Receipt
                              </button>
                            ) : (
                              <span className="text-[11px] text-ink-400">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* My Maintenance Requests & Notices */}
            <section className="rounded-2xl border border-cream-300 bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-bold text-ink-900">
                  My Maintenance Issues &amp; Notices
                </h3>
                <button
                  type="button"
                  onClick={() => setReqOpen(true)}
                  className="text-xs font-semibold text-forest-800 underline"
                >
                  + New Request
                </button>
              </div>
              {portal.requests.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-500">
                  You have not submitted any maintenance issues or notices.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {portal.requests.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-cream-200 bg-cream-50/70 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-ink-900">
                          {r.type === "notice" ? (
                            <BellRing className="h-3.5 w-3.5 text-orange-600" />
                          ) : (
                            <Wrench className="h-3.5 w-3.5 text-forest-700" />
                          )}
                          {r.subject}
                        </span>
                        <RequestStatusBadge status={r.status} />
                      </div>
                      <p className="mt-1 text-ink-700">{r.description}</p>
                      <p className="mt-1 text-[10px] text-ink-400">
                        Submitted {formatDateDisplay(r.createdAt)}
                        {r.preferredDate ? ` • Date: ${formatDateDisplay(r.preferredDate)}` : ""}
                      </p>
                      {r.managerResponse && (
                        <p className="mt-2 rounded-lg border border-forest-100 bg-white px-2.5 py-1.5 text-forest-900">
                          <strong>Management reply:</strong> {r.managerResponse}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Submit Payment Confirmation Modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Send Payment Confirmation"
        subtitle="Paste your M-Pesa/Bank SMS or enter the transaction code for manager approval."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmitPayment} className="space-y-3.5">
          <div className="rounded-xl border border-forest-100 bg-forest-50 p-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-forest-900">
                <Sparkles className="h-3.5 w-3.5 text-brass-500" />
                Paste M-Pesa / Bank SMS (Optional)
              </span>
              <button
                type="button"
                disabled={!rawSms.trim()}
                onClick={() => handleExtractSms(rawSms)}
                className="rounded-md bg-forest-900 px-2 py-0.5 text-[11px] font-semibold text-white disabled:opacity-40"
              >
                Auto-Fill
              </button>
            </div>
            <textarea
              rows={2}
              value={rawSms}
              onChange={(e) => setRawSms(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData("text");
                if (pasted) window.setTimeout(() => handleExtractSms(pasted), 20);
              }}
              placeholder="Paste your confirmation message here..."
              className="field-input text-xs"
            />
            {parseNote && (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-800">
                <CheckCircle2 className="h-3 w-3" />
                {parseNote}
              </p>
            )}
          </div>

          {payError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
              {payError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Transaction Code *</label>
              <input
                type="text"
                required
                value={payCode}
                onChange={(e) => setPayCode(e.target.value.toUpperCase())}
                placeholder="M-Pesa / Bank Ref"
                className="field-input font-mono uppercase"
              />
            </div>
            <div>
              <label className="field-label">Amount Paid (KSh) *</label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="field-input tabular-nums"
              />
            </div>
            <div>
              <label className="field-label">Payment Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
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
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Billing Month *</label>
              <input
                type="month"
                required
                value={payMonth}
                onChange={(e) => setPayMonth(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Sender Name</label>
              <input
                type="text"
                value={paySender}
                onChange={(e) => setPaySender(e.target.value)}
                className="field-input"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Note (Optional)</label>
            <input
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder="e.g. Paid rent + water bill"
              className="field-input"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-cream-200 pt-3">
            <button
              type="button"
              onClick={() => setPayOpen(false)}
              className="rounded-xl border border-cream-300 px-4 py-2 text-sm font-semibold text-ink-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingPay}
              className="rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
            >
              {submittingPay ? "Submitting..." : "Submit for Approval"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Report Maintenance / Send Notice Modal */}
      <Modal
        open={reqOpen}
        onClose={() => setReqOpen(false)}
        title="Report Maintenance Issue / Send Notice"
        subtitle="Send a message directly to your property manager."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmitRequest} className="space-y-3.5">
          {reqError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
              {reqError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-cream-100 p-1">
            <button
              type="button"
              onClick={() => setReqType("maintenance")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold ${
                reqType === "maintenance" ? "bg-forest-900 text-white" : "text-ink-700"
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              Maintenance Issue
            </button>
            <button
              type="button"
              onClick={() => setReqType("notice")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold ${
                reqType === "notice" ? "bg-orange-700 text-white" : "text-ink-700"
              }`}
            >
              <BellRing className="h-3.5 w-3.5" />
              Send Notice
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Priority</label>
              <select
                value={reqPriority}
                onChange={(e) => setReqPriority(e.target.value as "low" | "normal" | "urgent")}
                className="field-input"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="field-label">
                {reqType === "notice" ? "Intended Vacate / Effective Date" : "Preferred Visit Date"}
              </label>
              <input
                type="date"
                value={reqDate}
                onChange={(e) => setReqDate(e.target.value)}
                className="field-input"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Subject *</label>
            <input
              type="text"
              required
              value={reqSubject}
              onChange={(e) => setReqSubject(e.target.value)}
              placeholder={
                reqType === "notice"
                  ? "e.g. One-month notice to vacate"
                  : "e.g. Leaking kitchen sink tap"
              }
              className="field-input"
            />
          </div>

          <div>
            <label className="field-label">Details *</label>
            <textarea
              rows={4}
              required
              value={reqDesc}
              onChange={(e) => setReqDesc(e.target.value)}
              placeholder="Provide clear details so management can assist quickly..."
              className="field-input"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-cream-200 pt-3">
            <button
              type="button"
              onClick={() => setReqOpen(false)}
              className="rounded-xl border border-cream-300 px-4 py-2 text-sm font-semibold text-ink-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingReq}
              className="rounded-xl bg-forest-900 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
            >
              {submittingReq ? "Sending..." : "Submit"}
            </button>
          </div>
        </form>
      </Modal>

      {portal && (
        <OfficialDocumentModal
          open={docModal.open}
          onClose={() => setDocModal((s) => ({ ...s, open: false }))}
          initialType={docModal.type}
          tenant={portal.tenant}
          billing={portal.billing}
          payments={portal.payments}
          selectedPayment={docModal.payment}
          settingsOverride={settings}
        />
      )}

      <InstallGuideModal />
    </div>
  );
}
