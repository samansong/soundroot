import { route } from "@/server/api";
import { makeOffer } from "@/server/modules/offers";

/** Make an offer on an exclusive that's open to offers: { amount?: GHS, message?: string } */
export const POST = route<{ id: string }>(async ({ actor, params, json }) => makeOffer(actor, params.id, await json()), { limit: 20 });
