import { route } from "@/server/api";
import { previewUrl, recordPlay } from "@/server/modules/catalog";

// Public visitors may preview; redirects to a short-lived signed URL for the tagged preview.
// The Location is relative on purpose: behind the reverse proxy the app sees its own internal address
// (localhost:3000), so an absolute URL built from the request would send browsers to localhost.
export const GET = route<{ id: string }>(({ params, req }) => {
  const url = previewUrl(params.id);
  if (req.nextUrl.searchParams.get("play") === "1") recordPlay(params.id);
  return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
});
