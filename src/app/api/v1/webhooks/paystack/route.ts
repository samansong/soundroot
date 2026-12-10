import { route } from "@/server/api";
import { handlePaystackWebhook } from "@/server/modules/billing";

// Set this as the webhook URL in the Paystack dashboard: https://soundzroot.com/api/v1/webhooks/paystack
// Server-to-server: no cookies/CSRF; authenticity comes from the x-paystack-signature HMAC.
export const POST = route(async ({ req }) => handlePaystackWebhook(await req.text(), req.headers.get("x-paystack-signature")), { csrf: false, limit: 600 });
