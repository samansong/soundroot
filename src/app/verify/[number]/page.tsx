import Link from "next/link";
import { headers } from "next/headers";
import { rateLimit } from "@/server/api";
import { verifyCertificate } from "@/server/modules/certificates";
import { VerifyForm } from "@/components/VerifyForm";

export const metadata = { title: "Licence certificate", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" }) : "—");
const lim = (n: number | null | undefined) => (n === null || n === undefined ? "Unlimited" : n.toLocaleString("en-US"));

const STATUS = {
  valid: { icon: "✓", cls: "ok", title: "Valid licence", text: "This licence was issued by SoundzRoot and is in force." },
  under_review: { icon: "!", cls: "warn", title: "Under review", text: "A payment dispute is open on this licence. Its status will update once it's resolved." },
  revoked: { icon: "✕", cls: "bad", title: "Revoked", text: "This licence was refunded and no longer grants any rights." },
  tampered: { icon: "!", cls: "bad", title: "Can't be verified", text: "This record failed its signature check. Contact SoundzRoot support before relying on it." },
} as const;

export default async function VerifyPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const h = await headers();
  try { rateLimit(`${h.get("x-forwarded-for")?.split(",")[0].trim() || "local"}:verify-page`, 30); } catch {
    return <Shell><h2>Slow down a little</h2><p className="text-2">Too many lookups from your network. Try again in a minute.</p></Shell>;
  }
  const r = verifyCertificate(decodeURIComponent(number));
  if (!r.found) {
    return (
      <Shell>
        <div className="verify-badge bad" aria-hidden>?</div>
        <div className="eyebrow">Licence check</div>
        <h2>No licence with this number</h2>
        <p className="text-2">{r.reason === "format" ? "That isn't a SoundzRoot certificate number. They look like SRL-7KQ4-M9XD-2PHT." : `We have no licence ${r.number}. Check the number on the PDF. A licence we can't find here wasn't issued by SoundzRoot.`}</p>
        <VerifyForm />
      </Shell>
    );
  }
  const s = STATUS[r.status];
  const t = r.terms;
  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="card stack lg verify-card">
        <div className="row" style={{ gap: 16, alignItems: "center" }}>
          <div className={`verify-badge ${s.cls}`} aria-hidden>{s.icon}</div>
          <div className="stack" style={{ gap: 2 }}>
            <div className="eyebrow">Licence certificate</div>
            <code className="cert-number">{r.number}</code>
          </div>
        </div>
        <div>
          <h1 className="verify-title">{s.title}</h1>
          <p className="text-2">{s.text}{r.status === "revoked" && r.changedAt ? ` Revoked on ${day(r.changedAt)}.` : ""}</p>
        </div>
        <dl className="cert-grid">
          <dt>Beat</dt><dd><b>{r.beat.title}</b></dd>
          <dt>Producer (licensor)</dt><dd>{r.beat.producer}</dd>
          <dt>Licence holder</dt><dd>{r.licensee.name}</dd>
          <dt>Licence</dt><dd>{r.license.name} · version {r.license.version} {r.license.exclusive ? <span className="badge plum">Exclusive</span> : <span className="badge neutral">Non-exclusive</span>}</dd>
          <dt>Issued</dt><dd>{day(r.issuedAt)}</dd>
        </dl>
        {r.license.exclusive && r.status === "valid" && <p className="small text-2">Exclusive: the holder has sole rights to this beat. No new licences can be sold for it.</p>}
        {r.exclusiveSoldAt && <p className="small text-2">Issued before this beat was sold exclusively on {day(r.exclusiveSoldAt)}. Licences sold before then stay valid on their own terms.</p>}
        <div>
          <h3 style={{ marginBottom: 8 }}>What it allows</h3>
          <p className="small text-2" style={{ margin: "0 0 14px" }}>{t.summary}</p>
          <dl className="cert-grid">
            <dt>Permitted uses</dt><dd>{t.permittedUses.join(", ")}</dd>
            <dt>Files</dt><dd>{t.includedFiles.map((f) => f.toUpperCase()).join(", ")}</dd>
            <dt>Streams</dt><dd>{lim(t.streamLimit)}</dd>
            <dt>Copies / downloads</dt><dd>{lim(t.distributionLimit)}</dd>
            <dt>Music videos</dt><dd>{lim(t.musicVideos)}</dd>
            <dt>Commercial use</dt><dd>{t.commercial ? "Yes" : "No"}</dd>
            <dt>Term · territory</dt><dd>{t.term} · {t.territory}</dd>
            <dt>Credit</dt><dd>{t.creditRequired}</dd>
          </dl>
        </div>
        <div className="cert-sig small">
          <b>{r.signature.valid ? "✓ Signature checks out" : "✕ Signature does not match"}</b>
          <span className="muted"> · signed by SoundzRoot ({r.signature.algorithm}, key {r.signature.keyId}) · fingerprint {r.signature.contentHash.slice(0, 16)}</span>
          <div className="xs muted" style={{ marginTop: 6 }}>
            Developers: <a href={`/api/v1/verify/${r.number}`}>signed record (JSON)</a> · <a href="/api/v1/licenses/keys">public keys</a>
          </div>
        </div>
      </div>
      <div className="stack" style={{ marginTop: 22 }}>
        <span className="small text-2">Check another licence</span>
        <VerifyForm />
        <span className="xs muted">SoundzRoot shows the licence holder&apos;s name only, never their contact details. <Link href="/beats">Browse beats</Link></span>
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="page auth-wrap"><div className="card auth-card stack lg" style={{ padding: 34 }}>{children}</div></div>;
}
