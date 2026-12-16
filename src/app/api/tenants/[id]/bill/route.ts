import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { monthlyBills, tenants } from "@/db/schema";
import { isValidBillingMonth } from "@/lib/format";
import { isUuid } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const billSchema = z.object({
  billingMonth: z.string().refine(isValidBillingMonth, "Billing month must be YYYY-MM."),
  baseRent: z.coerce.number().min(0).max(100_000_000),
  waterBill: z.coerce.number().min(0).max(100_000_000).default(0),
  electricityBill: z.coerce.number().min(0).max(100_000_000).default(0),
  penaltyFee: z.coerce.number().min(0).max(100_000_000).default(0),
  otherCharges: z.coerce.number().min(0).max(100_000_000).default(0),
  notes: z.string().trim().max(500).optional().default(""),
  updateDefaults: z.boolean().optional().default(false),
});

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid tenant ID." }, { status: 400 });

    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
    if (!tenant) return NextResponse.json({ error: "Tenant not found." }, { status: 404 });

    const body = await req.json();
    const parsed = billSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid bill values." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [saved] = await db
      .insert(monthlyBills)
      .values({
        tenantId: id,
        unitId: tenant.unitId,
        billingMonth: d.billingMonth,
        baseRent: d.baseRent.toFixed(2),
        waterBill: d.waterBill.toFixed(2),
        electricityBill: d.electricityBill.toFixed(2),
        penaltyFee: d.penaltyFee.toFixed(2),
        otherCharges: d.otherCharges.toFixed(2),
        notes: d.notes,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [monthlyBills.tenantId, monthlyBills.billingMonth],
        set: {
          unitId: tenant.unitId,
          baseRent: d.baseRent.toFixed(2),
          waterBill: d.waterBill.toFixed(2),
          electricityBill: d.electricityBill.toFixed(2),
          penaltyFee: d.penaltyFee.toFixed(2),
          otherCharges: d.otherCharges.toFixed(2),
          notes: d.notes,
          updatedAt: new Date(),
        },
      })
      .returning();

    if (d.updateDefaults) {
      await db
        .update(tenants)
        .set({
          rentAmount: d.baseRent.toFixed(2),
          waterRate: d.waterBill.toFixed(2),
          electricityRate: d.electricityBill.toFixed(2),
          penaltyRate: d.penaltyFee.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, id));
    }

    return NextResponse.json(saved);
  } catch (err) {
    console.error("PUT /api/tenants/[id]/bill error:", err);
    return NextResponse.json({ error: "Failed to save monthly bill." }, { status: 500 });
  }
}
