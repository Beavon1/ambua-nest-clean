import { NextResponse } from "next/server";
import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { monthlyBills, payments, plots, tenants, units } from "@/db/schema";
import {
  getCurrentMonth,
  getTodayDate,
  isValidBillingMonth,
  normalizePhone,
  toNumber,
} from "@/lib/format";
import {
  computeMonthlyBreakdown,
  generateAccessCode,
  getAgencySettings,
  isUuid,
  serializePayment,
} from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const updateTenantSchema = z.object({
  fullName: z.string().trim().min(1).max(140).optional(),
  phone: z.string().trim().min(6).max(40).optional(),
  email: z.string().trim().max(160).optional(),
  nationalId: z.string().trim().max(60).optional(),
  moveInDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  plotId: z.string().uuid().nullable().optional(),
  unitId: z.string().uuid().nullable().optional(),
  rentAmount: z.coerce.number().min(0).max(100_000_000).optional(),
  depositAmount: z.coerce.number().min(0).max(100_000_000).optional(),
  depositPaid: z.coerce.number().min(0).max(100_000_000).optional(),
  waterRate: z.coerce.number().min(0).max(100_000_000).optional(),
  electricityRate: z.coerce.number().min(0).max(100_000_000).optional(),
  penaltyRate: z.coerce.number().min(0).max(100_000_000).optional(),
  status: z.enum(["active", "notice", "vacated"]).optional(),
  noticeDate: z.string().trim().nullable().optional(),
  expectedVacateDate: z.string().trim().nullable().optional(),
  noticeReason: z.string().trim().max(500).optional(),
  vacatedDate: z.string().trim().nullable().optional(),
  emergencyContact: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(1000).optional(),
  regenerateAccessCode: z.boolean().optional(),
  action: z.enum(["set_notice", "cancel_notice", "mark_vacant", "reactivate"]).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid tenant ID." }, { status: 400 });

    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month");
    const billingMonth = isValidBillingMonth(monthParam) ? monthParam : getCurrentMonth();

    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
    if (!tenant) return NextResponse.json({ error: "Tenant not found." }, { status: 404 });

    const [settings, allPlots, allUnits, tenantPayments, bills] = await Promise.all([
      getAgencySettings(),
      db.select().from(plots),
      db.select().from(units),
      db
        .select()
        .from(payments)
        .where(eq(payments.tenantId, id))
        .orderBy(desc(payments.paymentDate), desc(payments.createdAt)),
      db
        .select()
        .from(monthlyBills)
        .where(and(eq(monthlyBills.tenantId, id), eq(monthlyBills.billingMonth, billingMonth)))
        .limit(1),
    ]);

    const plotMap = new Map(allPlots.map((p) => [p.id, p]));
    const unitMap = new Map(allUnits.map((u) => [u.id, u]));
    const tenantMap = new Map([[tenant.id, tenant]]);

    const unit = tenant.unitId ? unitMap.get(tenant.unitId) : undefined;
    const plot = tenant.plotId
      ? plotMap.get(tenant.plotId)
      : unit
        ? plotMap.get(unit.plotId)
        : undefined;

    const monthPayments = tenantPayments.filter((p) => p.billingMonth === billingMonth);
    const billing = computeMonthlyBreakdown({
      billingMonth,
      tenant,
      bill: bills[0] ?? null,
      tenantPaymentsForMonth: monthPayments,
      defaultDueDay: settings.defaultDueDay,
    });

    return NextResponse.json({
      tenant: {
        id: tenant.id,
        fullName: tenant.fullName,
        phone: tenant.phone,
        phoneNormalized: tenant.phoneNormalized,
        email: tenant.email,
        nationalId: tenant.nationalId,
        moveInDate: tenant.moveInDate,
        plotId: tenant.plotId ?? unit?.plotId ?? null,
        plotName: plot?.name ?? "",
        plotLocation: plot?.location ?? "",
        unitId: tenant.unitId,
        unitNumber: unit?.unitNumber ?? "",
        unitType: unit?.unitType ?? "",
        waterType: unit?.waterType ?? "",
        powerType: unit?.powerType ?? "",
        rentAmount: toNumber(tenant.rentAmount),
        depositAmount: toNumber(tenant.depositAmount),
        depositPaid: toNumber(tenant.depositPaid),
        waterRate: toNumber(tenant.waterRate),
        electricityRate: toNumber(tenant.electricityRate),
        penaltyRate: toNumber(tenant.penaltyRate),
        status: tenant.status,
        noticeDate: tenant.noticeDate,
        expectedVacateDate: tenant.expectedVacateDate,
        noticeReason: tenant.noticeReason,
        vacatedDate: tenant.vacatedDate,
        accessCode: tenant.accessCode,
        emergencyContact: tenant.emergencyContact,
        notes: tenant.notes,
        billing,
      },
      billing,
      payments: tenantPayments.map((p) => serializePayment(p, tenantMap, unitMap, plotMap)),
      settings,
    });
  } catch (err) {
    console.error("GET /api/tenants/[id] error:", err);
    return NextResponse.json({ error: "Failed to load tenant details." }, { status: 500 });
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid tenant ID." }, { status: 400 });

    const [existing] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
    if (!existing) return NextResponse.json({ error: "Tenant not found." }, { status: 404 });

    const body = await req.json();
    const parsed = updateTenantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid tenant update." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const patch: Partial<typeof tenants.$inferInsert> = { updatedAt: new Date() };

    if (d.fullName !== undefined) patch.fullName = d.fullName;
    if (d.phone !== undefined) {
      const norm = normalizePhone(d.phone);
      if (norm.length < 6) {
        return NextResponse.json({ error: "Invalid phone number." }, { status: 400 });
      }
      patch.phone = d.phone;
      patch.phoneNormalized = norm;
    }
    if (d.email !== undefined) patch.email = d.email;
    if (d.nationalId !== undefined) patch.nationalId = d.nationalId;
    if (d.moveInDate !== undefined) patch.moveInDate = d.moveInDate;
    if (d.rentAmount !== undefined) patch.rentAmount = d.rentAmount.toFixed(2);
    if (d.depositAmount !== undefined) patch.depositAmount = d.depositAmount.toFixed(2);
    if (d.depositPaid !== undefined) patch.depositPaid = d.depositPaid.toFixed(2);
    if (d.waterRate !== undefined) patch.waterRate = d.waterRate.toFixed(2);
    if (d.electricityRate !== undefined) patch.electricityRate = d.electricityRate.toFixed(2);
    if (d.penaltyRate !== undefined) patch.penaltyRate = d.penaltyRate.toFixed(2);
    if (d.emergencyContact !== undefined) patch.emergencyContact = d.emergencyContact;
    if (d.notes !== undefined) patch.notes = d.notes;
    if (d.noticeDate !== undefined) patch.noticeDate = d.noticeDate || null;
    if (d.expectedVacateDate !== undefined) {
      patch.expectedVacateDate = d.expectedVacateDate || null;
    }
    if (d.noticeReason !== undefined) patch.noticeReason = d.noticeReason;
    if (d.vacatedDate !== undefined) patch.vacatedDate = d.vacatedDate || null;
    if (d.status !== undefined) patch.status = d.status;

    if (d.action === "set_notice") {
      patch.status = "notice";
      patch.noticeDate = d.noticeDate || getTodayDate();
      patch.expectedVacateDate = d.expectedVacateDate || null;
      if (d.noticeReason !== undefined) patch.noticeReason = d.noticeReason;
    } else if (d.action === "cancel_notice") {
      patch.status = "active";
      patch.noticeDate = null;
      patch.expectedVacateDate = null;
      patch.noticeReason = "";
    } else if (d.action === "mark_vacant") {
      patch.status = "vacated";
      patch.vacatedDate = d.vacatedDate || getTodayDate();
    } else if (d.action === "reactivate") {
      patch.status = "active";
      patch.vacatedDate = null;
    }

    if (d.regenerateAccessCode) {
      patch.accessCode = generateAccessCode();
    }

    const nextStatus = patch.status ?? existing.status;
    const nextUnitId = d.unitId !== undefined ? d.unitId : existing.unitId;
    let nextPlotId = d.plotId !== undefined ? d.plotId : existing.plotId;

    if (nextUnitId && nextUnitId !== existing.unitId) {
      const [newUnit] = await db.select().from(units).where(eq(units.id, nextUnitId)).limit(1);
      if (!newUnit) {
        return NextResponse.json({ error: "Selected unit not found." }, { status: 404 });
      }
      nextPlotId = newUnit.plotId;
      if (nextStatus !== "vacated") {
        const [occupant] = await db
          .select({ id: tenants.id, fullName: tenants.fullName })
          .from(tenants)
          .where(
            and(
              eq(tenants.unitId, nextUnitId),
              ne(tenants.status, "vacated"),
              ne(tenants.id, id)
            )
          )
          .limit(1);
        if (occupant) {
          return NextResponse.json(
            { error: `Unit ${newUnit.unitNumber} is already occupied by ${occupant.fullName}.` },
            { status: 409 }
          );
        }
      }
    }

    if (d.unitId !== undefined) patch.unitId = nextUnitId;
    if (d.plotId !== undefined || (nextUnitId && nextUnitId !== existing.unitId)) {
      patch.plotId = nextPlotId;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx.update(tenants).set(patch).where(eq(tenants.id, id)).returning();

      // Update old unit occupancy if vacated or reassigned
      if (existing.unitId && (existing.unitId !== nextUnitId || nextStatus === "vacated")) {
        const [other] = await tx
          .select({ id: tenants.id })
          .from(tenants)
          .where(
            and(
              eq(tenants.unitId, existing.unitId),
              ne(tenants.status, "vacated"),
              ne(tenants.id, id)
            )
          )
          .limit(1);
        if (!other) {
          await tx
            .update(units)
            .set({ status: "vacant", updatedAt: new Date() })
            .where(eq(units.id, existing.unitId));
        }
      }

      // Mark new/current unit occupied if tenant is active/notice
      if (nextUnitId && nextStatus !== "vacated") {
        await tx
          .update(units)
          .set({ status: "occupied", updatedAt: new Date() })
          .where(eq(units.id, nextUnitId));
      }

      return row;
    });

    return NextResponse.json(updated);
  } catch (err) {
    console.error("PATCH /api/tenants/[id] error:", err);
    return NextResponse.json({ error: "Failed to update tenant." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid tenant ID." }, { status: 400 });

    const [existing] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
    if (!existing) return NextResponse.json({ error: "Tenant not found." }, { status: 404 });

    await db.transaction(async (tx) => {
      await tx.delete(tenants).where(eq(tenants.id, id));
      if (existing.unitId && existing.status !== "vacated") {
        const [other] = await tx
          .select({ id: tenants.id })
          .from(tenants)
          .where(and(eq(tenants.unitId, existing.unitId), ne(tenants.status, "vacated")))
          .limit(1);
        if (!other) {
          await tx
            .update(units)
            .set({ status: "vacant", updatedAt: new Date() })
            .where(eq(units.id, existing.unitId));
        }
      }
    });

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("DELETE /api/tenants/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete tenant." }, { status: 500 });
  }
}
