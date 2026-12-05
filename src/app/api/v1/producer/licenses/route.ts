import { route } from "@/server/api";
import { getLicenseTemplates, setLicenseTemplates } from "@/server/modules/catalog";

/** The producer's default license offer (price + terms) for each tier. */
export const GET = route(({ actor }) => getLicenseTemplates(actor));
export const PUT = route(async ({ actor, json }) => setLicenseTemplates(actor, await json()));
