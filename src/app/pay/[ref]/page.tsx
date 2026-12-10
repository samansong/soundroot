import { notFound } from "next/navigation";
import { providerSession, sandboxAllowed } from "@/server/modules/billing";
import { SandboxPay } from "./SandboxPay";

export const metadata = { title: "SandboxPay checkout (test mode)" };

// Simulates the payment provider's hosted checkout (a different "website").
export default async function PayPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  if (!sandboxAllowed()) {
    return (
      <div className="page auth-wrap">
        <div className="card auth-card stack" style={{ padding: 30 }}>
          <div className="eyebrow">Checkout</div>
          <h2>Online payments are coming soon</h2>
          <p className="text-2">Nothing has been charged. We&apos;ll switch payments on shortly.</p>
          <a className="btn btn-ghost" href="/">Back to SoundzRoot</a>
        </div>
      </div>
    );
  }
  let s;
  try { s = providerSession(ref); } catch { notFound(); }
  return <SandboxPay session={s} />;
}
