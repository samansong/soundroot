import { route } from "@/server/api";
import { SESSION_COOKIE } from "@/server/auth";
import { changePassword } from "@/server/modules/account";

/** { current, next } — signs out every other device. */
export const POST = route(async ({ actor, json, req }) => changePassword(actor, await json(), req.cookies.get(SESSION_COOKIE)?.value), { limit: 10 });
