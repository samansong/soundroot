"use client";
import { useState } from "react";

export type Terms = {
  summary: string;
  permittedUses: string[];
  distributionLimit: number | null;
  streamLimit: number | null;
  musicVideos: number | null;
  commercial: boolean;
  creditRequired: string;
  term: string;
  territory: string;
  includedFiles: ("mp3" | "wav" | "stems")[];
  exclusive?: boolean;
};
export type TierRow = { tier: string; enabled: boolean; price: number; priceMode?: "fixed" | "offer"; terms: Terms };

export const TIER_META: Record<string, { name: string; hint: string; color: string }> = {
  free: { name: "Free promo", hint: "Non-commercial — great for discovery", color: "var(--muted)" },
  basic: { name: "Basic lease", hint: "Entry-level commercial lease", color: "var(--teal)" },
  premium: { name: "Premium lease", hint: "Studio-quality files, bigger limits", color: "var(--gold)" },
  unlimited: { name: "Unlimited lease", hint: "No caps, includes trackouts", color: "var(--plum)" },
  exclusive: { name: "Exclusive", hint: "One buyer — the beat leaves the store", color: "var(--rose)" },
};

const fmtCap = (n: number | null, unit: string) => (n === null ? `Unlimited ${unit}` : n === 0 ? `No ${unit}` : `${n.toLocaleString()} ${unit}`);

/** One-line description of a license's key terms. */
export function termsSummary(t: Terms) {
  return [t.includedFiles.map((f) => f.toUpperCase()).join(" + "), fmtCap(t.streamLimit, "streams"), fmtCap(t.distributionLimit, "copies"), t.term].join(" · ");
}

function CapField({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  const unlimited = value === null;
  return (
    <div className="label">
      {label}
      <div className="cap-field">
        <input className="input" type="number" min={0} inputMode="numeric" disabled={unlimited} value={unlimited ? "" : value} placeholder={unlimited ? "∞" : "0"}
          onChange={(e) => onChange(e.target.value === "" ? 0 : Math.max(0, Math.round(Number(e.target.value))))} />
        <label className="check small"><input type="checkbox" checked={unlimited} onChange={(e) => onChange(e.target.checked ? null : 0)} />Unlimited</label>
      </div>
    </div>
  );
}

export function TermsEditor({ tier, terms, onChange }: { tier: string; terms: Terms; onChange: (t: Terms) => void }) {
  const set = <K extends keyof Terms>(k: K, v: Terms[K]) => onChange({ ...terms, [k]: v });
  const [uses, setUses] = useState(terms.permittedUses.join(", "));
  const toggleFile = (f: "mp3" | "wav" | "stems") => {
    const has = terms.includedFiles.includes(f);
    const next = has ? terms.includedFiles.filter((x) => x !== f) : [...terms.includedFiles, f];
    if (next.length) set("includedFiles", next);
  };
  return (
    <div className="terms-editor stack">
      <label className="label">What the buyer gets (one line)<input className="input" maxLength={140} value={terms.summary} onChange={(e) => set("summary", e.target.value)} /></label>
      <div className="label">
        Files included
        <div className="row wrap" style={{ gap: 8 }}>
          {(["mp3", "wav", "stems"] as const).map((f) => (
            <button type="button" key={f} className={`chip ${terms.includedFiles.includes(f) ? "on" : ""}`} onClick={() => toggleFile(f)} aria-pressed={terms.includedFiles.includes(f)}>
              {f === "stems" ? "Stems / trackouts" : f.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="terms-grid">
        <CapField label="Streams" value={terms.streamLimit} onChange={(v) => set("streamLimit", v)} />
        {tier !== "free" && <CapField label="Copies / units sold" value={terms.distributionLimit} onChange={(v) => set("distributionLimit", v)} />}
        <CapField label="Music videos" value={terms.musicVideos} onChange={(v) => set("musicVideos", v)} />
        <label className="label">Term<input className="input" maxLength={40} value={terms.term} onChange={(e) => set("term", e.target.value)} placeholder="e.g. 2 years" /></label>
        <label className="label">Territory<input className="input" maxLength={60} value={terms.territory} onChange={(e) => set("territory", e.target.value)} placeholder="Worldwide" /></label>
      </div>
      {tier !== "free" && (
        <label className="check"><input type="checkbox" checked={terms.commercial} onChange={(e) => set("commercial", e.target.checked)} />Commercial use allowed (sales, monetised streams, paid performances)</label>
      )}
      <label className="label">Permitted uses <span className="xs muted">(comma separated)</span>
        <input className="input" value={uses} onChange={(e) => { setUses(e.target.value); set("permittedUses", e.target.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12)); }} placeholder="Streaming, Radio, Live performance" />
      </label>
      <label className="label">Credit required<input className="input" maxLength={160} value={terms.creditRequired} onChange={(e) => set("creditRequired", e.target.value)} /></label>
    </div>
  );
}

/** A license tier card: on/off, price, and expandable terms. */
export function TierCard({ row, onChange }: { row: TierRow; onChange: (r: TierRow) => void }) {
  const [open, setOpen] = useState(false);
  const m = TIER_META[row.tier];
  const needsStems = row.terms.includedFiles.includes("stems");
  const offer = row.tier === "exclusive" && row.priceMode === "offer";
  return (
    <div className={`card flat tier-card ${row.enabled ? "" : "off"}`} style={{ ["--tc" as any]: m.color }}>
      <div className="tier-head">
        <label className="check grow">
          <input type="checkbox" checked={row.enabled} onChange={(e) => onChange({ ...row, enabled: e.target.checked })} />
          <span><b>{m.name}</b><div className="xs muted">{m.hint}</div></span>
        </label>
        {row.tier === "free" ? <span className="badge neutral plain">Free</span> : offer ? (
          <span className="badge plum plain">Open to offers</span>
        ) : (
          <label className="price-field">
            <span>GHS</span>
            <input className="input" type="number" min={1} inputMode="decimal" value={row.price} disabled={!row.enabled} onChange={(e) => onChange({ ...row, price: Number(e.target.value) })} aria-label={`${m.name} price in GHS`} />
          </label>
        )}
      </div>
      {row.tier === "exclusive" && row.enabled && (
        <div className="price-mode" role="radiogroup" aria-label="Exclusive pricing">
          <button type="button" role="radio" aria-checked={!offer} className={`chip ${!offer ? "on" : ""}`} onClick={() => onChange({ ...row, priceMode: "fixed" })}>Fixed price</button>
          <button type="button" role="radio" aria-checked={offer} className={`chip ${offer ? "on" : ""}`} onClick={() => onChange({ ...row, priceMode: "offer" })}>Open to offers</button>
          <span className="xs muted">{offer ? "No price shown. Buyers send you offers; you accept the one you like at a final price, and they check out at that price." : "Buyers can purchase instantly at your price."}</span>
        </div>
      )}
      <button type="button" className="tier-summary" onClick={() => setOpen(!open)} aria-expanded={open} disabled={!row.enabled}>
        <span className="small text-2">{termsSummary(row.terms)}</span>
        <span className="small" style={{ fontWeight: 700, color: "var(--gold)" }}>{open ? "Done" : "Edit terms"}</span>
      </button>
      {open && row.enabled && <TermsEditor tier={row.tier} terms={row.terms} onChange={(terms) => onChange({ ...row, terms })} />}
      {needsStems && row.enabled && <div className="xs muted">Includes stems — upload a stems ZIP with the beat before buyers can download them.</div>}
    </div>
  );
}
