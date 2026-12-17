// Small on purpose: billing, offers and catalog need to know whether a beat is in a live challenge, and the
// challenges module imports all three. Keeping the check here avoids a circular import.
import { one } from "../db.ts";

/** The running challenge on this beat, or null. While there is one, the beat stays listed and its exclusive isn't sold. */
export function liveChallenge(beatId: string) {
  return (one("SELECT id, title FROM challenges WHERE beat_id=? AND status IN ('open','voting','judging')", beatId) ?? null) as { id: string; title: string } | null;
}
