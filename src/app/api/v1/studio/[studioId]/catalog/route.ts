import { route } from "@/server/api";
import { studioCatalog } from "@/server/modules/studio";

export const GET = route<{ studioId: string }>(({ actor, params }) => studioCatalog(actor, params.studioId));
