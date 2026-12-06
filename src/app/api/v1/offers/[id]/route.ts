import { z } from "zod";
import { route } from "@/server/api";
import { respondOffer, withdrawOffer } from "@/server/modules/offers";

/** Producer: { action: "accept", amount?, note? } | { action: "decline", note? }. Buyer: { action: "withdraw" }. */
export const PATCH = route<{ id: string }>(async ({ actor, params, json }) => {
  const body = await json();
  const { action } = z.object({ action: z.enum(["accept", "decline", "withdraw"]) }).passthrough().parse(body);
  if (action === "withdraw") { withdrawOffer(actor, params.id); return { ok: true }; }
  return respondOffer(actor, params.id, body);
});
