import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tenantRequests, tenants } from "@/db/schema";
import { getTodayDate } from "@/lib/format";
import { isUuid } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const updateRequestSchema = z.object({
  status: z.enum(["open", "in_progress", "resolved", "dismissed"]).optional(),
  managerResponse: z.string().trim().max(1000).optional(),
  applyVacateNotice: z.boolean().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid request ID." }, { status: 400 });

    const [existing] = await db
      .select()
      .from(tenantRequests)
      .where(eq(tenantRequests.id, id))
      .limit(1);
    if (!existing) return NextResponse.json({ error: "Request not found." }, { status: 404 });

    const body = await req.json();
    const parsed = updateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const patch: Partial<typeof tenantRequests.$inferInsert> = { updatedAt: new Date() };
    if (d.status !== undefined) patch.status = d.status;
    if (d.managerResponse !== undefined) patch.managerResponse = d.managerResponse;

    const [updated] = await db
      .update(tenantRequests)
      .set(patch)
      .where(eq(tenantRequests.id, id))
      .returning();

    if (d.applyVacateNotice && existing.type === "notice") {
      await db
        .update(tenants)
        .set({
          status: "notice",
          noticeDate: getTodayDate(),
          expectedVacateDate: existing.preferredDate || null,
          noticeReason: existing.subject,
          updatedAt: new Date(),
        })
        .where(eq(tenants.id, existing.tenantId));
    }

    return NextResponse.json(updated);
  } catch (err) {
    console.error("PATCH /api/requests/[id] error:", err);
    return NextResponse.json({ error: "Failed to update request." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid request ID." }, { status: 400 });
    const [deleted] = await db
      .delete(tenantRequests)
      .where(eq(tenantRequests.id, id))
      .returning({ id: tenantRequests.id });
    if (!deleted) return NextResponse.json({ error: "Request not found." }, { status: 404 });
    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/requests/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete request." }, { status: 500 });
  }
}
