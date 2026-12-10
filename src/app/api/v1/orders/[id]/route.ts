import { route } from "@/server/api";
import { confirmPendingPaystack, getOrder } from "@/server/modules/billing";

export const GET = route<{ id: string }>(async ({ actor, params }) => {
  const order = getOrder(actor, params.id); // checks access first
  // While the buyer waits (e.g. approving MoMo on their phone), ask Paystack directly; webhooks can lag.
  if (["pending", "processing"].includes(order.status) && (await confirmPendingPaystack(order.id))) return getOrder(actor, params.id);
  return order;
});
