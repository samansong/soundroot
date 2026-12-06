import { NextResponse, type NextRequest } from "next/server";
import { readAvatar } from "@/server/modules/account";

/** Public profile photo. URLs carry ?v=<asset> so they can be cached long-term. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const bytes = readAvatar((await params).id);
  if (!bytes) return NextResponse.json({ error: { code: "not_found", message: "No photo" } }, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), { headers: { "content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
