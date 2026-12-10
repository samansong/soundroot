import { notFound, redirect } from "next/navigation";
import { confirmPaystackPayment, getOrder } from "@/server/modules/billing";
import { getActor } from "@/server/session";
import { OrderView } from "./OrderView";

export const metadata = { title: "Order" };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ reference?: string; trxref?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const actor = await getActor();
  if (!actor) redirect(`/login?next=/orders/${id}`);
  let order;
  try { order = getOrder(actor, id); } catch { notFound(); }
  // Back from Paystack: ask Paystack for the outcome now rather than waiting for its webhook.
  const reference = sp.reference || sp.trxref;
  if (reference && /^szr-[0-9a-f]{24}$/.test(reference)) {
    try {
      await confirmPaystackPayment(reference);
      order = getOrder(actor, id);
    } catch (e) { console.error("[paystack] confirm on return", e); }
  }
  return <div className="page"><OrderView initial={order} /></div>;
}
