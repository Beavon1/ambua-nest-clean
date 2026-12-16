import { NextResponse } from "next/server";
import { getCurrentMonth, isValidBillingMonth } from "@/lib/format";
import { isUuid, queryDashboardData } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month");
    const billingMonth = isValidBillingMonth(monthParam) ? monthParam : getCurrentMonth();

    const plotIdParam = searchParams.get("plotId") || "";
    const plotId = plotIdParam && isUuid(plotIdParam) ? plotIdParam : undefined;
    const unitTypeParam = (searchParams.get("unitType") || "").trim();
    const waterTypeParam = (searchParams.get("waterType") || "").trim();
    const powerTypeParam = (searchParams.get("powerType") || "").trim();
    const search = (searchParams.get("search") || "").trim();
    const paymentStatus = (searchParams.get("paymentStatus") || "").trim();
    const lifecycleStatus = (searchParams.get("lifecycleStatus") || "active_only").trim();

    const data = await queryDashboardData({
      billingMonth,
      plotId,
      unitType: unitTypeParam && unitTypeParam !== "all" ? unitTypeParam : undefined,
      waterType: waterTypeParam && waterTypeParam !== "all" ? waterTypeParam : undefined,
      powerType: powerTypeParam && powerTypeParam !== "all" ? powerTypeParam : undefined,
      search: search || undefined,
      paymentStatus:
        paymentStatus && ["paid", "partial", "unpaid", "overpaid"].includes(paymentStatus)
          ? paymentStatus
          : undefined,
      lifecycleStatus,
    });

    return NextResponse.json(data);
  } catch (err) {
    console.error("GET /api/dashboard error:", err);
    return NextResponse.json({ error: "Failed to load dashboard data." }, { status: 500 });
  }
}
