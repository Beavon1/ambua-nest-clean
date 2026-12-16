import type { AgencySettingsDTO } from "./types";

export const DEFAULT_UNIT_TYPES = [
  "Bed Sitter",
  "One Bedroom",
  "Two Bedroom",
  "Shop",
  "Caretaker Room",
] as const;

export const WATER_TYPES = ["Postpaid", "Prepaid"] as const;
export const POWER_TYPES = ["Prepaid", "Postpaid"] as const;

export const PAYMENT_METHODS = [
  "M-Pesa",
  "Bank Transfer",
  "Cash",
  "Cheque",
  "Other",
] as const;

export const PAYMENT_CHANNEL_LABELS = [
  "M-Pesa Paybill",
  "M-Pesa Till Number",
  "Bank Account",
  "Paybill / Till / Bank",
] as const;

export const DEFAULT_AGENCY_SETTINGS: AgencySettingsDTO = {
  id: 1,
  agencyName: "Ambua Nest Realty Rent System",
  tradingName: "",
  managerName: "",
  phone: "",
  email: "",
  address: "",
  paymentChannelLabel: "Paybill / Till / Bank",
  paymentAccountNumber: "",
  paymentAccountName: "",
  defaultDueDay: 5,
  latePenaltyAmount: 0,
  bannerUrl: "/images/default-banner.jpg",
  logoUrl: null,
  stampUrl: null,
  stampSizePx: 120,
  stampOpacity: 92,
  showStampOnReceipts: true,
  showStampOnStatements: true,
  showStampOnAgreements: true,
  receiptFooterNote: "Thank you for your timely payment.",
  customUnitTypes: [],
  updatedAt: new Date(0).toISOString(),
};

export const TENANT_SESSION_COOKIE = "anr_tenant_session";
export const BRANDING_CHANNEL_NAME = "ambua-nest-branding-v1";
