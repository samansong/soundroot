import { route } from "@/server/api";
import { createChallenge, listChallenges } from "@/server/modules/challenges";

export const GET = route(() => listChallenges());
export const POST = route(async ({ actor, json }) => createChallenge(actor, await json()), { limit: 20 });
