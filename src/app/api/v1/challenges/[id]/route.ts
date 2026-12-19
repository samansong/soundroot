import { z } from "zod";
import { route } from "@/server/api";
import { cancelChallenge, challengeGuide, downloadChallengeBeat, getChallenge, joinChallenge, nextPair, pickWinner, taggedGuide } from "@/server/modules/challenges";

const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("join"), acceptTerms: z.boolean() }),
  z.object({ action: z.literal("download") }),
  z.object({ action: z.literal("guide") }),
  z.object({ action: z.literal("tagged") }),
  z.object({ action: z.literal("pair") }),
  z.object({ action: z.literal("pick_winner"), entryId: z.string() }),
  z.object({ action: z.literal("cancel"), reason: z.string() }),
]);

export const GET = route<{ id: string }>(({ actor, params }) => getChallenge(actor, params.id));
export const POST = route<{ id: string }>(async ({ actor, params, json }) => {
  const d = action.parse(await json());
  switch (d.action) {
    case "join": return joinChallenge(actor, params.id, d.acceptTerms);
    case "download": return downloadChallengeBeat(actor, params.id);
    case "guide": return challengeGuide(actor, params.id);
    case "tagged": return taggedGuide(params.id);
    case "pair": return nextPair(actor, params.id);
    case "pick_winner": return pickWinner(actor, params.id, d.entryId);
    case "cancel": return cancelChallenge(actor, params.id, d.reason);
  }
}, { limit: 60 });
