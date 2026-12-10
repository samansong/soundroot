import { route } from "@/server/api";
import { paystackCheckoutUrl, startCheckout } from "@/server/modules/billing";

// Returns where to send the buyer: Paystack's hosted checkout, or the sandbox page in development.
export const POST = route(async ({ actor, json }) => {
  const r = startCheckout(actor, await json());
  return { providerRef: r.providerRef, checkoutUrl: r.checkoutUrl ?? (await paystackCheckoutUrl(r.providerRef)) };
}, { limit: 30 });
