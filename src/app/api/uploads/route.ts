import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { agencySettings, uploadedAssets } from "@/db/schema";
import { getAgencySettings, isUuid, serializeSettings } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_KINDS = new Set(["banner", "logo", "stamp"]);

function detectImageMime(buf: Buffer): "image/png" | "image/jpeg" | "image/webp" | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const kind = String(formData.get("kind") || "").trim();
    const apply = String(formData.get("apply") || "true") !== "false";

    if (!ALLOWED_KINDS.has(kind)) {
      return NextResponse.json(
        { error: "Invalid asset kind. Expected banner, logo, or stamp." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please select an image file to upload." }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Image must be between 1 byte and 5 MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const detectedMime = detectImageMime(buffer);
    if (!detectedMime) {
      return NextResponse.json(
        { error: "Unsupported image format. Please upload a valid PNG, JPG, or WebP file." },
        { status: 400 }
      );
    }

    const safeName = (file.name || `${kind}.png`)
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 100);

    const [created] = await db
      .insert(uploadedAssets)
      .values({
        kind,
        fileName: safeName,
        mimeType: detectedMime,
        sizeBytes: buffer.length,
        dataBase64: buffer.toString("base64"),
      })
      .returning({ id: uploadedAssets.id });

    const url = `/api/uploads/${created.id}`;
    let settings = await getAgencySettings();

    if (apply) {
      const prevUrl =
        kind === "banner"
          ? settings.bannerUrl
          : kind === "logo"
            ? settings.logoUrl
            : settings.stampUrl;

      const patch =
        kind === "banner"
          ? { bannerUrl: url, updatedAt: new Date() }
          : kind === "logo"
            ? { logoUrl: url, updatedAt: new Date() }
            : { stampUrl: url, updatedAt: new Date() };

      const [updated] = await db
        .update(agencySettings)
        .set(patch)
        .where(eq(agencySettings.id, 1))
        .returning();
      settings = serializeSettings(updated);

      if (prevUrl && prevUrl.startsWith("/api/uploads/")) {
        const oldId = prevUrl.slice("/api/uploads/".length).split("?")[0];
        if (isUuid(oldId) && oldId !== created.id) {
          await db.delete(uploadedAssets).where(eq(uploadedAssets.id, oldId)).catch(() => undefined);
        }
      }
    }

    return NextResponse.json({ id: created.id, url, mimeType: detectedMime, settings }, { status: 201 });
  } catch (err) {
    console.error("POST /api/uploads error:", err);
    return NextResponse.json({ error: "Failed to upload image." }, { status: 500 });
  }
}
