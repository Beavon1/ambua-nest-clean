import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agencySettings, uploadedAssets } from "@/db/schema";
import { getAgencySettings, isUuid, serializeSettings } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const settingsSchema = z.object({
  agencyName: z.string().trim().min(1, "Agency name is required").max(160).optional(),
  tradingName: z.string().trim().max(160).optional(),
  managerName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(60).optional(),
  email: z.string().trim().max(160).optional(),
  address: z.string().trim().max(300).optional(),
  paymentChannelLabel: z.string().trim().max(80).optional(),
  paymentAccountNumber: z.string().trim().max(120).optional(),
  paymentAccountName: z.string().trim().max(160).optional(),
  defaultDueDay: z.coerce.number().int().min(1).max(31).optional(),
  latePenaltyAmount: z.coerce.number().min(0).max(100_000_000).optional(),
  bannerUrl: z.string().trim().max(500).nullable().optional(),
  logoUrl: z.string().trim().max(500).nullable().optional(),
  stampUrl: z.string().trim().max(500).nullable().optional(),
  stampSizePx: z.coerce.number().int().min(60).max(240).optional(),
  stampOpacity: z.coerce.number().int().min(20).max(100).optional(),
  showStampOnReceipts: z.boolean().optional(),
  showStampOnStatements: z.boolean().optional(),
  showStampOnAgreements: z.boolean().optional(),
  receiptFooterNote: z.string().trim().max(400).optional(),
  customUnitTypes: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
});

function isSafeImageUrl(url: string | null | undefined): boolean {
  if (url === null || url === undefined || url === "") return true;
  return url.startsWith("/api/uploads/") || url.startsWith("/images/") || url.startsWith("/icons/");
}

function extractUploadId(url: string | null | undefined): string | null {
  if (!url || !url.startsWith("/api/uploads/")) return null;
  const id = url.slice("/api/uploads/".length).split("?")[0];
  return isUuid(id) ? id : null;
}

export async function GET() {
  try {
    const settings = await getAgencySettings();
    return NextResponse.json(settings);
  } catch (err) {
    console.error("GET /api/settings error:", err);
    return NextResponse.json({ error: "Failed to load agency settings." }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings payload." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (
      !isSafeImageUrl(data.bannerUrl) ||
      !isSafeImageUrl(data.logoUrl) ||
      !isSafeImageUrl(data.stampUrl)
    ) {
      return NextResponse.json({ error: "Invalid image URL provided." }, { status: 400 });
    }

    const current = await getAgencySettings();

    const updateValues: Partial<typeof agencySettings.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (data.agencyName !== undefined) updateValues.agencyName = data.agencyName;
    if (data.tradingName !== undefined) updateValues.tradingName = data.tradingName;
    if (data.managerName !== undefined) updateValues.managerName = data.managerName;
    if (data.phone !== undefined) updateValues.phone = data.phone;
    if (data.email !== undefined) updateValues.email = data.email;
    if (data.address !== undefined) updateValues.address = data.address;
    if (data.paymentChannelLabel !== undefined) {
      updateValues.paymentChannelLabel = data.paymentChannelLabel || "Paybill / Till / Bank";
    }
    if (data.paymentAccountNumber !== undefined) {
      updateValues.paymentAccountNumber = data.paymentAccountNumber;
    }
    if (data.paymentAccountName !== undefined) {
      updateValues.paymentAccountName = data.paymentAccountName;
    }
    if (data.defaultDueDay !== undefined) updateValues.defaultDueDay = data.defaultDueDay;
    if (data.latePenaltyAmount !== undefined) {
      updateValues.latePenaltyAmount = data.latePenaltyAmount.toFixed(2);
    }
    if (data.bannerUrl !== undefined) updateValues.bannerUrl = data.bannerUrl || null;
    if (data.logoUrl !== undefined) updateValues.logoUrl = data.logoUrl || null;
    if (data.stampUrl !== undefined) updateValues.stampUrl = data.stampUrl || null;
    if (data.stampSizePx !== undefined) updateValues.stampSizePx = data.stampSizePx;
    if (data.stampOpacity !== undefined) updateValues.stampOpacity = data.stampOpacity;
    if (data.showStampOnReceipts !== undefined) {
      updateValues.showStampOnReceipts = data.showStampOnReceipts;
    }
    if (data.showStampOnStatements !== undefined) {
      updateValues.showStampOnStatements = data.showStampOnStatements;
    }
    if (data.showStampOnAgreements !== undefined) {
      updateValues.showStampOnAgreements = data.showStampOnAgreements;
    }
    if (data.receiptFooterNote !== undefined) {
      updateValues.receiptFooterNote = data.receiptFooterNote;
    }
    if (data.customUnitTypes !== undefined) {
      updateValues.customUnitTypes = Array.from(new Set(data.customUnitTypes));
    }

    const [updated] = await db
      .update(agencySettings)
      .set(updateValues)
      .where(eq(agencySettings.id, 1))
      .returning();

    // Clean up replaced/deleted uploaded assets
    const oldIdsToDelete: string[] = [];
    if (data.bannerUrl !== undefined && current.bannerUrl !== (data.bannerUrl || null)) {
      const id = extractUploadId(current.bannerUrl);
      if (id) oldIdsToDelete.push(id);
    }
    if (data.logoUrl !== undefined && current.logoUrl !== (data.logoUrl || null)) {
      const id = extractUploadId(current.logoUrl);
      if (id) oldIdsToDelete.push(id);
    }
    if (data.stampUrl !== undefined && current.stampUrl !== (data.stampUrl || null)) {
      const id = extractUploadId(current.stampUrl);
      if (id) oldIdsToDelete.push(id);
    }
    for (const id of oldIdsToDelete) {
      await db.delete(uploadedAssets).where(eq(uploadedAssets.id, id)).catch(() => undefined);
    }

    return NextResponse.json(serializeSettings(updated));
  } catch (err) {
    console.error("PUT /api/settings error:", err);
    return NextResponse.json({ error: "Failed to update agency settings." }, { status: 500 });
  }
}
