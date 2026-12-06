import { route } from "@/server/api";
import { getAccount, updateAccount } from "@/server/modules/account";

export const GET = route(({ actor }) => getAccount(actor));
/** { name, phone } */
export const PATCH = route(async ({ actor, json }) => updateAccount(actor, await json()));
