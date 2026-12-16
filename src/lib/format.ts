import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { AgencySettingsDTO, MonthlyBreakdownDTO, PaymentDTO, TenantDTO } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function toNumber(value: string | number | null | undefined): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const parsed = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatKsh(amount: number | string | null | undefined, showDecimals = false): string {
  const num = toNumber(amount);
  const hasFraction = Math.abs(num - Math.round(num)) >= 0.005;
  const decimals = showDecimals || hasFraction ? 2 : 0;
  const formatted = new Intl.NumberFormat("en-KE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(num));
  return num < 0 ? `-KSh ${formatted}` : `KSh ${formatted}`;
}

export function getCurrentMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function getTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isValidBillingMonth(value: string | null | undefined): value is string {
  return Boolean(value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
}

export function shiftMonth(billingMonth: string, delta: number): string {
  const [yStr, mStr] = billingMonth.split("-");
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatBillingMonth(billingMonth: string): string {
  if (!isValidBillingMonth(billingMonth)) return billingMonth || "—";
  const [y, m] = billingMonth.split("-");
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
}

export function formatDateDisplay(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!match) return dateStr;
  const [, y, m, d] = match;
  const monthShort = MONTH_NAMES[Number(m) - 1]?.slice(0, 3) ?? m;
  return `${Number(d)} ${monthShort} ${y}`;
}

export function formatOrdinal(day: number): string {
  const j = day % 10;
  const k = day % 100;
  if (j === 1 && k !== 11) return `${day}st`;
  if (j === 2 && k !== 12) return `${day}nd`;
  if (j === 3 && k !== 13) return `${day}rd`;
  return `${day}th`;
}

/**
 * Normalizes Kenyan & international phone numbers for matching and WhatsApp links.
 * Examples:
 *  0712 345 678 -> 254712345678
 *  +254712345678 -> 254712345678
 *  0112345678 -> 254112345678
 *  712345678 -> 254712345678
 */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if ((digits.startsWith("7") || digits.startsWith("1")) && digits.length === 9) {
    return `254${digits}`;
  }
  if (digits.startsWith("2540") && digits.length === 13) {
    return `254${digits.slice(4)}`;
  }
  return digits;
}

export function buildTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, "");
  return `tel:${cleaned || phone}`;
}

