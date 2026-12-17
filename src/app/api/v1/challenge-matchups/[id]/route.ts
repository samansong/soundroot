import { route } from "@/server/api";
import { voteOnPair } from "@/server/modules/challenges";

export const POST = route<{ id: string }>(async ({ actor, params, json }) => voteOnPair(actor, params.id, await json()), { limit: 30 });
