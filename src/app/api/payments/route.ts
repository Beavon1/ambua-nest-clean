import { NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { payments, plots, tenants, units } from "@/db/schema";
import { getCurrentMonth, getTodayDate, isValidBillingMonth, roundMoney } from "@/lib/format";
import {
  generateCashTxnCode,
  generateReceiptRef,
  isPgUniqueError,
  isUuid,
  serializePayment,
} from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const createPaymentSchema = z.object({
  tenantId: z.string().uuid("Please select a tenant."),
  billingMonth: z
    .string()
    .refine(isValidBillingMonth, "Billing month must be YYYY-MM.")
    .optional(),
  amount: z.coerce.number().positive("Amount must be greater than KSh 0.").max(100_000_000),
  paymentMethod: z
    .enum(["M-Pesa", "Bank Transfer", "Cash", "Cheque", "Other"])
    .default("M-Pesa"),
  transactionCode: z.string().trim().max(64).optional().default(""),
  senderName: z.string().trim().max(140).optional().default(""),
  paymentDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Payment date must be YYYY-MM-DD.")
    .optional(),
  rawSms: z.string().trim().max(2000).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
});

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);

    // Quick duplicate check endpoint
    const checkCode = (searchParams.get("checkCode") || "").trim().toUpperCase();
    if (checkCode) {
      const [existing] = await db
        .select({
          id: payments.id,
          receiptRef: payments.receiptRef,
          transactionCode: payments.transactionCode,
          amount: payments.amount,
          paymentDate: payments.paymentDate,
          status: payments.status,
        })
        .from(payments)
        .where(sql`upper(${payments.transactionCode}) = ${checkCode}`)
        .limit(1);
      return NextResponse.json({ exists: Boolean(existing), payment: existing ?? null });
    }

    const month = searchParams.get("month") || "";
    const status = searchParams.get("status") || "all";
    const plotId = searchParams.get("plotId") || "";
    const tenantIdParam = searchParams.get("tenantId") || "";
    const methodParam = searchParams.get("method") || "";
    const searchParam = (searchParams.get("search") || "").trim().toLowerCase();

    const [allPayments, allTenants, allUnits, allPlots] = await Promise.all([
      db.select().from(payments).orderBy(desc(payments.paymentDate), desc(payments.createdAt)),
      db.select().from(tenants),
      db.select().from(units),
      db.select().from(plots),
    ]);

    const tenantMap = new Map(allTenants.map((t) => [t.id, t]));
    const unitMap = new Map(allUnits.map((u) => [u.id, u]));
    const plotMap = new Map(allPlots.map((p) => [p.id, p]));

    const counts = { all: 0, approved: 0, pending: 0, rejected: 0 };
    const serialized = allPayments.map((p) => {
      counts.all++;
      if (p.status === "approved") counts.approved++;
      else if (p.status === "pending") counts.pending++;
      else if (p.status === "rejected") counts.rejected++;
      return serializePayment(p, tenantMap, unitMap, plotMap);
    });

    const filtered = serialized.filter((p) => {
      if (month && month !== "all" && isValidBillingMonth(month) && p.billingMonth !== month) {
        return false;
      }
      if (status && status !== "all" && p.status !== status) return false;
      if (plotId && isUuid(plotId) && p.plotId !== plotId) return false;
      if (tenantIdParam && isUuid(tenantIdParam) && p.tenantId !== tenantIdParam) return false;
      if (methodParam && methodParam !== "all" && p.paymentMethod !== methodParam) return false;
      if (searchParam) {
        const hay = [
          p.transactionCode,
          p.receiptRef,
          p.tenantName,
          p.tenantPhone,
          p.senderName,
          p.unitNumber,
          p.plotName,
          p.paymentMethod,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(searchParam)) return false;
      }
      return true;
    });

    const filteredApprovedTotal = roundMoney(
      filtered.filter((p) => p.status === "approved").reduce((sum, p) => sum + p.amount, 0)
    );
    const filteredPendingTotal = roundMoney(
      filtered.filter((p) => p.status === "pending").reduce((sum, p) => sum + p.amount, 0)
    );

    return NextResponse.json({
      payments: filtered,
      counts,
      totals: {
        approved: filteredApprovedTotal,
        pending: filteredPendingTotal,
      },
    });
  } catch (err) {
    console.error("GET /api/payments error:", err);
    return NextResponse.json({ error: "Failed to load payments ledger." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment details." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, d.tenantId)).limit(1);
    if (!tenant) {
      return NextResponse.json({ error: "Selected tenant was not found." }, { status: 404 });
    }

    const paymentDate = d.paymentDate || getTodayDate();
    const billingMonth = d.billingMonth || getCurrentMonth();

    let txnCode = d.transactionCode.trim().toUpperCase();
    if (!txnCode) {
      if (d.paymentMethod === "Cash") {
        txnCode = generateCashTxnCode(paymentDate);
      } else {
        return NextResponse.json(
          { error: "Transaction code / reference is required to prevent duplicate entries." },
          { status: 400 }
        );
      }
    }

    // Explicit duplicate check before insert for a friendly error message
    const [dup] = await db
      .select({
        id: payments.id,
        receiptRef: payments.receiptRef,
        transactionCode: payments.transactionCode,
        paymentDate: payments.paymentDate,
      })
      .from(payments)
      .where(sql`upper(${payments.transactionCode}) = ${txnCode}`)
      .limit(1);

    if (dup) {
      return NextResponse.json(
        {
          error: `Duplicate transaction code "${txnCode}". It was already recorded under receipt ${dup.receiptRef} on ${dup.paymentDate}.`,
          code: "DUPLICATE_TRANSACTION_CODE",
        },
        { status: 409 }
      );
    }

    const receiptRef = generateReceiptRef(billingMonth);
    const [created] = await db
      .insert(payments)
      .values({
        receiptRef,
        tenantId: tenant.id,
        unitId: tenant.unitId,
        plotId: tenant.plotId,
        billingMonth,
        amount: d.amount.toFixed(2),
        paymentMethod: d.paymentMethod,
        transactionCode: txnCode,
        senderName: d.senderName || tenant.fullName,
        paymentDate,
        rawSms: d.rawSms,
        notes: d.notes,
        status: "approved",
        submittedBy: "manager",
        reviewedAt: new Date(),
      })
      .returning();

    const [allUnits, allPlots] = await Promise.all([
      tenant.unitId ? db.select().from(units).where(eq(units.id, tenant.unitId)) : Promise.resolve([]),
      tenant.plotId ? db.select().from(plots).where(eq(plots.id, tenant.plotId)) : Promise.resolve([]),
    ]);

    const dto = serializePayment(
      created,
      new Map([[tenant.id, tenant]]),
      new Map(allUnits.map((u) => [u.id, u])),
      new Map(allPlots.map((p) => [p.id, p]))
    );

    return NextResponse.json(dto, { status: 201 });
  } catch (err) {
    if (isPgUniqueError(err)) {
      return NextResponse.json(
        {
          error: "Duplicate transaction code. This payment reference has already been recorded.",
          code: "DUPLICATE_TRANSACTION_CODE",
        },
        { status: 409 }
      );
    }
    console.error("POST /api/payments error:", err);
    return NextResponse.json({ error: "Failed to record payment." }, { status: 500 });
  }
}
