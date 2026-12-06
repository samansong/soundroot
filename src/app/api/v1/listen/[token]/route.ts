import { route } from "@/server/api";
import { openShare } from "@/server/modules/project-sharing";

/** Public: data for a share link (fresh short-lived stream URL each call). */
export const GET = route<{ token: string }>(({ params }) => openShare(params.token), { limit: 120 });
