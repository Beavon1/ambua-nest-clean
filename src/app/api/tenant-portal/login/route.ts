import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tenants, units } from "@/db/schema";
import { TENANT_SESSION_COOKIE } from "@/lib/constants";
import { normalizePhone } from "@/lib/format";
import { createTenantSession, isHttpsRequest } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const loginSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("code"),
    accessCode: z.string().trim().min(4, "Please enter your Tenant Access Code.").max(40),
  }),
  z.object({
    mode: z.literal("phone_unit"),
    phone: z.string().trim().min(6, "Please enter your registered phone number.").max(40),
    unitNumber: z.string().trim().min(1, "Please enter your house / unit number.").max(40),
  }),
]);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please check your sign-in details." },
        { status: 400 }
      );
    }

    let matchedTenant: typeof tenants.$inferSelect | undefined;

    if (parsed.data.mode === "code") {
      const code = parsed.data.accessCode.trim().toUpperCase();
      const [found] = await db
        .select()
        .from(tenants)
        .where(sql`upper(${tenants.accessCode}) = ${code}`)
        .limit(1);
      matchedTenant = found;
    } else {
      const normPhone = normalizePhone(parsed.data.phone);
      const unitTarget = parsed.data.unitNumber.trim().toLowerCase();
      if (normPhone.length >= 6 && unitTarget) {
        const candidates = await db
          .select({ tenant: tenants, unit: units })
          .from(tenants)
          .innerJoin(units, eq(tenants.unitId, units.id))
          .where(eq(tenants.phoneNormalized, normPhone));

        // Prefer active/notice tenant if a phone matches both old and current record
        const matching = candidates.filter(
          (c) => c.unit.unitNumber.trim().toLowerCase() === unitTarget
        );
        matchedTenant =
          matching.find((m) => m.tenant.status !== "vacated")?.tenant ?? matching[0]?.tenant;
      }
    }

    if (!matchedTenant) {
      return NextResponse.json(
        {
          error:
            "No tenant record matched those details. Please confirm your phone number and unit number, or use your Tenant Access Code.",
        },
        { status: 401 }
      );
    }

    const { token, expiresAt } = await createTenantSession(matchedTenant.id);
    const res = NextResponse.json({
      ok: true,
      tenantName: matchedTenant.fullName,
    });
    res.cookies.set(TENANT_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttpsRequest(req),
      path: "/",
      expires: expiresAt,
    });
    return res;
  } catch (err) {
    console.error("POST /api/tenant-portal/login error:", err);
    return NextResponse.json({ error: "Unable to sign in right now." }, { status: 500 });
  }
}
