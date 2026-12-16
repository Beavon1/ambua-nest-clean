"use client";

import React, { useEffect, useState } from "react";
import { Download, Monitor, Share, Smartphone, X, PlusSquare } from "lucide-react";
import { useBranding, usePwa } from "@/components/providers/AppProviders";
import { Modal } from "@/components/ui/primitives";

const DISMISS_KEY = "anr_pwa_banner_dismissed_v1";

export function InstallPromptBanner() {
  const { isStandalone, canPromptNative, platform, triggerInstall } = usePwa();
  const { settings } = useBranding();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(DISMISS_KEY);
        setDismissed(saved === "1");
      } catch {
        setDismissed(false);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  if (isStandalone || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore
    }
  };

  const subtitle =
    platform === "ios"
      ? "Add to your iPhone or iPad Home Screen for fast, offline-ready access."
      : platform === "android"
        ? "Install on Android for instant full-screen access and offline records."
        : canPromptNative
          ? "Install on your desktop for one-click launch and offline support."
          : "Use as an installable app on Android, iOS, or Desktop with offline caching.";

  return (
    <div className="no-print mb-4 flex items-center justify-between gap-3 rounded-xl border border-forest-100 bg-forest-50 px-3.5 py-2.5 text-sm">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-forest-900 text-brass-400">
          <Download className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-semibold text-forest-900">
            Install {settings.tradingName || settings.agencyName}
          </p>
          <p className="hidden truncate text-xs text-ink-500 sm:block">{subtitle}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => void triggerInstall()}
          className="rounded-lg bg-forest-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-forest-800"
        >
          Install App
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="rounded-lg p-1.5 text-ink-500 hover:bg-forest-100 hover:text-ink-900"
          aria-label="Dismiss install banner"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function InstallGuideModal() {
  const { installGuideOpen, setInstallGuideOpen, platform, canPromptNative, triggerInstall } =
    usePwa();
  const { settings } = useBranding();

  return (
    <Modal
      open={installGuideOpen}
      onClose={() => setInstallGuideOpen(false)}
      title="Install Mobile & Desktop App"
      subtitle={`Add ${settings.tradingName || settings.agencyName} to your device for offline-ready access.`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4 text-sm text-ink-700">
        {canPromptNative && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="font-semibold text-emerald-900">Ready to install automatically</p>
            <p className="mt-1 text-xs text-emerald-800">
              Your browser supports direct one-click PWA installation.
            </p>
            <button
              type="button"
              onClick={() => void triggerInstall()}
              className="mt-3 inline-flex items-center gap-2 rounded-lg bg-forest-900 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-800"
            >
              <Download className="h-4 w-4" />
              Install Now
            </button>
          </div>
        )}

        <div
          className={`rounded-xl border p-4 ${
            platform === "ios" ? "border-forest-700 bg-forest-50" : "border-cream-200 bg-cream-50"
          }`}
        >
          <div className="flex items-center gap-2 font-semibold text-ink-900">
            <Smartphone className="h-4 w-4 text-forest-800" />
            iPhone / iPad (Safari)
          </div>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-ink-700">
            <li>
              Tap the <Share className="mx-0.5 inline h-3.5 w-3.5" /> <strong>Share</strong> button
              in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and tap <PlusSquare className="mx-0.5 inline h-3.5 w-3.5" />{" "}
              <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong>Add</strong> to launch the app in full-screen mode.
            </li>
          </ol>
        </div>

        <div
          className={`rounded-xl border p-4 ${
            platform === "android"
              ? "border-forest-700 bg-forest-50"
              : "border-cream-200 bg-cream-50"
          }`}
        >
          <div className="flex items-center gap-2 font-semibold text-ink-900">
            <Smartphone className="h-4 w-4 text-forest-800" />
            Android (Chrome / Edge / Samsung Internet)
          </div>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-ink-700">
            <li>
              Tap the browser menu (<strong>⋮</strong>) at the top-right corner.
            </li>
            <li>
              Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
            </li>
            <li>Confirm to add the app icon alongside your mobile apps.</li>
          </ol>
        </div>

        <div
          className={`rounded-xl border p-4 ${
            platform === "desktop"
              ? "border-forest-700 bg-forest-50"
              : "border-cream-200 bg-cream-50"
          }`}
        >
          <div className="flex items-center gap-2 font-semibold text-ink-900">
            <Monitor className="h-4 w-4 text-forest-800" />
            Desktop (Chrome / Edge / Safari)
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-700">
            Click the <strong>Install</strong> icon inside the browser address bar (or open the
            browser menu → <strong>Save and share / Install page as app</strong>; on macOS Safari,
            choose <strong>File → Add to Dock</strong>).
          </p>
        </div>
      </div>
    </Modal>
  );
}
