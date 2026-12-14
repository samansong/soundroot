"use client";
// Where a producer's or studio's share of each sale is paid (Paystack split payments).
import { useCallback, useEffect, useState } from "react";
import { api, useAsync } from "@/components/ui";

type Bank = { code: string; name: string; type: "mobile_money" | "bank" };
type Account = { bankName: string; accountType: string; last4: string; accountName: string; updatedAt: string };
type StudioAccount = { studioId: string; studioName: string; bankName: string; last4: string; accountName: string };
type Setup = { enabled: boolean; account: Account | null; banks: Bank[]; studioAccounts?: StudioAccount[] };

export function PayoutAccountForm({ studioId, who = "you" }: { studioId?: string; who?: string }) {
  const url = `/api/v1/payouts/account${studioId ? `?studioId=${encodeURIComponent(studioId)}` : ""}`;
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [bankCode, setBankCode] = useState("MTN");
  const [number, setNumber] = useState("");
  const { busy, run } = useAsync();
  const load = useCallback(() => api<Setup>(url).then((s) => { setSetup(s); setEditing(!s.account); }).catch((e) => setError(e.message)), [url]);
  useEffect(() => { load(); }, [load]);

  if (error) return <div className="notice warn">{error}</div>;
  if (!setup) return <div className="muted small">Loading payout details…</div>;
  if (!setup.enabled) return <div className="notice info">Payouts open together with online payments, coming soon.</div>;

  const bank = setup.banks.find((b) => b.code === bankCode);
  const momo = bank?.type === "mobile_money";
  const save = () => run(async () => {
    await api(url, { method: "POST", json: { bankCode, accountNumber: number } });
    setNumber("");
    await load();
  }, "Payout account saved");

  const useStudio = (s: StudioAccount) => run(async () => {
    await api(url, { method: "POST", json: { useStudioId: s.studioId } });
    await load();
  }, "Beat sales will be paid to your studio's account");
  // Studio accounts the producer could reuse, other than the one already in use.
  const reusable = (setup.studioAccounts ?? []).filter((s) => !(setup.account && s.last4 === setup.account.last4 && s.bankName === setup.account.bankName));

  return (
    <div className="stack">
      {reusable.length > 0 && (!setup.account || editing) && (
        <div className="card flat stack" style={{ gap: 8 }}>
          {reusable.map((s) => (
            <div key={s.studioId} className="row" style={{ gap: 12, justifyContent: "space-between", flexWrap: "wrap" }}>
              <div className="small">Use <b>{s.studioName}</b>&apos;s account<div className="xs muted">{s.accountName} · {s.bankName} ending {s.last4}</div></div>
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => useStudio(s)}>Use my studio&apos;s account</button>
            </div>
          ))}
          <span className="xs muted">Or add a different account below.</span>
        </div>
      )}
      {setup.account && !editing ? (
        <>
          <div className="notice ok">
            <b>{setup.account.accountName}</b>
            <div className="small">{setup.account.bankName} · ending {setup.account.last4}</div>
          </div>
          <span className="xs muted">Each sale is split at checkout: {who === "you" ? "your" : `${who}'s`} share goes straight to this account (Paystack usually settles the next working day). SoundzRoot&apos;s commission and Paystack&apos;s fee are taken out first.</span>
          <button className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }} onClick={() => setEditing(true)}>Change account</button>
        </>
      ) : (
        <>
          {!setup.account && <div className="notice warn">Add where {who === "you" ? "you get" : `${who} gets`} paid. Customers can&apos;t pay {who === "you" ? "you" : who} online until this is set.</div>}
          <label className="label">Mobile money network or bank
            <select className="input select" value={bankCode} onChange={(e) => setBankCode(e.target.value)}>
              <optgroup label="Mobile money">{setup.banks.filter((b) => b.type === "mobile_money").map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</optgroup>
              <optgroup label="Banks">{setup.banks.filter((b) => b.type === "bank").map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</optgroup>
            </select>
          </label>
          <label className="label">{momo ? "Mobile money number" : "Account number"}
            <input className="input" inputMode="numeric" autoComplete="off" value={number} onChange={(e) => setNumber(e.target.value)} placeholder={momo ? "e.g. 024 123 4567" : "Account number"} />
            <span className="hint">We check the name on the account with {bank?.name ?? "the provider"} before saving.</span>
          </label>
          <div className="row" style={{ gap: 10 }}>
            <button className="btn btn-primary" disabled={busy || number.replace(/\D/g, "").length < 8} onClick={save}>{busy ? "Checking…" : "Save payout account"}</button>
            {setup.account && <button className="btn btn-ghost" disabled={busy} onClick={() => { setEditing(false); setNumber(""); }}>Cancel</button>}
          </div>
        </>
      )}
    </div>
  );
}
