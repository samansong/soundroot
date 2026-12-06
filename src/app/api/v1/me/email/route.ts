import { route } from "@/server/api";
import { changeEmail } from "@/server/modules/account";

/** { email, password } — the new address must be confirmed again. */
export const POST = route(async ({ actor, json }) => changeEmail(actor, await json()), { limit: 10 });
