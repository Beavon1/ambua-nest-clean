import crypto from "crypto";
import { cookies } from "next/headers";
import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import {
  agencySettings,
  monthlyBills,
  payments,
  plots,
  tenantRequests,
  tenants,
  tenantSessions,
  units,
} from "@/db/schema";
import { DEFAULT_AGENCY_SETTINGS, DEFAULT_UNIT_TYPES, TENANT_SESSION_COOKIE } from "../constants";
import { getCurrentMonth, roundMoney, toNumber } from "../format";
import type {
  AgencySettingsDTO,
  DashboardResponseDTO,
  MonthlyBreakdownDTO,
  PaymentApprovalStatus,
  PaymentDTO,
  RentPaymentStatus,
  TenantDTO,
  TenantLifecycleStatus,
} from "../types";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return Boolean(value && UUID_REGEX.test(value));
}

export function isPgUniqueError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code === "23505" || e.cause?.code === "23505";
}

export function isPgForeignKeyError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code === "23503" || e.cause?.code === "23503";
}

export function serializeSettings(
  row: typeof agencySettings.$inferSelect | undefined
): AgencySettingsDTO {
  if (!row) return { ...DEFAULT_AGENCY_SETTINGS };
  return {
    id: row.id,
    agencyName: row.agencyName,
    tradingName: row.tradingName,
    managerName: row.managerName,
    phone: row.phone,
    email: row.email,
    address: row.address,
    paymentChannelLabel: row.paymentChannelLabel,
    paymentAccountNumber: row.paymentAccountNumber,
    paymentAccountName: row.paymentAccountName,
    defaultDueDay: row.defaultDueDay,
    latePenaltyAmount: toNumber(row.latePenaltyAmount),
    bannerUrl: row.bannerUrl ?? null,
    logoUrl: row.logoUrl ?? null,
    stampUrl: row.stampUrl ?? null,
    stampSizePx: row.stampSizePx,
    stampOpacity: row.stampOpacity,
    showStampOnReceipts: row.showStampOnReceipts,
    showStampOnStatements: row.showStampOnStatements,
    showStampOnAgreements: row.showStampOnAgreements,
    receiptFooterNote: row.receiptFooterNote,
    customUnitTypes: Array.isArray(row.customUnitTypes) ? row.customUnitTypes : [],
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getAgencySettings(): Promise<AgencySettingsDTO> {
  const [existing] = await db
    .select()
    .from(agencySettings)
    .where(eq(agencySettings.id, 1))
    .limit(1);
  if (existing) return serializeSettings(existing);

  const [inserted] = await db
    .insert(agencySettings)
    .values({ id: 1 })
    .onConflictDoNothing()
    .returning();
  if (inserted) return serializeSettings(inserted);

  const [retry] = await db
    .select()
    .from(agencySettings)
    .where(eq(agencySettings.id, 1))
    .limit(1);
  return serializeSettings(retry);
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateAccessCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `ANR-${out}`;
}

export function generateReceiptRef(billingMonth: string): string {
  const compact = (billingMonth || getCurrentMonth()).replace("-", "");
  const bytes = crypto.randomBytes(4);
  let out = "";
  for (let i = 0; i < 4; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  const suffix = String(Date.now()).slice(-3);
  return `RCP-${compact}-${out}${suffix}`;
}

export function generateCashTxnCode(paymentDate: string): string {
  const compact = paymentDate.replace(/-/g, "").slice(0, 8);
  const bytes = crypto.randomBytes(4);
  let out = "";
  for (let i = 0; i < 4; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `CASH-${compact}-${out}`;
}

export function computeMonthlyBreakdown(params: {
  billingMonth: string;
  tenant: typeof tenants.$inferSelect;
  bill?: typeof monthlyBills.$inferSelect | null;
  tenantPaymentsForMonth: Array<typeof payments.$inferSelect>;
  defaultDueDay: number;
}): MonthlyBreakdownDTO {
  const { billingMonth, tenant, bill, tenantPaymentsForMonth, defaultDueDay } = params;

  const baseRent = roundMoney(bill ? toNumber(bill.baseRent) : toNumber(tenant.rentAmount));
  const waterBill = roundMoney(bill ? toNumber(bill.waterBill) : toNumber(tenant.waterRate));
  const electricityBill = roundMoney(
    bill ? toNumber(bill.electricityBill) : toNumber(tenant.electricityRate)
  );
  const penaltyFee = roundMoney(bill ? toNumber(bill.penaltyFee) : toNumber(tenant.penaltyRate));
  const otherCharges = roundMoney(bill ? toNumber(bill.otherCharges) : 0);

  const totalExpected = roundMoney(
    baseRent + waterBill + electricityBill + penaltyFee + otherCharges
  );

  let totalPaid = 0;
  let pendingPaid = 0;
  for (const p of tenantPaymentsForMonth) {
    if (p.status === "approved") {
      totalPaid += toNumber(p.amount);
    } else if (p.status === "pending") {
      pendingPaid += toNumber(p.amount);
    }
  }
  totalPaid = roundMoney(totalPaid);
  pendingPaid = roundMoney(pendingPaid);

  const netBalance = roundMoney(totalExpected - totalPaid);
  const balanceDue = netBalance > 0.005 ? netBalance : 0;
  const creditAmount = netBalance < -0.005 ? roundMoney(Math.abs(netBalance)) : 0;

  let paymentStatus: RentPaymentStatus;
  if (creditAmount > 0 && totalPaid > 0) {
    paymentStatus = "overpaid";
  } else if (totalExpected <= 0.005 && totalPaid <= 0.005) {
    paymentStatus = "paid";
  } else if (balanceDue <= 0.005 && totalPaid > 0) {
    paymentStatus = "paid";
  } else if (totalPaid > 0.005 && balanceDue > 0.005) {
    paymentStatus = "partial";
  } else {
    paymentStatus = "unpaid";
  }

  const now = new Date();
  const currentMonth = getCurrentMonth();
  const todayDay = now.getDate();
  const isOverdue =
    balanceDue > 0.005 &&
    (billingMonth < currentMonth ||
      (billingMonth === currentMonth && todayDay > (defaultDueDay || 5)));

  return {
    billingMonth,
    hasCustomBill: Boolean(bill),
    baseRent,
    waterBill,
    electricityBill,
    penaltyFee,
    otherCharges,
    totalExpected,
    totalPaid,
    pendingPaid,
    balanceDue,
    creditAmount,
    netBalance,
    paymentStatus,
    isOverdue,
    notes: bill?.notes ?? "",
  };
}

export function isTenantRelevantForMonth(
  tenant: typeof tenants.$inferSelect,
  billingMonth: string,
  hasBillOrPaymentInMonth: boolean
): boolean {
  if (hasBillOrPaymentInMonth) return true;
  const moveInMonth = tenant.moveInDate ? tenant.moveInDate.slice(0, 7) : "";
  if (moveInMonth && moveInMonth > billingMonth) return false;
  if (tenant.status === "vacated") {
    const vacatedMonth = tenant.vacatedDate ? tenant.vacatedDate.slice(0, 7) : "";
    if (!vacatedMonth) return false;
    return vacatedMonth >= billingMonth;
  }
  return true;
}

export function serializePayment(
  p: typeof payments.$inferSelect,
  tenantMap: Map<string, typeof tenants.$inferSelect>,
  unitMap: Map<string, typeof units.$inferSelect>,
  plotMap: Map<string, typeof plots.$inferSelect>
): PaymentDTO {
  const t = tenantMap.get(p.tenantId);
  const u = p.unitId ? unitMap.get(p.unitId) : t?.unitId ? unitMap.get(t.unitId) : undefined;
  const pl = p.plotId
    ? plotMap.get(p.plotId)
    : u?.plotId
      ? plotMap.get(u.plotId)
      : t?.plotId
        ? plotMap.get(t.plotId)
        : undefined;

  return {
    id: p.id,
    receiptRef: p.receiptRef,
    tenantId: p.tenantId,
    tenantName: t?.fullName ?? "Former Tenant",
    tenantPhone: t?.phone ?? "",
    unitId: p.unitId ?? t?.unitId ?? null,
    unitNumber: u?.unitNumber ?? "",
    plotId: p.plotId ?? u?.plotId ?? t?.plotId ?? null,
    plotName: pl?.name ?? "",
    billingMonth: p.billingMonth,
    amount: toNumber(p.amount),
    paymentMethod: p.paymentMethod,
    transactionCode: p.transactionCode,
    senderName: p.senderName,
    paymentDate: p.paymentDate,
    rawSms: p.rawSms,
    notes: p.notes,
    status: p.status as PaymentApprovalStatus,
    submittedBy: p.submittedBy === "tenant" ? "tenant" : "manager",
    rejectionReason: p.rejectionReason,
    reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
  };
}

export interface DashboardFilterParams {
  billingMonth: string;
  plotId?: string;
  unitType?: string;
  waterType?: string;
  powerType?: string;
  search?: string;
  paymentStatus?: string;
  lifecycleStatus?: string; // 'active_only' | 'all' | 'active' | 'notice' | 'vacated'
}

export async function queryDashboardData(
  filters: DashboardFilterParams
): Promise<DashboardResponseDTO> {
  const [settings, allPlots, allUnits, allTenants, allBills, allPayments, allRequests] =
    await Promise.all([
      getAgencySettings(),
      db.select().from(plots).orderBy(plots.name),
      db.select().from(units).orderBy(units.unitNumber),
      db.select().from(tenants).orderBy(desc(tenants.createdAt)),
      db
        .select()
        .from(monthlyBills)
        .where(eq(monthlyBills.billingMonth, filters.billingMonth)),
      db.select().from(payments).orderBy(desc(payments.paymentDate), desc(payments.createdAt)),
      db.select().from(tenantRequests),
    ]);

  const plotMap = new Map(allPlots.map((p) => [p.id, p]));
  const unitMap = new Map(allUnits.map((u) => [u.id, u]));
  const tenantMap = new Map(allTenants.map((t) => [t.id, t]));
  const billByTenant = new Map(allBills.map((b) => [b.tenantId, b]));

  const paymentsByTenantMonth = new Map<string, Array<typeof payments.$inferSelect>>();
  const allTimePaidByTenant = new Map<string, number>();
  let pendingPaymentsCount = 0;

  for (const p of allPayments) {
    if (p.status === "pending") pendingPaymentsCount++;
    if (p.status === "approved") {
      allTimePaidByTenant.set(
        p.tenantId,
        roundMoney((allTimePaidByTenant.get(p.tenantId) ?? 0) + toNumber(p.amount))
      );
    }
    if (p.billingMonth === filters.billingMonth) {
      const list = paymentsByTenantMonth.get(p.tenantId) ?? [];
      list.push(p);
      paymentsByTenantMonth.set(p.tenantId, list);
    }
  }

  const openRequestsCount = allRequests.filter(
    (r) => r.status === "open" || r.status === "in_progress"
  ).length;

  const q = (filters.search ?? "").trim().toLowerCase();
  const matchesUnitFilters = (u: typeof units.$inferSelect | undefined, plotId: string | null) => {
    if (filters.plotId && (u?.plotId ?? plotId) !== filters.plotId) return false;
    if (filters.unitType && (u?.unitType ?? "") !== filters.unitType) return false;
    if (filters.waterType && (u?.waterType ?? "") !== filters.waterType) return false;
    if (filters.powerType && (u?.powerType ?? "") !== filters.powerType) return false;
    return true;
  };

  // Filtered units for unit KPIs
  const activeTenantByUnit = new Map<string, typeof tenants.$inferSelect>();
  for (const t of allTenants) {
    if (t.unitId && t.status !== "vacated") {
      activeTenantByUnit.set(t.unitId, t);
    }
  }

  const filteredUnits = allUnits.filter((u) => {
    if (!matchesUnitFilters(u, u.plotId)) return false;
    if (q) {
      const pl = plotMap.get(u.plotId);
      const t = activeTenantByUnit.get(u.id);
      const hay = [u.unitNumber, u.unitType, pl?.name ?? "", t?.fullName ?? "", t?.phone ?? ""]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredPlotsCount = filters.plotId
    ? allPlots.filter((p) => p.id === filters.plotId).length
    : allPlots.length;

  const activeUnitsCount = filteredUnits.filter((u) => u.status === "occupied").length;
  const vacantUnitsCount = filteredUnits.filter((u) => u.status === "vacant").length;

  // Build TenantDTOs matching property/search filters and billing month relevance
  const matchingTenants: TenantDTO[] = [];
  let totalActiveTenantsMatching = 0;

  for (const t of allTenants) {
    const u = t.unitId ? unitMap.get(t.unitId) : undefined;
    const pl = t.plotId ? plotMap.get(t.plotId) : u ? plotMap.get(u.plotId) : undefined;
    if (!matchesUnitFilters(u, t.plotId)) continue;

    if (q) {
      const hay = [
        t.fullName,
        t.phone,
        t.nationalId,
        t.accessCode,
        u?.unitNumber ?? "",
        u?.unitType ?? "",
        pl?.name ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) continue;
    }

    if (t.status !== "vacated") {
      totalActiveTenantsMatching++;
    }

    const bill = billByTenant.get(t.id) ?? null;
    const monthPayments = paymentsByTenantMonth.get(t.id) ?? [];
    const hasActivity = Boolean(bill) || monthPayments.length > 0;

    // Lifecycle filtering
    const lifecycle = filters.lifecycleStatus ?? "active_only";
    if (lifecycle === "active_only") {
      if (t.status === "vacated") continue;
      if (!isTenantRelevantForMonth(t, filters.billingMonth, hasActivity)) continue;
    } else if (lifecycle === "active" || lifecycle === "notice" || lifecycle === "vacated") {
      if (t.status !== lifecycle) continue;
    }

    const billing = computeMonthlyBreakdown({
      billingMonth: filters.billingMonth,
      tenant: t,
      bill,
      tenantPaymentsForMonth: monthPayments,
      defaultDueDay: settings.defaultDueDay,
    });

    matchingTenants.push({
      id: t.id,
      fullName: t.fullName,
      phone: t.phone,
      phoneNormalized: t.phoneNormalized,
      email: t.email,
      nationalId: t.nationalId,
      moveInDate: t.moveInDate,
      plotId: t.plotId ?? u?.plotId ?? null,
      plotName: pl?.name ?? "",
      plotLocation: pl?.location ?? "",
      unitId: t.unitId,
      unitNumber: u?.unitNumber ?? "",
      unitType: u?.unitType ?? "",
      waterType: u?.waterType ?? "",
      powerType: u?.powerType ?? "",
      rentAmount: toNumber(t.rentAmount),
      depositAmount: toNumber(t.depositAmount),
      depositPaid: toNumber(t.depositPaid),
      waterRate: toNumber(t.waterRate),
      electricityRate: toNumber(t.electricityRate),
      penaltyRate: toNumber(t.penaltyRate),
      status: t.status as TenantLifecycleStatus,
      noticeDate: t.noticeDate,
      expectedVacateDate: t.expectedVacateDate,
      noticeReason: t.noticeReason,
      vacatedDate: t.vacatedDate,
      accessCode: t.accessCode,
      emergencyContact: t.emergencyContact,
      notes: t.notes,
      billing,
      allTimePaid: allTimePaidByTenant.get(t.id) ?? 0,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    });
  }

  // Sort by plot name then unit number naturally
  matchingTenants.sort((a, b) => {
    const pCmp = a.plotName.localeCompare(b.plotName);
    if (pCmp !== 0) return pCmp;
    const uCmp = a.unitNumber.localeCompare(b.unitNumber, undefined, { numeric: true });
    if (uCmp !== 0) return uCmp;
    return a.fullName.localeCompare(b.fullName);
  });

  // Compute KPIs from matchingTenants (before paymentStatus chip filter so breakdown bar stays clickable & complete)
  let expected = 0;
  let collected = 0;
  let balanceDue = 0;
  let totalCredit = 0;
  let overdueTenants = 0;
  const breakdown = { paid: 0, partial: 0, unpaid: 0, overpaid: 0, total: matchingTenants.length };

  for (const t of matchingTenants) {
    expected += t.billing.totalExpected;
    collected += t.billing.totalPaid;
    balanceDue += t.billing.balanceDue;
    totalCredit += t.billing.creditAmount;
    if (t.billing.isOverdue) overdueTenants++;
    breakdown[t.billing.paymentStatus]++;
  }

  // Also include approved payments in the selected month from vacated tenants matching filters if any
  const countedTenantIds = new Set(matchingTenants.map((t) => t.id));
  let totalAllTimeCollected = 0;
  const hasPropertyFilter = Boolean(
    filters.plotId || filters.unitType || filters.waterType || filters.powerType || q
  );

  for (const p of allPayments) {
    if (p.status !== "approved") continue;
    const t = tenantMap.get(p.tenantId);
    const u = p.unitId ? unitMap.get(p.unitId) : t?.unitId ? unitMap.get(t.unitId) : undefined;
    const pPlotId = p.plotId ?? u?.plotId ?? t?.plotId ?? null;
    if (hasPropertyFilter) {
      if (!matchesUnitFilters(u, pPlotId)) continue;
      if (q) {
        const pl = pPlotId ? plotMap.get(pPlotId) : undefined;
        const hay = [t?.fullName ?? "", t?.phone ?? "", u?.unitNumber ?? "", pl?.name ?? ""]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
    }
    totalAllTimeCollected += toNumber(p.amount);
    if (
      p.billingMonth === filters.billingMonth &&
      !countedTenantIds.has(p.tenantId) &&
      (filters.lifecycleStatus ?? "active_only") === "active_only"
    ) {
      collected += toNumber(p.amount);
    }
  }

  expected = roundMoney(expected);
  collected = roundMoney(collected);
  balanceDue = roundMoney(balanceDue);
  totalCredit = roundMoney(totalCredit);
  totalAllTimeCollected = roundMoney(totalAllTimeCollected);
  const collectionRate =
    expected > 0 ? Math.min(100, Math.round((collected / expected) * 100)) : 0;

  const visibleTenants = filters.paymentStatus
    ? matchingTenants.filter((t) => t.billing.paymentStatus === filters.paymentStatus)
    : matchingTenants;

  // Gather unique unit types (presets + custom from settings + existing units)
  const unitTypeSet = new Set<string>(DEFAULT_UNIT_TYPES);
  for (const ct of settings.customUnitTypes) {
    if (ct.trim()) unitTypeSet.add(ct.trim());
  }
  for (const u of allUnits) {
    if (u.unitType.trim()) unitTypeSet.add(u.unitType.trim());
  }

  const recentPayments = allPayments
    .slice(0, 8)
    .map((p) => serializePayment(p, tenantMap, unitMap, plotMap));

  return {
    billingMonth: filters.billingMonth,
    kpis: {
      totalPlots: filteredPlotsCount,
      totalUnits: filteredUnits.length,
      activeUnits: activeUnitsCount,
      vacantUnits: vacantUnitsCount,
      totalTenants: totalActiveTenantsMatching,
      billedTenants: matchingTenants.length,
      expected,
      collected,
      balanceDue,
      totalCredit,
      overdueTenants,
      totalAllTimeCollected,
      collectionRate,
      pendingPaymentsCount,
      openRequestsCount,
      statusBreakdown: breakdown,
    },
    plots: allPlots.map((p) => ({ id: p.id, name: p.name, location: p.location })),
    availableUnitTypes: Array.from(unitTypeSet),
    tenants: visibleTenants,
    recentPayments,
    defaultDueDay: settings.defaultDueDay,
  };
}

// ---------- Tenant Portal Session Helpers (Opaque DB-backed HttpOnly cookie) ----------

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createTenantSession(tenantId: string): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14); // 14 days
  await db.insert(tenantSessions).values({
    tenantId,
    tokenHash,
    expiresAt,
  });
  return { token, expiresAt };
}

export async function getAuthenticatedTenantId(): Promise<string | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(TENANT_SESSION_COOKIE)?.value;
  if (!rawToken || rawToken.length < 16) return null;

  const tokenHash = hashSessionToken(rawToken);
  const [session] = await db
    .select()
    .from(tenantSessions)
    .where(and(eq(tenantSessions.tokenHash, tokenHash), gt(tenantSessions.expiresAt, new Date())))
    .limit(1);

  return session?.tenantId ?? null;
}

export async function deleteCurrentTenantSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(TENANT_SESSION_COOKIE)?.value;
  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    await db.delete(tenantSessions).where(eq(tenantSessions.tokenHash, tokenHash));
  }
}

export function buildSessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.ALLOW_INSECURE_COOKIES !== "true"
      ? false // Note: local HTTP preview servers use http://127.0.0.1:3000; set dynamically per request in route!
      : false,
    path: "/",
    expires: expiresAt,
  };
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}
