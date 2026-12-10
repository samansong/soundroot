import { redirect } from "next/navigation";
import { normaliseCertificateNumber } from "@/server/modules/certificates";
import { VerifyForm } from "@/components/VerifyForm";

export const metadata = { title: "Verify a licence", description: "Check that a SoundzRoot beat licence is genuine and still valid." };
export const dynamic = "force-dynamic";

export default async function VerifyLookup({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { n } = await searchParams;
  const number = n ? normaliseCertificateNumber(n) : null;
  if (number) redirect(`/verify/${number}`);
  return (
    <div className="page auth-wrap">
      <div className="card auth-card stack lg" style={{ padding: 34 }}>
        <div className="eyebrow">Licence check</div>
        <h2>Verify a SoundzRoot licence</h2>
        <p className="text-2">Enter the certificate number from the licence PDF, or scan its QR code. You&apos;ll see who holds the licence, what it allows, and whether it&apos;s still valid.</p>
        {n && <p className="small" style={{ color: "var(--bad)" }}>“{n}” isn&apos;t a valid certificate number. They look like SRL-7KQ4-M9XD-2PHT.</p>}
        <VerifyForm defaultValue={n ?? ""} />
      </div>
    </div>
  );
}
