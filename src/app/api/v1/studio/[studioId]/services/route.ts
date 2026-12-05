import { route } from "@/server/api";
import { upsertService } from "@/server/modules/studio";

/** Add a service (no id) or edit one (with id). */
export const POST = route<{ studioId: string }>(async ({ actor, params, json }) => upsertService(actor, params.studioId, await json()));
