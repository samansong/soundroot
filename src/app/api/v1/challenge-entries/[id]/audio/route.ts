import { route } from "@/server/api";
import { entryAudioUrl } from "@/server/modules/challenges";

// Relative Location on purpose: behind the reverse proxy the app only knows its internal address.
export const GET = route<{ id: string }>(({ params }) => new Response(null, { status: 302, headers: { Location: entryAudioUrl(params.id), "Cache-Control": "no-store" } }));
