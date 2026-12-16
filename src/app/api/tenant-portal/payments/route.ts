import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { payments, tenants } from "@/db/schema";
import { getCurrentMonth, getTodayDate, isValidBillingMonth } from "@/lib/format";
import {
  generateReceiptRef,
  getAuthenticatedTenantId,
  isPgUniqueError,
} from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const submitPaymentSchema = z.object({
  billingMonth: z
    .string()
    .refine(isValidBillingMonth, "Billing month must be YYYY-MM.")
    .optional(),
  amount: z.coerce.number().positive("Amount must be greater than KSh 0.").max(100_000_000),
  paymentMethod: z
    .enum(["M-Pesa", "Bank Transfer", "Cash", "Cheque", "Other"])
    .default("M-Pesa"),
  transactionCode: z
    .string()
    .trim()
    .min(4, "Please enter a valid M-Pesa or bank transaction code.")
    .max(64),
  senderName: z.string().trim().max(140).optional().default(""),
  paymentDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Payment date must be YYYY-MM-DD.")
    .optional(),
  rawSms: z.string().trim().max(2000).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
});

export async function POST(req: Request) {
  try {
    const tenantId = await getAuthenticatedTenantId();
    if (!tenantId) {
      return NextResponse.json({ error: "Please sign in to submit a payment." }, { status: 401 });
    }

    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (!tenant) {
      return NextResponse.json({ error: "Tenant record not found." }, { status: 401 });
    }

    const body = await req.json();
    const parsed = submitPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment confirmation." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const txnCode = d.transactionCode.trim().toUpperCase();

    // Check duplicate without leaking any other tenant's private details
    const [dup] = await db
      .select({ id: payments.id })
      .from(payments)
      .where(sql`upper(${payments.transactionCode}) = ${txnCode}`)
      .limit(1);

    if (dup) {
      return NextResponse.json(
        {
          error: `Transaction code "${txnCode}" has already been submitted or recorded. Please verify the code or contact management.`,
          code: "DUPLICATE_TRANSACTION_CODE",
        },
        { status: 409 }
      );
    }

    const billingMonth = d.billingMonth || getCurrentMonth();
    const paymentDate = d.paymentDate || getTodayDate();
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
        status: "pending",
        submittedBy: "tenant",
      })
      .returning({
        id: payments.id,
        receiptRef: payments.receiptRef,
        transactionCode: payments.transactionCode,
        status: payments.status,
      });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    if (isPgUniqueError(err)) {
      return NextResponse.json(
        { error: "This transaction code has already been submitted or recorded." },
        { status: 409 }
      );
    }
    console.error("POST /api/tenant-portal/payments error:", err);
    return NextResponse.json({ error: "Failed to submit payment confirmation." }, { status: 500 });
  }
}
