import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agencySettings, plots, tenants, units } from "@/db/schema";
import { DEFAULT_UNIT_TYPES } from "@/lib/constants";
import { toNumber } from "@/lib/format";
import { getAgencySettings, isPgForeignKeyError, isPgUniqueError, isUuid } from "@/lib/server/helpers";
import type { UnitDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

const createUnitSchema = z.object({
  plotId: z.string().uuid("Please select a valid plot / building."),
  unitNumber: z.string().trim().min(1, "House / unit number is required.").max(40),
  unitType: z.string().trim().min(1, "Unit type is required.").max(60).default("One Bedroom"),
  waterType: z.enum(["Postpaid", "Prepaid"]).default("Postpaid"),
  powerType: z.enum(["Prepaid", "Postpaid"]).default("Prepaid"),
  status: z.enum(["occupied", "vacant"]).default("vacant"),
  rentAmount: z.coerce.number().min(0).max(100_000_000).default(0),
  depositAmount: z.coerce.number().min(0).max(100_000_000).default(0),
  defaultWaterBill: z.coerce.number().min(0).max(100_000_000).default(0),
  defaultElectricityBill: z.coerce.number().min(0).max(100_000_000).default(0),
  defaultPenaltyFee: z.coerce.number().min(0).max(100_000_000).default(0),
  notes: z.string().trim().max(1000).optional().default(""),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const plotId = searchParams.get("plotId") || "";
    const status = searchParams.get("status") || "";
    const unitType = searchParams.get("unitType") || "";
    const waterType = searchParams.get("waterType") || "";
    const powerType = searchParams.get("powerType") || "";
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const [allPlots, allUnits, allTenants] = await Promise.all([
      db.select().from(plots),
      db.select().from(units),
      db.select().from(tenants),
    ]);

    const plotMap = new Map(allPlots.map((p) => [p.id, p]));
    const activeTenantByUnit = new Map<string, typeof tenants.$inferSelect>();
    for (const t of allTenants) {
      if (t.unitId && t.status !== "vacated") {
        activeTenantByUnit.set(t.unitId, t);
      }
    }

    const list: UnitDTO[] = allUnits
      .filter((u) => {
        if (plotId && isUuid(plotId) && u.plotId !== plotId) return false;
        if (status && status !== "all" && u.status !== status) return false;
        if (unitType && unitType !== "all" && u.unitType !== unitType) return false;
        if (waterType && waterType !== "all" && u.waterType !== waterType) return false;
        if (powerType && powerType !== "all" && u.powerType !== powerType) return false;
        if (search) {
          const pl = plotMap.get(u.plotId);
          const t = activeTenantByUnit.get(u.id);
          const hay = [u.unitNumber, u.unitType, pl?.name ?? "", t?.fullName ?? ""]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((u) => {
        const pl = plotMap.get(u.plotId);
        const t = activeTenantByUnit.get(u.id);
        return {
          id: u.id,
          plotId: u.plotId,
          plotName: pl?.name ?? "",
          plotLocation: pl?.location ?? "",
          unitNumber: u.unitNumber,
          unitType: u.unitType,
          waterType: u.waterType === "Prepaid" ? "Prepaid" : "Postpaid",
          powerType: u.powerType === "Postpaid" ? "Postpaid" : "Prepaid",
          status: u.status === "occupied" ? "occupied" : "vacant",
          rentAmount: toNumber(u.rentAmount),
          depositAmount: toNumber(u.depositAmount),
          defaultWaterBill: toNumber(u.defaultWaterBill),
          defaultElectricityBill: toNumber(u.defaultElectricityBill),
          defaultPenaltyFee: toNumber(u.defaultPenaltyFee),
          notes: u.notes,
          currentTenantId: t?.id ?? null,
          currentTenantName: t?.fullName ?? null,
          currentTenantPhone: t?.phone ?? null,
          createdAt: u.createdAt.toISOString(),
          updatedAt: u.updatedAt.toISOString(),
        };
      });

    list.sort((a, b) => {
      const pCmp = a.plotName.localeCompare(b.plotName);
      if (pCmp !== 0) return pCmp;
      return a.unitNumber.localeCompare(b.unitNumber, undefined, { numeric: true });
    });

    return NextResponse.json({ units: list });
  } catch (err) {
    console.error("GET /api/units error:", err);
    return NextResponse.json({ error: "Failed to load units." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createUnitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid unit details." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [created] = await db
      .insert(units)
      .values({
        plotId: d.plotId,
        unitNumber: d.unitNumber,
        unitType: d.unitType,
        waterType: d.waterType,
        powerType: d.powerType,
        status: d.status,
        rentAmount: d.rentAmount.toFixed(2),
        depositAmount: d.depositAmount.toFixed(2),
        defaultWaterBill: d.defaultWaterBill.toFixed(2),
        defaultElectricityBill: d.defaultElectricityBill.toFixed(2),
        defaultPenaltyFee: d.defaultPenaltyFee.toFixed(2),
        notes: d.notes,
      })
      .returning();

    // Persist custom unit type into agency settings if new
    const isPreset = (DEFAULT_UNIT_TYPES as readonly string[]).includes(d.unitType);
    if (!isPreset) {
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

    return NextResponse.json(
      {
        ...created,
        rentAmount: toNumber(created.rentAmount),
        depositAmount: toNumber(created.depositAmount),
        defaultWaterBill: toNumber(created.defaultWaterBill),
        defaultElectricityBill: toNumber(created.defaultElectricityBill),
        defaultPenaltyFee: toNumber(created.defaultPenaltyFee),
      },
      { status: 201 }
    );
  } catch (err) {
    if (isPgUniqueError(err)) {
      return NextResponse.json(
        { error: "A unit with that house/unit number already exists in this plot." },
        { status: 409 }
      );
    }
    if (isPgForeignKeyError(err)) {
      return NextResponse.json({ error: "Selected plot was not found." }, { status: 404 });
    }
    console.error("POST /api/units error:", err);
    return NextResponse.json({ error: "Failed to create unit." }, { status: 500 });
  }
}
