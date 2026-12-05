import { NextResponse, type NextRequest } from "next/server";
import { readStudioPhoto } from "@/server/modules/studio-photos";

/** Public studio gallery images. Photo ids never change content, so they can be cached for a year. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bytes = readStudioPhoto(id, req.nextUrl.searchParams.get("size") === "thumb" ? "thumb" : "full");
  if (!bytes) return NextResponse.json({ error: { code: "not_found", message: "Photo not found" } }, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}
