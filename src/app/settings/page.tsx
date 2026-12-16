"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Download,
  ImagePlus,
  Plus,
  RefreshCw,
  Save,
  Stamp,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ImageCropModal } from "@/components/branding/ImageCropModal";
import { ManagerShell } from "@/components/layout/ManagerShell";
import { useBranding, usePwa, useToast } from "@/components/providers/AppProviders";
import { BrandLogo } from "@/components/ui/primitives";
import { DEFAULT_UNIT_TYPES, PAYMENT_CHANNEL_LABELS } from "@/lib/constants";
import type { AgencySettingsDTO } from "@/lib/types";

export default function SettingsPage() {
  const router = useRouter();
  const { settings, applySettingsLocally, refreshSettings } = useBranding();
  const { isStandalone, isOnline, swReady, triggerInstall } = usePwa();
  const { toast } = useToast();

  const [form, setForm] = useState<AgencySettingsDTO>(settings);
  const [saving, setSaving] = useState(false);
  const [newUnitType, setNewUnitType] = useState("");
  const [previewDoc, setPreviewDoc] = useState<"receipt" | "statement" | "agreement">("receipt");

  const [cropState, setCropState] = useState<{
    open: boolean;
    kind: "banner" | "logo" | "stamp";
    file: File | null;
  }>({ open: false, kind: "banner", file: null });

  const bannerInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const stampInputRef = useRef<HTMLInputElement>(null);

  const lastSyncedRef = useRef(settings.updatedAt);
  useEffect(() => {
    if (settings.updatedAt !== lastSyncedRef.current) {
      lastSyncedRef.current = settings.updatedAt;
      setForm(settings);
    }
  }, [settings]);

  const onPickFile = (kind: "banner" | "logo" | "stamp", e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast("Please choose a PNG, JPG, or WebP image.", "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast("Image must be 5 MB or smaller.", "error");
      return;
    }
    setCropState({ open: true, kind, file });
  };

  const handleUploadCropped = async (blob: Blob, fileName: string) => {
    const fd = new FormData();
    fd.append("file", new File([blob], fileName, { type: blob.type }));
    fd.append("kind", cropState.kind);
    fd.append("apply", "true");

    const res = await fetch("/api/uploads", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "Upload failed.", "error");
      throw new Error(data.error || "Upload failed.");
    }
    if (data.settings) {
      applySettingsLocally(data.settings as AgencySettingsDTO);
      setForm(data.settings as AgencySettingsDTO);
    }
    router.refresh();
    const label =
      cropState.kind === "banner"
        ? "Cover banner photo"
        : cropState.kind === "logo"
          ? "Company logo"
          : "Official company stamp";
    toast(`${label} updated everywhere!`, "success");
  };

  const handleDeleteAsset = async (kind: "banner" | "logo" | "stamp") => {
    const payload =
      kind === "banner"
        ? { bannerUrl: null }
        : kind === "logo"
          ? { logoUrl: null }
          : { stampUrl: null };
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to remove image.");
      applySettingsLocally(data as AgencySettingsDTO);
      setForm(data as AgencySettingsDTO);
      router.refresh();
      toast(`Removed ${kind}.`, "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to remove image.", "error");
    }
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agencyName: form.agencyName,
          tradingName: form.tradingName,
          managerName: form.managerName,
          phone: form.phone,
          email: form.email,
          address: form.address,
          paymentChannelLabel: form.paymentChannelLabel,
          paymentAccountNumber: form.paymentAccountNumber,
          paymentAccountName: form.paymentAccountName,
          defaultDueDay: Number(form.defaultDueDay || 5),
          latePenaltyAmount: Number(form.latePenaltyAmount || 0),
          stampSizePx: Number(form.stampSizePx || 120),
          stampOpacity: Number(form.stampOpacity || 92),
          showStampOnReceipts: form.showStampOnReceipts,
          showStampOnStatements: form.showStampOnStatements,
          showStampOnAgreements: form.showStampOnAgreements,
          receiptFooterNote: form.receiptFooterNote,
          customUnitTypes: form.customUnitTypes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings.");
      applySettingsLocally(data as AgencySettingsDTO);
      setForm(data as AgencySettingsDTO);
      router.refresh();
      toast("Agency branding & settings saved and applied across all views!", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to save settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  const addCustomUnitType = () => {
    const trimmed = newUnitType.trim();
    if (!trimmed) return;
    if (
      (DEFAULT_UNIT_TYPES as readonly string[]).includes(trimmed) ||
      form.customUnitTypes.includes(trimmed)
    ) {
      toast("That unit type already exists.", "info");
      return;
    }
    setForm((f) => ({ ...f, customUnitTypes: [...f.customUnitTypes, trimmed] }));
    setNewUnitType("");
  };

  const previewStampVisible =
    Boolean(form.stampUrl) &&
    ((previewDoc === "receipt" && form.showStampOnReceipts) ||
      (previewDoc === "statement" && form.showStampOnStatements) ||
      (previewDoc === "agreement" && form.showStampOnAgreements));

  return (
    <ManagerShell
      title="Agency Branding & Settings"
      subtitle="Customize your cover photo, logo, official company stamp, payment details, and billing defaults"
      headerActions={
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveSettings()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-forest-900 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5 text-brass-400" />
          {saving ? "Saving..." : "Save All Changes"}
        </button>
      }
    >
      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Section 1: Visual Assets (Banner, Logo, Official Stamp) */}
        <section className="rounded-2xl border border-cream-300 bg-white p-5">
          <h2 className="text-base font-bold text-ink-900">
            1. Page Cover Photo, Logo &amp; Official Company Stamp
          </h2>
          <p className="mt-0.5 text-xs text-ink-500">
            Upload, crop/preview, replace, or delete branding images. Changes immediately update the
            Manager Dashboard, Tenant Page, Receipts, Statements, and Tenancy Agreements.
          </p>

          {/* Hidden File Inputs */}
          <input
            ref={bannerInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => onPickFile("banner", e)}
          />
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => onPickFile("logo", e)}
          />
          <input
            ref={stampInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => onPickFile("stamp", e)}
          />

          {/* Banner Card */}
          <div className="mt-4 rounded-xl border border-cream-200 bg-cream-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink-900">
                  Page Cover / Header Banner Photo
                </h3>
                <p className="text-xs text-ink-500">
                  Displayed at the top of the Manager Dashboard and Tenant Portal (recommended wide
                  1600×400).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-forest-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-800"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {form.bannerUrl ? "Replace / Crop" : "Upload Banner"}
                </button>
                {form.bannerUrl && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteAsset("banner")}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}
              </div>
            </div>
            <div className="relative mt-3 h-36 w-full overflow-hidden rounded-xl border border-cream-300 bg-gradient-to-r from-forest-950 via-forest-900 to-forest-800 sm:h-44">
              {form.bannerUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.bannerUrl}
                  alt="Current cover banner"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-xs text-emerald-100/75">
                  <ImagePlus className="mb-1.5 h-6 w-6 opacity-70" />
                  No cover photo — showing solid deep forest green header
                </div>
              )}
            </div>
          </div>

          {/* Logo & Stamp Grid */}
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Company Logo */}
            <div className="rounded-xl border border-cream-200 bg-cream-50 p-4">
              <h3 className="text-sm font-bold text-ink-900">Company Logo</h3>
              <p className="mt-0.5 text-xs text-ink-500">
                Shown in the sidebar, header banners, Tenant Page, and official documents.
              </p>
              <div className="mt-3 flex items-center gap-4">
                <div className="bg-checkerboard flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-cream-300">
                  {form.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.logoUrl}
                      alt="Company logo"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <BrandLogo logoUrl={null} agencyName={form.agencyName} size="lg" />
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-[11px] text-ink-500">
                    {form.logoUrl
                      ? "Custom logo uploaded (PNG/JPG/WebP)."
                      : "Using default Ambua Nest emblem. Upload your own logo anytime."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-forest-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {form.logoUrl ? "Replace / Crop" : "Upload Logo"}
                    </button>
                    {form.logoUrl && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteAsset("logo")}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Official Company Stamp */}
            <div className="rounded-xl border border-cream-200 bg-cream-50 p-4">
              <h3 className="text-sm font-bold text-ink-900">Official Company Stamp</h3>
              <p className="mt-0.5 text-xs text-ink-500">
                Transparent PNG or JPG supported (includes optional white-background removal).
              </p>
              <div className="mt-3 flex items-center gap-4">
                <div className="bg-checkerboard flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-cream-300">
                  {form.stampUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.stampUrl}
                      alt="Official company stamp"
                      className="h-full w-full object-contain"
                      style={{ opacity: form.stampOpacity / 100 }}
                    />
                  ) : (
                    <div className="flex flex-col items-center text-ink-400">
                      <Stamp className="h-6 w-6" />
                      <span className="mt-1 text-[10px]">No stamp</span>
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => stampInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-forest-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-800"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {form.stampUrl ? "Replace / Crop" : "Upload Stamp"}
                    </button>
                    {form.stampUrl && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteAsset("stamp")}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-500">
                    Resize and toggle visibility on official documents below.
                  </p>
                </div>
              </div>

              {/* Stamp Size, Opacity & Toggles */}
              <div className="mt-4 space-y-3 border-t border-cream-200 pt-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-ink-700">Stamp Size</span>
                      <span className="font-mono font-bold text-forest-900 tabular-nums">
                        {form.stampSizePx}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={64}
                      max={220}
                      step={4}
                      value={form.stampSizePx}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, stampSizePx: Number(e.target.value) }))
                      }
                      className="mt-1.5 w-full accent-forest-900"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-ink-700">Stamp Opacity</span>
                      <span className="font-mono font-bold text-forest-900 tabular-nums">
                        {form.stampOpacity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={100}
                      step={5}
                      value={form.stampOpacity}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, stampOpacity: Number(e.target.value) }))
                      }
                      className="mt-1.5 w-full accent-forest-900"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-1 text-xs">
                  {(
                    [
                      { key: "showStampOnReceipts", label: "Show on Receipts" },
                      { key: "showStampOnStatements", label: "Show on Statements" },
                      { key: "showStampOnAgreements", label: "Show on Tenancy Agreements" },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-cream-300 bg-white px-2.5 py-1.5 font-medium text-ink-800"
                    >
                      <input
                        type="checkbox"
                        checked={form[item.key]}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, [item.key]: e.target.checked }))
                        }
                        className="h-4 w-4 rounded accent-forest-900"
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Live Stamp & Letterhead Preview */}
          <div className="mt-4 rounded-xl border border-cream-300 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold tracking-wider text-ink-500 uppercase">
                Live Official Document Stamp Preview
              </span>
              <div className="inline-flex rounded-lg bg-cream-100 p-0.5 text-[11px]">
                {(["receipt", "statement", "agreement"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setPreviewDoc(d)}
                    className={`rounded-md px-2.5 py-1 font-semibold capitalize ${
                      previewDoc === d ? "bg-forest-900 text-white" : "text-ink-600"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col justify-between gap-4 rounded-lg border border-dashed border-cream-300 bg-cream-50/50 p-4 sm:flex-row sm:items-end">
              <div className="flex items-start gap-3">
                <BrandLogo logoUrl={form.logoUrl} agencyName={form.agencyName} size="md" />
                <div className="text-xs">
                  <p className="font-bold text-forest-900">{form.agencyName || "Agency Name"}</p>
                  {form.tradingName && <p className="text-brass-500">{form.tradingName}</p>}
                  <p className="text-ink-500">
                    {[form.address, form.phone, form.email].filter(Boolean).join(" • ") ||
                      "Add contact details below"}
                  </p>
                  {form.paymentAccountNumber && (
                    <p className="mt-1 font-mono text-[11px] text-ink-700">
                      {form.paymentChannelLabel}: {form.paymentAccountNumber}
                      {form.paymentAccountName ? ` — ${form.paymentAccountName}` : ""}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-start sm:items-end">
                {previewStampVisible && form.stampUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.stampUrl}
                    alt="Stamp size preview"
                    className="mb-1 object-contain"
                    style={{
                      width: `${form.stampSizePx}px`,
                      height: `${form.stampSizePx}px`,
                      opacity: form.stampOpacity / 100,
                      mixBlendMode: "multiply",
                    }}
                  />
                ) : (
                  <p className="mb-2 text-[11px] italic text-ink-400">
                    {form.stampUrl
                      ? `Stamp hidden on ${previewDoc}s`
                      : "Upload a stamp to preview here"}
                  </p>
                )}
                <div className="w-48 border-b border-ink-400" />
                <p className="mt-1 text-[10px] font-semibold text-ink-600">
                  Authorized Signatory {form.managerName ? `— ${form.managerName}` : ""}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Agency Details & Payment Info */}
        <section className="rounded-2xl border border-cream-300 bg-white p-5">
          <h2 className="text-base font-bold text-ink-900">
            2. Agency Profile, Payment Account &amp; Billing Defaults
          </h2>
          <p className="mt-0.5 text-xs text-ink-500">
            All fields persist in the database and appear on your dashboards, WhatsApp/SMS
            messages, receipts, and statements.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="field-label">Agency Name *</label>
              <input
                type="text"
                required
                value={form.agencyName}
                onChange={(e) => setForm((f) => ({ ...f, agencyName: e.target.value }))}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Trading Name</label>
              <input
                type="text"
                value={form.tradingName}
                onChange={(e) => setForm((f) => ({ ...f, tradingName: e.target.value }))}
                placeholder="Optional short/trading name"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Manager Name</label>
              <input
                type="text"
                value={form.managerName}
                onChange={(e) => setForm((f) => ({ ...f, managerName: e.target.value }))}
                placeholder="Property manager / signatory"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Phone Number</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="e.g. +254 7XX XXX XXX"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Email Address</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="office@youragency.co.ke"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Location / Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Building, street, town, P.O. Box"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Payment Channel Type</label>
              <select
                value={form.paymentChannelLabel}
                onChange={(e) => setForm((f) => ({ ...f, paymentChannelLabel: e.target.value }))}
                className="field-input"
              >
                {PAYMENT_CHANNEL_LABELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Paybill / Till / Bank Account Number</label>
              <input
                type="text"
                value={form.paymentAccountNumber}
                onChange={(e) => setForm((f) => ({ ...f, paymentAccountNumber: e.target.value }))}
                placeholder="Enter Paybill, Till, or Account No."
                className="field-input font-mono"
              />
            </div>
            <div>
              <label className="field-label">Account Name</label>
              <input
                type="text"
                value={form.paymentAccountName}
                onChange={(e) => setForm((f) => ({ ...f, paymentAccountName: e.target.value }))}
                placeholder="Account name or instruction"
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Default Rent Due Day (1–31)</label>
              <input
                type="number"
                min={1}
                max={31}
                value={form.defaultDueDay}
                onChange={(e) =>
                  setForm((f) => ({ ...f, defaultDueDay: Number(e.target.value) || 5 }))
                }
                className="field-input tabular-nums"
              />
            </div>
            <div>
              <label className="field-label">Late Penalty Amount (KSh)</label>
              <input
                type="number"
                min={0}
                step="any"
                value={form.latePenaltyAmount}
                onChange={(e) =>
                  setForm((f) => ({ ...f, latePenaltyAmount: Number(e.target.value) || 0 }))
                }
                className="field-input tabular-nums"
              />
            </div>
            <div>
              <label className="field-label">Receipt / Statement Footer Note</label>
              <input
                type="text"
                value={form.receiptFooterNote}
                onChange={(e) => setForm((f) => ({ ...f, receiptFooterNote: e.target.value }))}
                className="field-input"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Custom Unit Types */}
        <section className="rounded-2xl border border-cream-300 bg-white p-5">
          <h2 className="text-base font-bold text-ink-900">3. Custom Unit Types</h2>
          <p className="mt-0.5 text-xs text-ink-500">
            Built-in types: {DEFAULT_UNIT_TYPES.join(", ")}. Add any extra unit types below.
          </p>
          <div className="mt-3 flex max-w-md gap-2">
            <input
              type="text"
              value={newUnitType}
              onChange={(e) => setNewUnitType(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomUnitType();
                }
              }}
              placeholder="e.g. Three Bedroom, Studio, Warehouse"
              className="field-input flex-1"
            />
            <button
              type="button"
              onClick={addCustomUnitType}
              className="inline-flex items-center gap-1 rounded-xl border border-cream-300 bg-cream-50 px-3.5 py-2 text-xs font-semibold text-ink-900 hover:bg-cream-200"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
          {form.customUnitTypes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {form.customUnitTypes.map((ct) => (
                <span
                  key={ct}
                  className="inline-flex items-center gap-1.5 rounded-full border border-forest-200 bg-forest-50 px-3 py-1 text-xs font-semibold text-forest-900"
                >
                  {ct}
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        customUnitTypes: f.customUnitTypes.filter((x) => x !== ct),
                      }))
                    }
                    aria-label={`Remove ${ct}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Save Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cream-300 bg-white p-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-forest-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              PWA: {isStandalone ? "Installed" : swReady ? "Ready to install" : "Web mode"} •{" "}
              {isOnline ? "Online" : "Offline"}
            </span>
            {!isStandalone && (
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="inline-flex items-center gap-1 font-semibold text-forest-800 underline"
              >
                <Download className="h-3.5 w-3.5" />
                Install App
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void refreshSettings().then(() => toast("Settings synced.", "info"));
              }}
              className="inline-flex items-center gap-1 text-ink-500 hover:text-ink-900"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync
            </button>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-forest-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
          >
            <Save className="h-4 w-4 text-brass-400" />
            {saving ? "Saving..." : "Save Branding & Settings"}
          </button>
        </div>
      </form>

      <ImageCropModal
        open={cropState.open}
        onClose={() => setCropState((s) => ({ ...s, open: false, file: null }))}
        file={cropState.file}
        kind={cropState.kind}
        onConfirm={handleUploadCropped}
      />
    </ManagerShell>
  );
}
