import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AppProviders } from "@/components/providers/AppProviders";
import { DEFAULT_AGENCY_SETTINGS } from "@/lib/constants";
import { getAgencySettings } from "@/lib/server/helpers";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Ambua Nest Realty Rent System",
  description:
    "Executive Property & Rental Management System — manage plots, units, tenants, M-Pesa payments, official stamped receipts & statements, and the dedicated Tenant Portal.",
  manifest: "/manifest.json",
  applicationName: "Ambua Nest Realty",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Ambua Nest",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/favicon-64.png", sizes: "64x64", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#123524",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  let initialSettings = DEFAULT_AGENCY_SETTINGS;
  try {
    initialSettings = await getAgencySettings();
  } catch {
    // Fallback gracefully during initial build or before DB push
  }

  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-cream-100 font-sans text-ink-900 antialiased">
        <AppProviders initialSettings={initialSettings}>{children}</AppProviders>
      </body>
    </html>
  );
}
