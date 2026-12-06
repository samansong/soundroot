import { route } from "@/server/api";
import { addGuestFeedback } from "@/server/modules/project-sharing";

/** Public: { name, body, timestampMs? } from someone listening through a share link. */
export const POST = route<{ token: string }>(async ({ params, json }) => addGuestFeedback(params.token, await json()), { limit: 10 });
