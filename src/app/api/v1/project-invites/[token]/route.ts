import { route } from "@/server/api";
import { acceptProjectInvite, projectInviteInfo } from "@/server/modules/project-sharing";

type P = { token: string };
export const GET = route<P>(({ params }) => projectInviteInfo(params.token));
/** Accept the invite as the signed-in user. */
export const POST = route<P>(({ actor, params }) => acceptProjectInvite(actor, params.token), { limit: 20 });
