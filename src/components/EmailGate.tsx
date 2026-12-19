"use client";
// Confirms an email with a 6-digit code, right where the visitor is. New addresses get an account; no password needed.
import { useEffect, useRef, useState } from "react";
import { api, useToast } from "./ui";

export type GateViewer = { signedIn: boolean; verified: boolean; email: string };

export function EmailGate({ viewer, name, askName, terms, cta, onDone }: {
  viewer: GateViewer;
  /** Used for a new account. With `askName` it is the starting value of the field. */
  name?: string;
  askName?: boolean;
  /** Points to accept before carrying on. */
  terms?: string[];
  cta: string;
  onDone: (userId: string | null) => Promise<unknown> | unknown;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: name ?? "", email: viewer.email });
  const [accept, setAccept] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const who = useRef<string | null>(null); // confirmed already: if the next step fails, only that is tried again
  const box = useRef<HTMLInputElement>(null);
  const known = viewer.verified || !!who.current;

  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  useEffect(() => { if (sent) box.current?.focus(); }, [sent]);

  const go = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e: any) { setError(e.message ?? "Something went wrong"); }
    setBusy(false);
  };
  const send = () => go(async () => {
    const r = await api<{ email: string }>("/api/v1/auth/code", { method: "POST", json: { email: f.email } });
    setSent(r.email); setCode(""); setWait(30);
    toast("Code sent. Check your inbox", "ok");
  });
  const check = (c: string) => go(async () => {
    const r = await api<{ userId: string }>("/api/v1/auth/code", { method: "POST", json: { email: sent, code: c, name: askName ? f.name : name } });
    who.current = r.userId;
    setSent(null);
    await onDone(r.userId);
  }).then(() => { if (!who.current) setCode(""); });

  if (sent) {
    return (
      <form className="stack gate" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) void check(code); }}>
        <p className="text-2 small">We sent a 6-digit code to <b style={{ overflowWrap: "anywhere" }}>{sent}</b>. It can take a minute, and sometimes lands in spam.</p>
        <label className="label">Code
          <input ref={box} className="input gate-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} disabled={busy} placeholder="000000"
            onChange={(e) => { const c = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(c); if (c.length === 6) void check(c); }} />
        </label>
        {error && <div className="notice bad small" role="alert">{error}</div>}
        <button className="btn btn-primary" disabled={busy || code.length !== 6}>{busy ? "One moment…" : cta}</button>
        <div className="row wrap between" style={{ gap: 8 }}>
          <button type="button" className="btn btn-sm btn-ghost" disabled={busy || wait > 0} onClick={send}>{wait > 0 ? `New code in ${wait}s` : "Send a new code"}</button>
          {!viewer.signedIn && <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => { setSent(null); setError(null); }}>Change email</button>}
        </div>
      </form>
    );
  }
  return (
    <form className="stack gate" onSubmit={(e) => { e.preventDefault(); if (known) void go(async () => { await onDone(who.current); }); else void send(); }}>
      {!known && askName && <label className="label">Your name or artist name<input className="input" required minLength={2} maxLength={60} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>}
      {!known && (viewer.signedIn
        ? <p className="text-2 small">Confirm your email first. We'll send a 6-digit code to <b style={{ overflowWrap: "anywhere" }}>{viewer.email}</b>.</p>
        : <label className="label">Email<input className="input" type="email" required maxLength={120} autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>)}
      {terms && (
        <>
          <ul className="ch-terms">{terms.map((p) => <li key={p}>{p}</li>)}</ul>
          <label className="check"><input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />I accept this challenge licence.</label>
        </>
      )}
      {error && <div className="notice bad small" role="alert">{error}</div>}
      <button className="btn btn-primary" disabled={busy || (!!terms && !accept)}>{busy ? "One moment…" : known ? cta : "Email me a code"}</button>
      {!known && !viewer.signedIn && <span className="muted xs">No password needed. If you're new, this also makes your free account.</span>}
    </form>
  );
}
