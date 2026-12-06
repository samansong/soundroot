import { route } from "@/server/api";
import { myOffers } from "@/server/modules/offers";

/** Offers the signed-in buyer has made. */
export const GET = route(({ actor }) => myOffers(actor));
