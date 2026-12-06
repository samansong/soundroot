import { route } from "@/server/api";
import { resendProjectInvite } from "@/server/modules/project-sharing";

/** Studio managers: (re)send the project invite to the client's email. */
export const POST = route<{ id: string }>(({ actor, params }) => resendProjectInvite(actor, params.id), { limit: 10 });
