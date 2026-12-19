"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { IconImage, IconTrash } from "@/components/icons";
import { api, Avatar, uploadWithProgress, useAsync, useToast } from "@/components/ui";

type Account = {
  name: string; email: string; phone: string; emailVerified: boolean; avatarUrl: string | null; roles: string[]; hasPassword: boolean;
  producer: { displayName: string; slug: string; bio: string; city: string } | null;
};

export function AccountForm({ initial }: { initial: Account }) {
  const router = useRouter();
  const toast = useToast();
  const { busy, run } = useAsync();
  const [acc, setAcc] = useState(initial);
  const [details, setDetails] = useState({ name: initial.name, phone: initial.phone });
  const [prod, setProd] = useState(initial.producer ?? { displayName: "", slug: "", bio: "", city: "" });
  const [email, setEmail] = useState({ email: "", password: "" });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [uploading, setUploading] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => router.refresh();

  const uploadPhoto = async (f?: File) => {
    if (!f) return;
    const form = new FormData();
    form.set("file", f);
    try {
      const r = await uploadWithProgress("/api/v1/me/avatar", form, setUploading);
      setAcc({ ...acc, avatarUrl: r.avatarUrl });
      toast("Profile photo updated", "ok");
      refresh();
    } catch (e: any) { toast(e.message, "bad"); }
    setUploading(null);
  };

  const pwMismatch = pw.confirm.length > 0 && pw.next !== pw.confirm;
  return (
    <div className="stack lg" style={{ marginTop: 22 }}>
      <section className="card stack">
        <h3>Profile photo</h3>
        <div className="row wrap" style={{ gap: 18 }}>
          <Avatar name={details.name || acc.name} size={88} src={acc.avatarUrl} hue={((details.name || "A").charCodeAt(0) * 37) % 360} />
          <div className="stack" style={{ gap: 8 }}>
            <span className="muted small">Shown on your producer page and to studios you work with. Square photos work best.</span>
            <div className="row wrap">
              <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" onChange={(e) => { void uploadPhoto(e.target.files?.[0]); e.target.value = ""; }} />
              <button className="btn btn-sm btn-primary" disabled={uploading !== null} onClick={() => file.current?.click()}><IconImage width={15} />{uploading !== null ? `Uploading ${Math.round(uploading * 100)}%` : acc.avatarUrl ? "Change photo" : "Upload photo"}</button>
              {acc.avatarUrl && <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => run(async () => { await api("/api/v1/me/avatar", { method: "DELETE" }); setAcc({ ...acc, avatarUrl: null }); refresh(); }, "Photo removed")}><IconTrash width={15} />Remove</button>}
            </div>
          </div>
        </div>
      </section>

      <section className="card stack">
        <h3>Personal details</h3>
        <div className="field-row">
          <label className="label">Full name<input className="input" maxLength={60} autoComplete="name" value={details.name} onChange={(e) => setDetails({ ...details, name: e.target.value })} /></label>
          <label className="label">Phone (for MoMo & bookings)<input className="input" type="tel" maxLength={30} autoComplete="tel" placeholder="024 000 0000" value={details.phone} onChange={(e) => setDetails({ ...details, phone: e.target.value })} /></label>
        </div>
        <button className="btn btn-teal" style={{ justifySelf: "start" }} disabled={busy || details.name.trim().length < 2}
          onClick={() => run(async () => { await api("/api/v1/me/account", { method: "PATCH", json: details }); refresh(); }, "Details saved")}>Save details</button>
      </section>

      {acc.roles.includes("beatmaker") && (
        <section className="card stack">
          <div className="row between wrap">
            <h3>Producer profile</h3>
            {prod.slug && <Link href={`/producers/${prod.slug}`} className="small" style={{ color: "var(--gold)", fontWeight: 700 }}>View public page ↗</Link>}
          </div>
          <div className="field-row">
            <label className="label">Producer name<input className="input" maxLength={60} value={prod.displayName} onChange={(e) => setProd({ ...prod, displayName: e.target.value })} /></label>
            <label className="label">City<input className="input" maxLength={60} value={prod.city} onChange={(e) => setProd({ ...prod, city: e.target.value })} /></label>
          </div>
          <label className="label">Bio<textarea className="textarea" maxLength={500} value={prod.bio} onChange={(e) => setProd({ ...prod, bio: e.target.value })} placeholder="Your sound, credits, the artists you've worked with…" /></label>
          <span className="xs muted">{prod.bio.length}/500</span>
          <button className="btn btn-teal" style={{ justifySelf: "start" }} disabled={busy || prod.displayName.trim().length < 2}
            onClick={() => run(async () => { await api("/api/v1/producer", { method: "PATCH", json: { displayName: prod.displayName, bio: prod.bio, city: prod.city } }); refresh(); }, "Producer profile saved")}>Save producer profile</button>
        </section>
      )}

      <section className="card stack">
        <h3>Email address</h3>
        <div className="row wrap" style={{ gap: 10 }}>
          <b style={{ overflowWrap: "anywhere" }}>{acc.email}</b>
          {acc.emailVerified ? <span className="badge ok">Confirmed</span> : <span className="badge warn">Not confirmed</span>}
        </div>
        <div className="field-row">
          <label className="label">New email<input className="input" type="email" autoComplete="email" value={email.email} onChange={(e) => setEmail({ ...email, email: e.target.value })} /></label>
          <label className="label">Current password<input className="input" type="password" autoComplete="current-password" value={email.password} onChange={(e) => setEmail({ ...email, password: e.target.value })} /></label>
        </div>
        <span className="xs muted">{!acc.hasPassword && "Add a password below before you change your email. "}We'll send a confirmation link to the new address and a notice to your current one. Buying and payouts pause until the new address is confirmed.</span>
        <button className="btn" style={{ justifySelf: "start" }} disabled={busy || !acc.hasPassword || !email.email.includes("@") || !email.password}
          onClick={() => run(async () => { const r = await api<{ email: string }>("/api/v1/me/email", { method: "POST", json: email }); setAcc({ ...acc, email: r.email, emailVerified: false }); setEmail({ email: "", password: "" }); refresh(); }, "Email changed — check your inbox to confirm it")}>Change email</button>
      </section>

      <section className="card stack">
        <h3>Password</h3>
        <div className="field-row">
          {acc.hasPassword && <label className="label">Current password<input className="input" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></label>}
          <label className="label">New password<input className="input" type="password" autoComplete="new-password" minLength={10} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></label>
          <label className="label">Confirm new password<input className="input" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></label>
        </div>
        <span className={`xs ${pwMismatch ? "" : "muted"}`} style={pwMismatch ? { color: "var(--bad)" } : undefined}>{pwMismatch ? "The new passwords don't match." : acc.hasPassword ? "At least 10 characters. Changing it signs you out on your other devices." : "You sign in with email codes. Add a password of at least 10 characters if you'd like to use one too."}</span>
        <button className="btn" style={{ justifySelf: "start" }} disabled={busy || (acc.hasPassword && !pw.current) || pw.next.length < 10 || pw.next !== pw.confirm}
          onClick={() => run(async () => { await api("/api/v1/me/password", { method: "POST", json: { current: pw.current, next: pw.next } }); setPw({ current: "", next: "", confirm: "" }); setAcc({ ...acc, hasPassword: true }); }, acc.hasPassword ? "Password changed. Other devices were signed out" : "Password added")}>{acc.hasPassword ? "Change password" : "Add password"}</button>
      </section>
    </div>
  );
}
