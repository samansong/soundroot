import { route } from "@/server/api";
import { getPayoutSetup, savePayoutAccount, type PayoutOwner } from "@/server/modules/payouts";

// ?studioId=… for a studio's account (owner only); otherwise the signed-in producer's own.
const ownerFrom = (q: Record<string, string>, actorId: string | undefined): PayoutOwner =>
  q.studioId ? { kind: "studio", id: q.studioId } : { kind: "user", id: actorId ?? "" };

export const GET = route(({ actor, query }) => getPayoutSetup(actor, ownerFrom(query, actor?.id)));
export const POST = route(async ({ actor, query, json }) => savePayoutAccount(actor, ownerFrom(query, actor?.id), await json()), { limit: 10 });
