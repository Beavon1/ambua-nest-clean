import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tenants, units } from "@/db/schema";
import { getCurrentMonth, getTodayDate, isValidBillingMonth, normalizePhone, toNumber } from "@/lib/format";
import { generateAccessCode, isPgUniqueError, isUuid, queryDashboardData } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const createTenantSchema = z.object({
  fullName: z.string().trim().min(1, "Tenant full name is required.").max(140),
  phone: z.string().trim().min(6, "Valid phone number is required.").max(40),
  email: z.string().trim().max(160).optional().default(""),
  nationalId: z.string().trim().max(60).optional().default(""),
  moveInDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Move-in date must be YYYY-MM-DD.")
    .optional(),
  plotId: z.string().uuid().nullable().optional(),
  unitId: z.string().uuid().nullable().optional(),
  rentAmount: z.coerce.number().min(0).max(100_000_000).default(0),
  depositAmount: z.coerce.number().min(0).max(100_000_000).default(0),
  depositPaid: z.coerce.number().min(0).max(100_000_000).default(0),
  waterRate: z.coerce.number().min(0).max(100_000_000).default(0),
  electricityRate: z.coerce.number().min(0).max(100_000_000).default(0),
  penaltyRate: z.coerce.number().min(0).max(100_000_000).default(0),
  emergencyContact: z.string().trim().max(160).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month");
    const billingMonth = isValidBillingMonth(monthParam) ? monthParam : getCurrentMonth();
    const plotIdParam = searchParams.get("plotId") || "";
    const status = searchParams.get("status") || "all";
    const unitType = searchParams.get("unitType") || "";
    const waterType = searchParams.get("waterType") || "";
    const powerType = searchParams.get("powerType") || "";
    const paymentStatus = searchParams.get("paymentStatus") || "";
    const search = searchParams.get("search") || "";

    const data = await queryDashboardData({
      billingMonth,
      plotId: isUuid(plotIdParam) ? plotIdParam : undefined,
      unitType: unitType && unitType !== "all" ? unitType : undefined,
      waterType: waterType && waterType !== "all" ? waterType : undefined,
      powerType: powerType && powerType !== "all" ? powerType : undefined,
      paymentStatus:
        paymentStatus && ["paid", "partial", "unpaid", "overpaid"].includes(paymentStatus)
          ? paymentStatus
          : undefined,
      search: search || undefined,
      lifecycleStatus: status === "all" ? "all" : status,
    });

    return NextResponse.json({
      billingMonth,
      tenants: data.tenants,
      plots: data.plots,
      availableUnitTypes: data.availableUnitTypes,
    });
  } catch (err) {
    console.error("GET /api/tenants error:", err);
    return NextResponse.json({ error: "Failed to load tenants." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createTenantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid tenant details." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const phoneNormalized = normalizePhone(d.phone);
    if (phoneNormalized.length < 6) {
      return NextResponse.json({ error: "Please enter a valid phone number." }, { status: 400 });
    }

    let resolvedPlotId = d.plotId ?? null;
    const resolvedUnitId = d.unitId ?? null;

    if (resolvedUnitId) {
      const [unit] = await db.select().from(units).where(eq(units.id, resolvedUnitId)).limit(1);
      if (!unit) {
        return NextResponse.json({ error: "Selected unit does not exist." }, { status: 404 });
      }
      resolvedPlotId = unit.plotId;

      const [existingOccupant] = await db
        .select({ id: tenants.id, fullName: tenants.fullName })
        .from(tenants)
        .where(and(eq(tenants.unitId, resolvedUnitId), ne(tenants.status, "vacated")))
        .limit(1);

      if (existingOccupant) {
        return NextResponse.json(
          {
            error: `Unit ${unit.unitNumber} is already assigned to ${existingOccupant.fullName}. Mark it vacant first or choose another unit.`,
          },
          { status: 409 }
        );
      }
    }

    // Generate unique access code with retry
    let accessCode = generateAccessCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const [dup] = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.accessCode, accessCode))
        .limit(1);
      if (!dup) break;
      accessCode = generateAccessCode();
    }

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(tenants)
        .values({
          fullName: d.fullName,
          phone: d.phone,
          phoneNormalized,
          email: d.email,
          nationalId: d.nationalId,
          moveInDate: d.moveInDate || getTodayDate(),
          plotId: resolvedPlotId,
          unitId: resolvedUnitId,
          rentAmount: d.rentAmount.toFixed(2),
          depositAmount: d.depositAmount.toFixed(2),
          depositPaid: d.depositPaid.toFixed(2),
          waterRate: d.waterRate.toFixed(2),
          electricityRate: d.electricityRate.toFixed(2),
          penaltyRate: d.penaltyRate.toFixed(2),
          status: "active",
          accessCode,
          emergencyContact: d.emergencyContact,
          notes: d.notes,
        })
        .returning();

      if (resolvedUnitId) {
        await tx
          .update(units)
          .set({ status: "occupied", updatedAt: new Date() })
          .where(eq(units.id, resolvedUnitId));
      }

      return row;
    });

    return NextResponse.json(
      {
        ...created,
        rentAmount: toNumber(created.rentAmount),
        depositAmount: toNumber(created.depositAmount),
        depositPaid: toNumber(created.depositPaid),
        waterRate: toNumber(created.waterRate),
        electricityRate: toNumber(created.electricityRate),
        penaltyRate: toNumber(created.penaltyRate),
      },
      { status: 201 }
    );
  } catch (err) {
    if (isPgUniqueError(err)) {
      return NextResponse.json({ error: "Duplicate tenant access code. Please retry." }, { status: 409 });
    }
    console.error("POST /api/tenants error:", err);
    return NextResponse.json({ error: "Failed to create tenant." }, { status: 500 });
  }
}
