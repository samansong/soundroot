import { route } from "@/server/api";
import { createShare, listShares } from "@/server/modules/project-sharing";

type P = { id: string };
export const GET = route<P>(({ actor, params }) => listShares(actor, params.id));
/** { label?, allowFeedback? } → a listen-only link to this version. */
export const POST = route<P>(async ({ actor, params, json }) => createShare(actor, params.id, await json()), { limit: 30 });
