import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { plots, units } from "@/db/schema";
import type { PlotDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

const plotSchema = z.object({
  name: z.string().trim().min(1, "Plot / building name is required.").max(140),
  code: z.string().trim().max(40).optional().default(""),
  location: z.string().trim().max(240).optional().default(""),
  caretakerName: z.string().trim().max(120).optional().default(""),
  caretakerPhone: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
});

export async function GET() {
  try {
    const [allPlots, allUnits] = await Promise.all([
      db.select().from(plots).orderBy(asc(plots.name)),
      db.select().from(units),
    ]);

    const counts = new Map<string, { total: number; occupied: number; vacant: number }>();
    for (const u of allUnits) {
      const c = counts.get(u.plotId) ?? { total: 0, occupied: 0, vacant: 0 };
      c.total++;
      if (u.status === "occupied") c.occupied++;
      else c.vacant++;
      counts.set(u.plotId, c);
    }

    const result: PlotDTO[] = allPlots.map((p) => {
      const c = counts.get(p.id) ?? { total: 0, occupied: 0, vacant: 0 };
      return {
        id: p.id,
        name: p.name,
        code: p.code,
        location: p.location,
        caretakerName: p.caretakerName,
        caretakerPhone: p.caretakerPhone,
        notes: p.notes,
        totalUnits: c.total,
        occupiedUnits: c.occupied,
        vacantUnits: c.vacant,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      };
    });

    return NextResponse.json({ plots: result });
  } catch (err) {
    console.error("GET /api/plots error:", err);
    return NextResponse.json({ error: "Failed to load plots." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = plotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid plot details." },
        { status: 400 }
      );
    }

    const [created] = await db.insert(plots).values(parsed.data).returning();
    const dto: PlotDTO = {
      id: created.id,
      name: created.name,
      code: created.code,
      location: created.location,
      caretakerName: created.caretakerName,
      caretakerPhone: created.caretakerPhone,
      notes: created.notes,
      totalUnits: 0,
      occupiedUnits: 0,
      vacantUnits: 0,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
    return NextResponse.json(dto, { status: 201 });
  } catch (err) {
    console.error("POST /api/plots error:", err);
    return NextResponse.json({ error: "Failed to create plot." }, { status: 500 });
  }
}