export function buildWhatsAppHref(phone: string, message: string): string {
  const normalized = normalizePhone(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildSmsHref(phone: string, message: string): string {
  const cleaned = phone.replace(/[^\d+]/g, "");
  return `sms:${cleaned}?body=${encodeURIComponent(message)}`;
}

export function buildPaymentInstructionsLine(settings: AgencySettingsDTO, unitNumber?: string): string {
  if (!settings.paymentAccountNumber) return "";
  const parts = [`${settings.paymentChannelLabel || "Pay via"}: ${settings.paymentAccountNumber}`];
  if (settings.paymentAccountName) {
    parts.push(`Account Name: ${settings.paymentAccountName}`);
  } else if (unitNumber) {
    parts.push(`Account/Ref: ${unitNumber}`);
  }
  return parts.join(" | ");
}

export function buildTenantReminderOrReceiptMessage(
  tenant: Pick<TenantDTO, "fullName" | "plotName" | "unitNumber" | "billing">,
  settings: AgencySettingsDTO
): string {
  const agency = settings.tradingName || settings.agencyName || "Ambua Nest Realty";
  const monthLabel = formatBillingMonth(tenant.billing.billingMonth);
  const unitLabel = [tenant.plotName, tenant.unitNumber ? `Unit ${tenant.unitNumber}` : ""]
    .filter(Boolean)
    .join(" - ");

  if (tenant.billing.balanceDue <= 0 && tenant.billing.totalPaid > 0) {
    return buildFullPaymentReceiptMessage(tenant, settings);
  }

  const lines = [
    `Dear ${tenant.fullName},`,
    `Greetings from ${agency}.`,
    `This is a rent & utility statement reminder for ${unitLabel || "your unit"} (${monthLabel}):`,
    `• Base Rent: ${formatKsh(tenant.billing.baseRent)}`,
  ];
  if (tenant.billing.waterBill > 0) lines.push(`• Water Bill: ${formatKsh(tenant.billing.waterBill)}`);
  if (tenant.billing.electricityBill > 0) {
    lines.push(`• Electricity Bill: ${formatKsh(tenant.billing.electricityBill)}`);
  }
  if (tenant.billing.penaltyFee > 0) lines.push(`• Penalty: ${formatKsh(tenant.billing.penaltyFee)}`);
  if (tenant.billing.otherCharges > 0) {
    lines.push(`• Other Charges: ${formatKsh(tenant.billing.otherCharges)}`);
  }
  lines.push(`• Total Expected: ${formatKsh(tenant.billing.totalExpected)}`);
  lines.push(`• Paid So Far: ${formatKsh(tenant.billing.totalPaid)}`);
  lines.push(`• Balance Due: ${formatKsh(tenant.billing.balanceDue)}`);
  lines.push(`Due Date: ${formatOrdinal(settings.defaultDueDay || 5)} of the month.`);

  const payLine = buildPaymentInstructionsLine(settings, tenant.unitNumber);
  if (payLine) lines.push(`Payment Details: ${payLine}`);
  if (settings.phone) lines.push(`Enquiries: ${settings.phone}`);
  lines.push(`Thank you, ${agency}.`);
  return lines.join("\n");
}

export function buildFullPaymentReceiptMessage(
  tenant: {
    fullName: string;
    plotName: string;
    unitNumber: string;
    billing: MonthlyBreakdownDTO;
  },
  settings: AgencySettingsDTO,
  latestPayment?: Pick<PaymentDTO, "receiptRef" | "transactionCode" | "amount" | "paymentDate" | "paymentMethod"> | null
): string {
  const agency = settings.tradingName || settings.agencyName || "Ambua Nest Realty";
  const monthLabel = formatBillingMonth(tenant.billing.billingMonth);
  const unitLabel = [tenant.plotName, tenant.unitNumber ? `Unit ${tenant.unitNumber}` : ""]
    .filter(Boolean)
    .join(" - ");
  const isCleared = tenant.billing.balanceDue <= 0;
  const heading = isCleared ? "OFFICIAL FULL-PAYMENT RECEIPT" : "OFFICIAL PAYMENT RECEIPT";

  const lines = [
    `*${heading}*`,
    agency,
    `Dear ${tenant.fullName},`,
    latestPayment
      ? `We confirm receipt of ${formatKsh(latestPayment.amount)} via ${latestPayment.paymentMethod} (Txn: ${latestPayment.transactionCode}, Ref: ${latestPayment.receiptRef}) on ${formatDateDisplay(latestPayment.paymentDate)}.`
      : `We confirm total payment of ${formatKsh(tenant.billing.totalPaid)} received for ${monthLabel}.`,
    `Property: ${unitLabel || "Assigned Unit"}`,
    `Billing Period: ${monthLabel}`,
    `Total Billed: ${formatKsh(tenant.billing.totalExpected)}`,
    `Total Paid: ${formatKsh(tenant.billing.totalPaid)}`,
    tenant.billing.creditAmount > 0
      ? `Balance Due: KSh 0 (Credit/Overpaid: ${formatKsh(tenant.billing.creditAmount)})`
      : `Balance Due: ${formatKsh(tenant.billing.balanceDue)}`,
    `Status: ${isCleared ? (tenant.billing.creditAmount > 0 ? "OVERPAID (CLEARED)" : "PAID IN FULL") : "PARTIAL PAYMENT"}`,
    settings.receiptFooterNote || "Thank you for your timely payment.",
  ];
  if (settings.managerName) lines.push(`Issued by: ${settings.managerName}`);
  if (settings.phone) lines.push(`Contact: ${settings.phone}`);
  return lines.join("\n");
}

export function buildStatementRef(tenantId: string, billingMonth: string): string {
  const compactMonth = billingMonth.replace("-", "");
  const suffix = tenantId.replace(/-/g, "").slice(0, 6).toUpperCase();
  return `STM-${compactMonth}-${suffix}`;
}

export function buildAgreementRef(tenantId: string, moveInDate: string): string {
  const compact = (moveInDate || getTodayDate()).replace(/-/g, "").slice(0, 6);
  const suffix = tenantId.replace(/-/g, "").slice(0, 6).toUpperCase();
  return `AGR-${compact}-${suffix}`;
}

export function getMonthOptions(): Array<{ value: string; label: string }> {
  return MONTH_NAMES.map((name, idx) => ({
    value: String(idx + 1).padStart(2, "0"),
    label: name,
  }));
}
