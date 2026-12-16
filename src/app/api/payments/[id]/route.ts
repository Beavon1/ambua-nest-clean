import { NextResponse } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { isValidBillingMonth } from "@/lib/format";
import { isPgUniqueError, isUuid } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const updatePaymentSchema = z.object({
  status: z.enum(["approved", "pending", "rejected"]).optional(),
  rejectionReason: z.string().trim().max(400).optional(),
  amount: z.coerce.number().positive().max(100_000_000).optional(),
  billingMonth: z.string().refine(isValidBillingMonth).optional(),
  paymentMethod: z.enum(["M-Pesa", "Bank Transfer", "Cash", "Cheque", "Other"]).optional(),
  transactionCode: z.string().trim().min(2).max(64).optional(),
  senderName: z.string().trim().max(140).optional(),
  paymentDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid payment ID." }, { status: 400 });

    const body = await req.json();
    const parsed = updatePaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment update." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const patch: Partial<typeof payments.$inferInsert> = {};

    if (d.transactionCode !== undefined) {
      const upper = d.transactionCode.toUpperCase();
      const [dup] = await db
        .select({ id: payments.id })
        .from(payments)
        .where(and(sql`upper(${payments.transactionCode}) = ${upper}`, ne(payments.id, id)))
        .limit(1);
      if (dup) {
        return NextResponse.json(
          { error: `Duplicate transaction code "${upper}".` },
          { status: 409 }
        );
      }
      patch.transactionCode = upper;
    }

    if (d.status !== undefined) {
      patch.status = d.status;
      patch.reviewedAt = d.status === "pending" ? null : new Date();
      if (d.status === "approved") patch.rejectionReason = "";
    }
    if (d.rejectionReason !== undefined) patch.rejectionReason = d.rejectionReason;
    if (d.amount !== undefined) patch.amount = d.amount.toFixed(2);
    if (d.billingMonth !== undefined) patch.billingMonth = d.billingMonth;
    if (d.paymentMethod !== undefined) patch.paymentMethod = d.paymentMethod;
    if (d.senderName !== undefined) patch.senderName = d.senderName;
    if (d.paymentDate !== undefined) patch.paymentDate = d.paymentDate;
    if (d.notes !== undefined) patch.notes = d.notes;

    const [updated] = await db.update(payments).set(patch).where(eq(payments.id, id)).returning();
    if (!updated) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
    return NextResponse.json(updated);
  } catch (err) {
    if (isPgUniqueError(err)) {
      return NextResponse.json({ error: "Duplicate transaction code." }, { status: 409 });
    }
    console.error("PATCH /api/payments/[id] error:", err);
    return NextResponse.json({ error: "Failed to update payment." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) return NextResponse.json({ error: "Invalid payment ID." }, { status: 400 });

    const [deleted] = await db
      .delete(payments)
      .where(eq(payments.id, id))
      .returning({ id: payments.id });
    if (!deleted) return NextResponse.json({ error: "Payment not found." }, { status: 404 });
    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/payments/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete payment." }, { status: 500 });
  }
}
