import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { plots } from "@/db/schema";
import { isUuid } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const updatePlotSchema = z.object({
  name: z.string().trim().min(1, "Plot name is required.").max(140).optional(),
  code: z.string().trim().max(40).optional(),
  location: z.string().trim().max(240).optional(),
  caretakerName: z.string().trim().max(120).optional(),
  caretakerPhone: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Invalid plot ID." }, { status: 400 });
  const [plot] = await db.select().from(plots).where(eq(plots.id, id)).limit(1);
  if (!plot) return NextResponse.json({ error: "Plot not found." }, { status: 404 });
  return NextResponse.json(plot);
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid plot ID." }, { status: 400 });

    const body = await req.json();
    const parsed = updatePlotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid plot data." },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(plots)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(plots.id, id))
      .returning();

    if (!updated) return NextResponse.json({ error: "Plot not found." }, { status: 404 });
    return NextResponse.json(updated);
  } catch (err) {
    console.error("PATCH /api/plots/[id] error:", err);
    return NextResponse.json({ error: "Failed to update plot." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid plot ID." }, { status: 400 });

    const [deleted] = await db.delete(plots).where(eq(plots.id, id)).returning({ id: plots.id });
    if (!deleted) return NextResponse.json({ error: "Plot not found." }, { status: 404 });
    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/plots/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete plot." }, { status: 500 });
  }
}
