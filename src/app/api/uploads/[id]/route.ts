import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { uploadedAssets } from "@/db/schema";
import { isUuid } from "@/lib/server/helpers";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) {
      return NextResponse.json({ error: "Invalid asset ID." }, { status: 400 });
    }

    const [asset] = await db
      .select()
      .from(uploadedAssets)
      .where(eq(uploadedAssets.id, id))
      .limit(1);

    if (!asset) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }

    const bytes = Buffer.from(asset.dataBase64, "base64");
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(bytes.length),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("GET /api/uploads/[id] error:", err);
    return NextResponse.json({ error: "Failed to serve image." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) {
      return NextResponse.json({ error: "Invalid asset ID." }, { status: 400 });
    }
    await db.delete(uploadedAssets).where(eq(uploadedAssets.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/uploads/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete image." }, { status: 500 });
  }
}
