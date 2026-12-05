import { NextResponse } from "next/server";
import { readUpload, route } from "@/server/api";
import { readBeatCover, removeBeatCover, setBeatCover } from "@/server/modules/beat-covers";

type P = { id: string };
/** Cover image (WebP). ?size=thumb for 400px. URLs carry ?v=<asset> so they can be cached long-term. */
export const GET = route<P>(({ actor, params, req }) => {
  const c = readBeatCover(params.id, req.nextUrl.searchParams.get("size") === "thumb" ? "thumb" : "full", actor?.id ?? null);
  if (!c) return NextResponse.json({ error: { code: "not_found", message: "No cover" } }, { status: 404 });
  return new NextResponse(new Uint8Array(c.bytes), {
    headers: { "content-type": "image/webp", "cache-control": c.isPublic ? "public, max-age=31536000, immutable" : "private, no-store", "x-content-type-options": "nosniff" },
  });
});
/** Multipart upload, field "file". Replaces any existing cover. */
export const POST = route<P>(async ({ actor, params, req }) => setBeatCover(actor, params.id, (await readUpload(req)).file), { limit: 30 });
export const DELETE = route<P>(({ actor, params }) => removeBeatCover(actor, params.id));
