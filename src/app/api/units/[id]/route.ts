import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agencySettings, monthlyBills, tenants, units } from "@/db/schema";
import { DEFAULT_UNIT_TYPES } from "@/lib/constants";
import { getCurrentMonth, toNumber } from "@/lib/format";
import { getAgencySettings, isPgUniqueError, isUuid } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const updateUnitSchema = z.object({
  plotId: z.string().uuid().optional(),
  unitNumber: z.string().trim().min(1).max(40).optional(),
  unitType: z.string().trim().min(1).max(60).optional(),
  waterType: z.enum(["Postpaid", "Prepaid"]).optional(),
  powerType: z.enum(["Prepaid", "Postpaid"]).optional(),
  status: z.enum(["occupied", "vacant"]).optional(),
  rentAmount: z.coerce.number().min(0).max(100_000_000).optional(),
  depositAmount: z.coerce.number().min(0).max(100_000_000).optional(),
  defaultWaterBill: z.coerce.number().min(0).max(100_000_000).optional(),
  defaultElectricityBill: z.coerce.number().min(0).max(100_000_000).optional(),
  defaultPenaltyFee: z.coerce.number().min(0).max(100_000_000).optional(),
  notes: z.string().trim().max(1000).optional(),
  syncActiveTenant: z.boolean().optional(),
});

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Invalid unit ID." }, { status: 400 });
  const [unit] = await db.select().from(units).where(eq(units.id, id)).limit(1);
  if (!unit) return NextResponse.json({ error: "Unit not found." }, { status: 404 });
  return NextResponse.json(unit);
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid unit ID." }, { status: 400 });

    const body = await req.json();
    const parsed = updateUnitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid unit update." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const patch: Partial<typeof units.$inferInsert> = { updatedAt: new Date() };
    if (d.plotId !== undefined) patch.plotId = d.plotId;
    if (d.unitNumber !== undefined) patch.unitNumber = d.unitNumber;
    if (d.unitType !== undefined) patch.unitType = d.unitType;
    if (d.waterType !== undefined) patch.waterType = d.waterType;
    if (d.powerType !== undefined) patch.powerType = d.powerType;
    if (d.status !== undefined) patch.status = d.status;
    if (d.rentAmount !== undefined) patch.rentAmount = d.rentAmount.toFixed(2);
    if (d.depositAmount !== undefined) patch.depositAmount = d.depositAmount.toFixed(2);
    if (d.defaultWaterBill !== undefined) patch.defaultWaterBill = d.defaultWaterBill.toFixed(2);
    if (d.defaultElectricityBill !== undefined) {
      patch.defaultElectricityBill = d.defaultElectricityBill.toFixed(2);
    }
    if (d.defaultPenaltyFee !== undefined) {
      patch.defaultPenaltyFee = d.defaultPenaltyFee.toFixed(2);
    }
    if (d.notes !== undefined) patch.notes = d.notes;

    const [updated] = await db.update(units).set(patch).where(eq(units.id, id)).returning();
    if (!updated) return NextResponse.json({ error: "Unit not found." }, { status: 404 });

    if (d.unitType && !(DEFAULT_UNIT_TYPES as readonly string[]).includes(d.unitType)) {
      const settings = await getAgencySettings();
      if (!settings.customUnitTypes.includes(d.unitType)) {
        await db
          .update(agencySettings)
          .set({
            customUnitTypes: [...settings.customUnitTypes, d.unitType],
            updatedAt: new Date(),
          })
          .where(eq(agencySettings.id, 1));
      }
    }

    if (d.syncActiveTenant) {
      const [activeTenant] = await db
        .select()
        .from(tenants)
        .where(and(eq(tenants.unitId, id), ne(tenants.status, "vacated")))
        .limit(1);

      if (activeTenant) {
        await db
          .update(tenants)
          .set({
            plotId: updated.plotId,
            rentAmount: updated.rentAmount,
            waterRate: updated.defaultWaterBill,
            electricityRate: updated.defaultElectricityBill,
            penaltyRate: updated.defaultPenaltyFee,
            updatedAt: new Date(),
          })
          .where(eq(tenants.id, activeTenant.id));

        const currentMonth = getCurrentMonth();
        await db
          .insert(monthlyBills)
          .values({
            tenantId: activeTenant.id,
            unitId: updated.id,
            billingMonth: currentMonth,
            baseRent: updated.rentAmount,
            waterBill: updated.defaultWaterBill,
            electricityBill: updated.defaultElectricityBill,
            penaltyFee: updated.defaultPenaltyFee,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [monthlyBills.tenantId, monthlyBills.billingMonth],
            set: {
              baseRent: updated.rentAmount,
              waterBill: updated.defaultWaterBill,
              electricityBill: updated.defaultElectricityBill,
              penaltyFee: updated.defaultPenaltyFee,
              updatedAt: new Date(),
            },
          });
      }
    }

    return NextResponse.json({
      ...updated,
      rentAmount: toNumber(updated.rentAmount),
      depositAmount: toNumber(updated.depositAmount),
      defaultWaterBill: toNumber(updated.defaultWaterBill),
      defaultElectricityBill: toNumber(updated.defaultElectricityBill),
      defaultPenaltyFee: toNumber(updated.defaultPenaltyFee),
    });
  } catch (err) {
    if (isPgUniqueError(err)) {
      return NextResponse.json(
        { error: "Another unit in this plot already uses that unit number." },
        { status: 409 }
      );
    }
    console.error("PATCH /api/units/[id] error:", err);
    return NextResponse.json({ error: "Failed to update unit." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid unit ID." }, { status: 400 });

    const [deleted] = await db.delete(units).where(eq(units.id, id)).returning({ id: units.id });
    if (!deleted) return NextResponse.json({ error: "Unit not found." }, { status: 404 });
    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/units/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete unit." }, { status: 500 });
  }
}
