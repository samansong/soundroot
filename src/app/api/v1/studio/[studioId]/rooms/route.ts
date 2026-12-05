import { route } from "@/server/api";
import { upsertRoom } from "@/server/modules/studio";

/** Add a room (no id) or edit one (with id). */
export const POST = route<{ studioId: string }>(async ({ actor, params, json }) => upsertRoom(actor, params.studioId, await json()));
