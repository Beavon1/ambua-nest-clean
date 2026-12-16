"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import { BRANDING_CHANNEL_NAME, DEFAULT_AGENCY_SETTINGS } from "@/lib/constants";
import { getCachedData, setCachedData } from "@/lib/offline-cache";
import type { AgencySettingsDTO } from "@/lib/types";

// -------------------- Toast Context --------------------
type ToastVariant = "success" | "error" | "info";
interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => undefined,
});

export function useToast() {
  return useContext(ToastContext);
}

// -------------------- Branding Context --------------------
interface BrandingContextValue {
  settings: AgencySettingsDTO;
  loading: boolean;
  refreshSettings: () => Promise<AgencySettingsDTO | null>;
  applySettingsLocally: (next: AgencySettingsDTO) => void;
}

const BrandingContext = createContext<BrandingContextValue>({
  settings: DEFAULT_AGENCY_SETTINGS,
  loading: true,
  refreshSettings: async () => null,
  applySettingsLocally: () => undefined,
});

export function useBranding() {
  return useContext(BrandingContext);
}

// -------------------- PWA Context --------------------
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
  isOnline: boolean;
  isStandalone: boolean;
  canPromptNative: boolean;
  platform: "ios" | "android" | "desktop";
  installGuideOpen: boolean;
  setInstallGuideOpen: (open: boolean) => void;
  triggerInstall: () => Promise<void>;
  swReady: boolean;
}

const PwaContext = createContext<PwaContextValue>({
  isOnline: true,
  isStandalone: false,
  canPromptNative: false,
  platform: "desktop",
  installGuideOpen: false,
  setInstallGuideOpen: () => undefined,
  triggerInstall: async () => undefined,
  swReady: false,
});

export function usePwa() {
  return useContext(PwaContext);
}

// -------------------- Combined Provider --------------------
export function AppProviders({
  children,
  initialSettings,
}: {
  children: React.ReactNode;
  initialSettings?: AgencySettingsDTO;
}) {
  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toast = useCallback((message: string, variant: ToastVariant = "success") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Branding
  const [settings, setSettings] = useState<AgencySettingsDTO>(
    initialSettings ?? DEFAULT_AGENCY_SETTINGS
  );
  const [loadingSettings, setLoadingSettings] = useState(!initialSettings);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const applySettingsLocally = useCallback((next: AgencySettingsDTO) => {
    setSettings(next);
    void setCachedData("agency_settings", next);
    try {
      channelRef.current?.postMessage({ type: "BRANDING_UPDATED", payload: next });
    } catch {
      // Ignore
    }
    try {
      window.localStorage.setItem("anr_branding_ping", String(Date.now()));
    } catch {
      // Ignore
    }
  }, []);

  const refreshSettings = useCallback(async (): Promise<AgencySettingsDTO | null> => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as AgencySettingsDTO;
      setSettings((prev) => (prev.updatedAt === data.updatedAt ? prev : data));
      void setCachedData("agency_settings", data);
      return data;
    } catch {
      const cached = await getCachedData<AgencySettingsDTO>("agency_settings");
      if (cached?.value) {
        setSettings(cached.value);
        return cached.value;
      }
      return null;
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    if (initialSettings) {
      void setCachedData("agency_settings", initialSettings);
    }
    const initTimer = window.setTimeout(() => {
      void refreshSettings();
    }, 0);

    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      const ch = new BroadcastChannel(BRANDING_CHANNEL_NAME);
      ch.onmessage = (ev) => {
        if (ev.data?.type === "BRANDING_UPDATED" && ev.data?.payload) {
          setSettings(ev.data.payload as AgencySettingsDTO);
        }
      };
      channelRef.current = ch;
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === "anr_branding_ping") {
        void refreshSettings();
      }
    };
    const onFocus = () => {
      void refreshSettings();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(initTimer);
      channelRef.current?.close();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
    };
  }, [initialSettings, refreshSettings]);

  // PWA + Online/Offline
  const [isOnline, setIsOnline] = useState(true);
  const [isStandalone, setIsStandalone] = useState(false);
  const [platform, setPlatform] = useState<"ios" | "android" | "desktop">("desktop");
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [swReady, setSwReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => {
      setIsOnline(true);
      toast("Back online. Syncing latest records.", "info");
      void refreshSettings();
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast("You are offline. Viewing cached data.", "info");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const detectTimer = window.setTimeout(() => {
      setIsOnline(navigator.onLine);
      const ua = navigator.userAgent || "";
      const isIos =
        /iPad|iPhone|iPod/.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const isAndroid = /Android/i.test(ua);
      setPlatform(isIos ? "ios" : isAndroid ? "android" : "desktop");

      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
      setIsStandalone(standalone);
    }, 0);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setInstallGuideOpen(false);
      toast("App installed successfully!", "success");
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(() => setSwReady(true))
        .catch(() => {
          // Ignore SW registration failure in restricted environments
        });
    }

    return () => {
      window.clearTimeout(detectTimer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [refreshSettings, toast]);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }
    setInstallGuideOpen(true);
  }, [deferredPrompt]);

  const brandingValue = useMemo(
    () => ({
      settings,
      loading: loadingSettings,
      refreshSettings,
      applySettingsLocally,
    }),
    [settings, loadingSettings, refreshSettings, applySettingsLocally]
  );

  const pwaValue = useMemo(
    () => ({
      isOnline,
      isStandalone,
      canPromptNative: Boolean(deferredPrompt),
      platform,
      installGuideOpen,
      setInstallGuideOpen,
      triggerInstall,
      swReady,
    }),
    [isOnline, isStandalone, deferredPrompt, platform, installGuideOpen, triggerInstall, swReady]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      <BrandingContext.Provider value={brandingValue}>
        <PwaContext.Provider value={pwaValue}>
          {children}
          {/* Toast stack */}
          <div
            aria-live="polite"
            className="no-print fixed right-4 bottom-20 z-[100] flex max-w-sm flex-col gap-2 lg:bottom-5"
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm shadow-lg transition-all ${
                  t.variant === "success"
                    ? "border-emerald-200 bg-forest-900 text-white"
                    : t.variant === "error"
                      ? "border-red-200 bg-red-900 text-white"
                      : "border-cream-300 bg-white text-ink-900"
                }`}
              >
                {t.variant === "success" && (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                )}
                {t.variant === "error" && (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
                )}
                {t.variant === "info" && (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" />
                )}
                <span className="flex-1 leading-snug">{t.message}</span>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                  className="rounded p-0.5 opacity-70 hover:opacity-100"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </PwaContext.Provider>
      </BrandingContext.Provider>
    </ToastContext.Provider>
  );
}
