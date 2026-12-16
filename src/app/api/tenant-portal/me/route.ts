import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { monthlyBills, payments, plots, tenantRequests, tenants, units } from "@/db/schema";
import { getCurrentMonth, isValidBillingMonth, shiftMonth, toNumber } from "@/lib/format";
import {
  computeMonthlyBreakdown,
  getAgencySettings,
  getAuthenticatedTenantId,
  serializePayment,
} from "@/lib/server/helpers";
import type {
  RequestPriority,
  RequestStatus,
  RequestType,
  TenantLifecycleStatus,
  TenantPortalResponseDTO,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const tenantId = await getAuthenticatedTenantId();
    if (!tenantId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (!tenant) {
      return NextResponse.json({ error: "Tenant account not found." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month");
    const currentMonth = getCurrentMonth();
    const billingMonth = isValidBillingMonth(monthParam) ? monthParam : currentMonth;

    // Fetch strictly ONLY this tenant's unit, plot, bills, payments, and requests
    const [settings, unitRows, tenantPayments, tenantBills, reqRows, selectedBillRows] =
      await Promise.all([
        getAgencySettings(),
        tenant.unitId
          ? db.select().from(units).where(eq(units.id, tenant.unitId)).limit(1)
          : Promise.resolve([]),
        db
          .select()
          .from(payments)
          .where(eq(payments.tenantId, tenant.id))
          .orderBy(desc(payments.paymentDate), desc(payments.createdAt)),
        db
          .select({ billingMonth: monthlyBills.billingMonth })
          .from(monthlyBills)
          .where(eq(monthlyBills.tenantId, tenant.id)),
        db
          .select()
          .from(tenantRequests)
          .where(eq(tenantRequests.tenantId, tenant.id))
          .orderBy(desc(tenantRequests.createdAt)),
        db
          .select()
          .from(monthlyBills)
          .where(
            and(eq(monthlyBills.tenantId, tenant.id), eq(monthlyBills.billingMonth, billingMonth))
          )
          .limit(1),
      ]);

    const unit = unitRows[0];
    const resolvedPlotId = tenant.plotId ?? unit?.plotId ?? null;
    const plotRows = resolvedPlotId
      ? await db.select().from(plots).where(eq(plots.id, resolvedPlotId)).limit(1)
      : [];
    const plot = plotRows[0];

    const monthPayments = tenantPayments.filter((p) => p.billingMonth === billingMonth);
    const billing = computeMonthlyBreakdown({
      billingMonth,
      tenant,
      bill: selectedBillRows[0] ?? null,
      tenantPaymentsForMonth: monthPayments,
      defaultDueDay: settings.defaultDueDay,
    });

    // Build month selector list (from move-in or last 6 months up to next month + any billed/paid month)
    const monthSet = new Set<string>([currentMonth, billingMonth]);
    const moveInMonth = tenant.moveInDate?.slice(0, 7) || currentMonth;
    for (let i = 0; i < 6; i++) {
      const m = shiftMonth(currentMonth, -i);
      if (m >= moveInMonth) monthSet.add(m);
    }
    for (const b of tenantBills) monthSet.add(b.billingMonth);
    for (const p of tenantPayments) monthSet.add(p.billingMonth);
    const availableMonths = Array.from(monthSet).sort().reverse();

    const tenantMap = new Map([[tenant.id, tenant]]);
    const unitMap = new Map(unit ? [[unit.id, unit]] : []);
    const plotMap = new Map(plot ? [[plot.id, plot]] : []);

    const response: TenantPortalResponseDTO = {
      billingMonth,
      availableMonths,
      tenant: {
        id: tenant.id,
        fullName: tenant.fullName,
        phone: tenant.phone,
        email: tenant.email,
        nationalId: tenant.nationalId,
        moveInDate: tenant.moveInDate,
        status: tenant.status as TenantLifecycleStatus,
        noticeDate: tenant.noticeDate,
        expectedVacateDate: tenant.expectedVacateDate,
        vacatedDate: tenant.vacatedDate,
        accessCode: tenant.accessCode,
        depositAmount: toNumber(tenant.depositAmount),
        depositPaid: toNumber(tenant.depositPaid),
        rentAmount: toNumber(tenant.rentAmount),
        waterRate: toNumber(tenant.waterRate),
        electricityRate: toNumber(tenant.electricityRate),
        penaltyRate: toNumber(tenant.penaltyRate),
        plotName: plot?.name ?? "",
        plotLocation: plot?.location ?? "",
        unitNumber: unit?.unitNumber ?? "",
        unitType: unit?.unitType ?? "",
        waterType: unit?.waterType ?? "",
        powerType: unit?.powerType ?? "",
      },
      billing,
      payments: tenantPayments.map((p) => serializePayment(p, tenantMap, unitMap, plotMap)),
      requests: reqRows.map((r) => ({
        id: r.id,
        tenantId: tenant.id,
        tenantName: tenant.fullName,
        tenantPhone: tenant.phone,
        unitId: unit?.id ?? null,
        unitNumber: unit?.unitNumber ?? "",
        plotId: plot?.id ?? null,
        plotName: plot?.name ?? "",
        type: r.type as RequestType,
        priority: r.priority as RequestPriority,
        subject: r.subject,
        description: r.description,
        preferredDate: r.preferredDate,
        status: r.status as RequestStatus,
        managerResponse: r.managerResponse,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      settings,
    };

    return NextResponse.json(response, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("GET /api/tenant-portal/me error:", err);
    return NextResponse.json({ error: "Failed to load your tenant portal." }, { status: 500 });
  }
}
