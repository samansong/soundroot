import { NextResponse } from "next/server";
import { readUpload, route } from "@/server/api";
import { readEntryCover, setEntryCover } from "@/server/modules/challenges";

type P = { id: string };
/** Cover image (WebP). ?size=thumb for 400px. */
export const GET = route<P>(({ params, req }) => {
  const bytes = readEntryCover(params.id, req.nextUrl.searchParams.get("size") === "thumb" ? "thumb" : "full");
  if (!bytes) return NextResponse.json({ error: { code: "not_found", message: "No cover" } }, { status: 404 });
  // Cached for an hour only, so a removed entry's picture doesn't linger.
  return new NextResponse(new Uint8Array(bytes), { headers: { "content-type": "image/webp", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
});
export const POST = route<P>(async ({ actor, params, req }) => setEntryCover(actor, params.id, (await readUpload(req)).file), { limit: 20 });
