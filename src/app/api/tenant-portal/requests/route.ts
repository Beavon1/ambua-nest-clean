import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tenantRequests, tenants } from "@/db/schema";
import { getAuthenticatedTenantId } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const createRequestSchema = z.object({
  type: z.enum(["maintenance", "notice"]),
  priority: z.enum(["low", "normal", "urgent"]).default("normal"),
  subject: z.string().trim().min(2, "Please provide a brief subject.").max(160),
  description: z.string().trim().min(4, "Please describe the issue or notice.").max(2000),
  preferredDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
});

export async function POST(req: Request) {
  try {
    const tenantId = await getAuthenticatedTenantId();
    if (!tenantId) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }

    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (!tenant) {
      return NextResponse.json({ error: "Tenant record not found." }, { status: 401 });
    }

    const body = await req.json();
    const parsed = createRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request details." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [created] = await db
      .insert(tenantRequests)
      .values({
        tenantId: tenant.id,
        unitId: tenant.unitId,
        plotId: tenant.plotId,
        type: d.type,
        priority: d.priority,
        subject: d.subject,
        description: d.description,
        preferredDate: d.preferredDate || null,
        status: "open",
      })
      .returning();

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("POST /api/tenant-portal/requests error:", err);
    return NextResponse.json({ error: "Failed to submit request." }, { status: 500 });
  }
}
