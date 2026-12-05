import { route } from "@/server/api";
import { applyTemplatesToCatalog } from "@/server/modules/catalog";

/** Re-apply the default licenses to every editable beat (each change is a new license version). */
export const POST = route(({ actor }) => applyTemplatesToCatalog(actor), { limit: 10 });
