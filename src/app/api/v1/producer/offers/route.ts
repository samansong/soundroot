import { route } from "@/server/api";
import { sellerOffers } from "@/server/modules/offers";

/** Offers received on the producer's exclusives. */
export const GET = route(({ actor }) => sellerOffers(actor));
