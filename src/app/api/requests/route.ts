import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { plots, tenantRequests, tenants, units } from "@/db/schema";
import type { RequestPriority, RequestStatus, RequestType, TenantRequestDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const typeFilter = searchParams.get("type") || "all";
    const statusFilter = searchParams.get("status") || "all";

    const [allReqs, allTenants, allUnits, allPlots] = await Promise.all([
      db.select().from(tenantRequests).orderBy(desc(tenantRequests.createdAt)),
      db.select().from(tenants),
      db.select().from(units),
      db.select().from(plots),
    ]);

    const tenantMap = new Map(allTenants.map((t) => [t.id, t]));
    const unitMap = new Map(allUnits.map((u) => [u.id, u]));
    const plotMap = new Map(allPlots.map((p) => [p.id, p]));

    const items: TenantRequestDTO[] = allReqs
      .filter((r) => {
        if (typeFilter !== "all" && r.type !== typeFilter) return false;
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        return true;
      })
      .map((r) => {
        const t = tenantMap.get(r.tenantId);
        const u = r.unitId ? unitMap.get(r.unitId) : t?.unitId ? unitMap.get(t.unitId) : undefined;
        const pl = r.plotId
          ? plotMap.get(r.plotId)
          : u?.plotId
            ? plotMap.get(u.plotId)
            : undefined;
        return {
          id: r.id,
          tenantId: r.tenantId,
          tenantName: t?.fullName ?? "Tenant",
          tenantPhone: t?.phone ?? "",
          unitId: r.unitId ?? t?.unitId ?? null,
          unitNumber: u?.unitNumber ?? "",
          plotId: r.plotId ?? u?.plotId ?? null,
          plotName: pl?.name ?? "",
          type: r.type as RequestType,
          priority: r.priority as RequestPriority,
          subject: r.subject,
          description: r.description,
          preferredDate: r.preferredDate,
          status: r.status as RequestStatus,
          managerResponse: r.managerResponse,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        };
      });

    return NextResponse.json({
      requests: items,
      openCount: allReqs.filter((r) => r.status === "open" || r.status === "in_progress").length,
    });
  } catch (err) {
    console.error("GET /api/requests error:", err);
    return NextResponse.json({ error: "Failed to load tenant requests." }, { status: 500 });
  }
}
