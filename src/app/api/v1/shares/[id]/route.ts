import { route } from "@/server/api";
import { revokeShare } from "@/server/modules/project-sharing";

/** Switch a share link off. */
export const DELETE = route<{ id: string }>(({ actor, params }) => { revokeShare(actor, params.id); return { ok: true }; });
