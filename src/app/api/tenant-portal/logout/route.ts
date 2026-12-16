import { NextResponse } from "next/server";
import { TENANT_SESSION_COOKIE } from "@/lib/constants";
import { deleteCurrentTenantSession, isHttpsRequest } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await deleteCurrentTenantSession();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(TENANT_SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttpsRequest(req),
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    console.error("POST /api/tenant-portal/logout error:", err);
    return NextResponse.json({ error: "Failed to sign out." }, { status: 500 });
  }
}
