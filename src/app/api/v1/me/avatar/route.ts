import { readUpload, route } from "@/server/api";
import { removeAvatar, setAvatar } from "@/server/modules/account";

export const POST = route(async ({ actor, req }) => setAvatar(actor, (await readUpload(req)).file), { limit: 20 });
export const DELETE = route(({ actor }) => removeAvatar(actor));
