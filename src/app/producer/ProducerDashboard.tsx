"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Artwork } from "@/components/Artwork";
import { IconCheck, IconPlus, IconUpload } from "@/components/icons";
import { api, computePeaks, money, StatusBadge, Tabs, uploadWithProgress, useAsync, useToast } from "@/components/ui";
import { Waveform } from "@/components/visuals";
import { TierCard, type TierRow } from "./LicenseEditor";
import { CoverArtField } from "./CoverArtField";
import { PayoutAccountForm } from "@/components/PayoutAccountForm";

type Catalog = { profile: any; beats: any[]; stats: { published: number; sales: number; netMinor: number; availableMinor: number } };
type Tab = "catalog" | "upload" | "licenses" | "offers" | "sales" | "payouts" | "profile";
type Template = { tier: string; enabled: boolean; priceMinor: number; priceMode: "fixed" | "offer"; terms: TierRow["terms"]; custom: boolean };

export function ProducerDashboard({ paymentsOpen = true, paystackOn = false }: { paymentsOpen?: boolean; paystackOn?: boolean }) {
  const [tab, setTab] = useState<Tab>("catalog");
  const [data, setData] = useState<Catalog | null>(null);
  const [sales, setSales] = useState<{ rows: any[]; payouts: any[] } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [pendingOffers, setPendingOffers] = useState(0);
  const loadOffers = useCallback(() => api<any[]>("/api/v1/producer/offers").then((o) => setPendingOffers(o.filter((x) => x.status === "pending").length)).catch(() => {}), []);
  useEffect(() => { void loadOffers(); }, [loadOffers]);
  // Deep link from offer notifications: /producer?tab=offers
  useEffect(() => { if (new URLSearchParams(location.search).get("tab") === "offers") setTab("offers"); }, []);
  const load = useCallback(async () => {
    const [c, s] = await Promise.all([api<Catalog>("/api/v1/producer"), api("/api/v1/producer/sales")]);
    setData(c); setSales(s);
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Poll while any beat is processing audio.
  useEffect(() => {
    if (!data?.beats.some((b) => ["queued", "processing"].includes(b.processing))) return;
    const t = setInterval(load, 1500);
    return () => clearInterval(t);
  }, [data, load]);

  if (!data) return <div className="muted">Loading your catalog…</div>;
  return (
    <div className="stack lg">
      <header className="row between wrap">
        <div><div className="eyebrow">Producer studio</div><h1 style={{ marginTop: 10 }}>Your beat catalog</h1>{data.profile && <Link href={`/producers/${data.profile.slug}`} className="small muted">soundzroot / {data.profile.slug} ↗</Link>}</div>
        <button className="btn btn-primary" onClick={() => { setEditing(null); setTab("upload"); }}><IconPlus />Upload beat</button>
      </header>
      <div className="grid cols-4">
        <div className="card stat"><div className="label-sm">Published</div><div className="value">{data.stats.published}</div></div>
        <div className="card stat"><div className="label-sm">Sales</div><div className="value">{data.stats.sales}</div></div>
        <div className="card stat"><div className="label-sm">Net earnings</div><div className="value gold">{money(data.stats.netMinor)}</div><div className="delta muted">after commission & fees</div></div>
        {paystackOn
          ? <div className="card stat"><div className="label-sm">Payouts</div><div className="value teal" style={{ fontSize: "1.3rem" }}>Automatic</div><div className="delta muted">each sale, to your account</div></div>
          : <div className="card stat"><div className="label-sm">Available to pay out</div><div className="value teal">{money(data.stats.availableMinor)}</div></div>}
      </div>
      <Tabs value={tab} onChange={setTab} items={[{ value: "catalog", label: "My beats" }, { value: "upload", label: editing ? "Edit beat" : "Upload" }, { value: "licenses", label: "Licenses" }, { value: "offers", label: pendingOffers ? `Offers (${pendingOffers})` : "Offers" }, { value: "sales", label: "Sales" }, { value: "payouts", label: "Payouts" }, { value: "profile", label: "Profile" }]} />
      {tab === "catalog" && <CatalogTable beats={data.beats} reload={load} onEdit={(id) => { setEditing(id); setTab("upload"); }} />}
      {tab === "upload" && <UploadWizard key={editing ?? "new"} beat={data.beats.find((b) => b.id === editing)} reload={load} done={() => { setEditing(null); setTab("catalog"); }} />}
      {tab === "licenses" && <LicenseDefaults reload={load} />}
      {tab === "offers" && <OffersInbox onChange={loadOffers} />}
      {tab === "sales" && sales && <Sales rows={sales.rows} />}
      {tab === "payouts" && sales && <Payouts data={data} payouts={sales.payouts} reload={load} paymentsOpen={paymentsOpen} paystackOn={paystackOn} />}
      {tab === "profile" && <Profile profile={data.profile} reload={load} />}
    </div>
  );
}

function CatalogTable({ beats, reload, onEdit }: { beats: any[]; reload: () => void; onEdit: (id: string) => void }) {
  const { busy, run } = useAsync();
  const act = (id: string, action: string) => run(async () => { await api(`/api/v1/beats/${id}`, { method: "PATCH", json: { action } }); await reload(); }, `Beat ${action}ed`);
  if (beats.length === 0) return <div className="empty">No beats yet — upload your first one.</div>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Title / genre</th><th>From</th><th>Plays</th><th>Sales</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {beats.map((b) => (
            <tr key={b.id}>
              <td>
                <div className="row" style={{ gap: 12 }}>
                  <Artwork seed={b.artSeed} hue={b.hue} size={44} radius={10} src={b.coverThumbUrl} />
                  <div><Link href={`/beats/${b.id}`} style={{ fontWeight: 750 }}>{b.title}</Link><div className="xs muted">{b.genre} · {b.bpm} BPM · {b.key}</div></div>
                </div>
              </td>
              <td>{b.fromMinor ? money(b.fromMinor) : "—"}</td>
              <td>{b.plays}</td>
              <td>{b.sales}</td>
              <td>
                <StatusBadge status={b.status} />
                {["queued", "processing"].includes(b.processing) && <div className="xs muted" style={{ marginTop: 4 }}>Processing audio…</div>}
              </td>
              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                {["draft", "unpublished"].includes(b.status) && <button className="btn btn-sm" onClick={() => onEdit(b.id)}>Edit</button>}{" "}
                {b.status === "published" && <button className="btn btn-sm" onClick={() => onEdit(b.id)}>Edit beat</button>}{" "}
                {b.status === "published" && <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => act(b.id, "unpublish")}>Unpublish</button>}
                {b.status === "unpublished" && <button className="btn btn-sm btn-teal" disabled={busy} onClick={() => act(b.id, "publish")}>Republish</button>}
                {["draft", "unpublished"].includes(b.status) && <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => confirm("Archive this beat?") && act(b.id, "archive")}>Archive</button>}
                {b.status === "exclusive_sold" && <span className="xs muted">Locked — exclusive sold</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="xs muted">Exclusive-sold listings can’t be republished. Existing non-exclusive licenses stay valid on their original terms.</p>
    </div>
  );
}

const STEPS = ["Details", "Audio & art", "Licenses", "Preview", "Publish"];

function UploadWizard({ beat, reload, done }: { beat?: any; reload: () => Promise<void>; done: () => void }) {
  const toast = useToast();
  const { busy, run } = useAsync();
  const [step, setStep] = useState(beat ? (beat.hasAudio ? 2 : 1) : 0);
  const [id, setId] = useState<string | null>(beat?.id ?? null);
  const [meta, setMeta] = useState({ title: beat?.title ?? "", genre: beat?.genre ?? "Afrobeats", mood: beat?.mood ?? "", bpm: beat?.bpm ?? 100, key: beat?.key ?? "A minor", description: beat?.description ?? "" });
  // License rows: the beat's current versions, falling back to the producer's defaults for tiers it doesn't offer.
  const [tiers, setTiers] = useState<TierRow[] | null>(null);
  useEffect(() => {
    void api<Template[]>("/api/v1/producer/licenses").then((tpl) => setTiers(tpl.map((t) => {
      const cur = beat?.licenses?.find((l: any) => l.tier === t.tier);
      return cur
        ? { tier: t.tier, enabled: true, price: cur.price_minor ? cur.price_minor / 100 : t.priceMinor / 100, priceMode: cur.price_mode ?? "fixed", terms: cur.terms }
        : { tier: t.tier, enabled: beat?.licenses?.length ? false : t.enabled, price: t.priceMinor / 100, priceMode: t.priceMode, terms: t.terms };
    })));
  }, [beat]);
  const live = beat?.status === "published";
  const [progress, setProgress] = useState<Record<string, number | null>>({});
  const [declare, setDeclare] = useState(false);
  const [state, setState] = useState<any>(beat ?? null);

  const refreshBeat = async (bid = id) => {
    const c = await api<Catalog>("/api/v1/producer");
    const b = c.beats.find((x) => x.id === bid);
    setState(b);
    return b;
  };
  useEffect(() => {
    if (!id || !state || !["queued", "processing"].includes(state.processing)) return;
    const t = setInterval(() => void refreshBeat(), 1200);
    return () => clearInterval(t);
  });

  const saveMeta = () => run(async () => {
    if (id) await api(`/api/v1/beats/${id}`, { method: "PATCH", json: { action: "update", data: meta } });
    else { const r = await api<{ id: string }>("/api/v1/beats", { method: "POST", json: meta }); setId(r.id); await refreshBeat(r.id); }
    setStep(1);
  });
  const upload = async (kind: "master" | "stems", f: File) => {
    const form = new FormData();
    form.set("file", f);
    form.set("kind", kind);
    if (kind === "master") { const a = await computePeaks(f); if (a) form.set("peaks", JSON.stringify(a.peaks)); }
    try {
      await uploadWithProgress(`/api/v1/beats/${id}/audio`, form, (p) => setProgress((s) => ({ ...s, [kind]: p })));
      toast(kind === "master" ? "Audio uploaded — generating tagged preview" : "Stems uploaded", "ok");
      await refreshBeat();
    } catch (e: any) { toast(e.message, "bad"); }
    setProgress((s) => ({ ...s, [kind]: null }));
  };
  const saveLicenses = () => run(async () => {
    const r = await api<{ changed: number }>(`/api/v1/beats/${id}`, { method: "PATCH", json: { action: "licenses", data: tiers } });
    if (live) { toast(r.changed ? "Licenses updated — buyers from now on get the new terms" : "No changes to save", "ok"); await reload(); done(); return; }
    await refreshBeat(); setStep(3);
  });
  const publish = () => run(async () => { await api(`/api/v1/beats/${id}`, { method: "PATCH", json: { action: "publish", declareOwnership: declare } }); await reload(); done(); }, "Published! Your beat is live.");

  return (
    <div className="card stack lg">
      {live && <div><div className="eyebrow">Editing a live beat</div><h3 style={{ marginTop: 6 }}>{beat.title} — details, cover art, prices & terms</h3></div>}
      <div className="steps" style={live ? { display: "none" } : undefined}>{STEPS.map((s, i) => <button key={s} className={`step ${i === step ? "on" : ""} ${i < step ? "done" : ""}`} style={{ background: "none", cursor: id || i === 0 ? "pointer" : "default" }} onClick={() => (id || i === 0) && setStep(i)}><i>{i < step ? "✓" : i + 1}</i>{s}</button>)}</div>

      {step === 0 && (
        <div className="stack">
          <div className="field-row">
            <label className="label">Title<input className="input" value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></label>
            <label className="label">Genre
              <select className="select" value={meta.genre} onChange={(e) => setMeta({ ...meta, genre: e.target.value })}>
                {["Afrobeats", "Amapiano", "Highlife", "Hiplife", "Asakaa Drill", "Gospel", "Afro House", "Afro Soul", "Alté", "Azonto"].map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
            <label className="label">Mood<input className="input" value={meta.mood} onChange={(e) => setMeta({ ...meta, mood: e.target.value })} placeholder="e.g. Late night" /></label>
          </div>
          <div className="field-row">
            <label className="label">BPM<input className="input" type="number" min={40} max={220} value={meta.bpm} onChange={(e) => setMeta({ ...meta, bpm: Number(e.target.value) })} /></label>
            <label className="label">Key<input className="input" value={meta.key} onChange={(e) => setMeta({ ...meta, key: e.target.value })} placeholder="A minor" /></label>
          </div>
          <label className="label">Description<textarea className="textarea" value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></label>
          <button className="btn btn-primary" style={{ justifySelf: "start" }} disabled={busy || meta.title.length < 2} onClick={saveMeta}>Save & continue</button>
        </div>
      )}

      {step === 1 && (
        <div className="grid cols-2">
          {(["master", "stems"] as const).map((kind) => (
            <label key={kind} className="dropzone">
              <input type="file" hidden accept={kind === "master" ? ".wav,.mp3,audio/wav,audio/mpeg" : ".zip,application/zip"} onChange={(e) => e.target.files?.[0] && upload(kind, e.target.files[0])} />
              <IconUpload width={28} height={28} style={{ margin: "0 auto 8px" }} />
              <b>{kind === "master" ? "Beat audio (WAV or MP3)" : "Stems / trackouts (ZIP, optional)"}</b>
              <div className="muted small">{kind === "master" ? "Up to 120 MB. We generate a tagged, compressed preview automatically." : "Required for Unlimited and Exclusive tiers. Up to 500 MB."}</div>
              {progress[kind] != null && <div className="progress" style={{ marginTop: 12 }}><i style={{ width: `${(progress[kind] ?? 0) * 100}%` }} /></div>}
              {kind === "master" && state?.hasAudio && <div className="badge ok" style={{ marginTop: 10 }}>{["queued", "processing"].includes(state.processing) ? "Processing…" : state.processing === "failed" ? "Processing failed" : "Audio ready"}</div>}
              {kind === "stems" && state?.hasStems && <div className="badge ok" style={{ marginTop: 10 }}>Stems uploaded</div>}
            </label>
          ))}
          {id && state && <div style={{ gridColumn: "1 / -1" }}><CoverArtField beatId={id} seed={state.artSeed} hue={state.hue} coverUrl={state.coverUrl} onChange={async () => { await refreshBeat(); }} /></div>}
          <button className="btn btn-primary" style={{ justifySelf: "start" }} disabled={!state?.hasAudio} onClick={() => setStep(2)}>Continue to licenses</button>
        </div>
      )}

      {step === 2 && (
        <div className="stack">
          {live && id && <BeatDetails beatId={id} meta={meta} setMeta={setMeta} onSaved={reload} />}
          {live && id && state && <CoverArtField beatId={id} seed={state.artSeed} hue={state.hue} coverUrl={state.coverUrl} onChange={async () => { await refreshBeat(); await reload(); }} />}
          <p className="muted small">Set a price and the terms for each license you offer. Every saved change becomes a new license version — people who already bought keep exactly the terms they accepted.</p>
          {!tiers ? <div className="muted small">Loading your license defaults…</div> : tiers.map((row, i) => (
            <TierCard key={row.tier} row={row} onChange={(r) => setTiers(tiers.map((x, j) => (j === i ? r : x)))} />
          ))}
          <div className="row wrap">
            <button className="btn btn-primary" disabled={busy || !tiers} onClick={saveLicenses}>{live ? "Save prices & terms" : "Save licenses"}</button>
            {live && <button className="btn btn-ghost" onClick={done}>Cancel</button>}
          </div>
        </div>
      )}

      {step === 3 && state && (
        <div className="stack">
          <div className="row" style={{ gap: 16 }}>
            <Artwork seed={state.artSeed} hue={state.hue} size={110} src={state.coverThumbUrl} />
            <div className="grow stack" style={{ gap: 6 }}>
              <h3>{state.title}</h3>
              <div className="muted small">{state.genre} · {state.bpm} BPM · {state.key}</div>
              <Waveform peaks={state.waveform} progress={0} duration={0} height={50} hue={state.hue} active={false} />
              <div className="row wrap" style={{ gap: 6 }}>{state.licenses.map((l: any) => <span key={l.tier} className="badge neutral plain">{l.tier} · {money(l.price_minor)}</span>)}</div>
            </div>
          </div>
          {["queued", "processing"].includes(state.processing) && <div className="notice info">Generating tagged preview and waveform…</div>}
          <button className="btn btn-primary" style={{ justifySelf: "start" }} onClick={() => setStep(4)}>Looks good</button>
        </div>
      )}

      {step === 4 && (
        <div className="stack">
          <label className="check"><input type="checkbox" checked={declare} onChange={(e) => setDeclare(e.target.checked)} />I declare that I own or control all rights in this beat, including any samples, and I can grant the licenses offered. I understand infringing listings are taken down.</label>
          <div className="row">
            <button className="btn btn-primary" disabled={!declare || busy} onClick={publish}><IconCheck />Publish</button>
            <button className="btn btn-ghost" onClick={done}>Save as draft</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Sales({ rows }: { rows: any[] }) {
  if (!rows.length) return <div className="empty">No sales yet. Share your storefront link to get started.</div>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Order</th><th>License</th><th>Gross</th><th>Commission</th><th>Processing</th><th>Net</th><th>Status</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.reference}>
              <td className="mono">{r.reference}<div className="xs muted">{r.paid_at ? new Date(r.paid_at).toLocaleDateString() : ""}</div></td>
              <td className="text-2">{r.description}{r.certificate && <div className="xs"><a className="mono" href={`/verify/${r.certificate}`} target="_blank" rel="noreferrer">{r.certificate}</a></div>}</td>
              <td>{money(r.price_minor)}</td>
              <td className="muted">−{money(r.platform_fee)}</td>
              <td className="muted">−{money(r.provider_fee)}</td>
              <td className="gold" style={{ fontWeight: 800 }}>{money(r.net)}</td>
              <td><StatusBadge status={r.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Payouts({ data, payouts, reload, paymentsOpen, paystackOn }: { data: Catalog; payouts: any[]; reload: () => void; paymentsOpen: boolean; paystackOn: boolean }) {
  const { busy, run } = useAsync();
  return (
    <div className="grid cols-2" style={{ alignItems: "start" }}>
      <div className="card stack">
        <h3>{paystackOn ? "Where you get paid" : "Withdraw to Mobile Money"}</h3>
        {paystackOn ? <PayoutAccountForm /> : <>
        <div style={{ fontFamily: "var(--font-display)", fontSize: "2.4rem", fontWeight: 700 }} className="teal">{money(data.stats.availableMinor)}</div>
        {!paymentsOpen ? (
          <div className="notice info">Payouts to Mobile Money open together with online payments, coming soon.</div>
        ) : !data.profile?.payoutVerified ? (
          <>
            <div className="notice warn">Payouts need a one-time identity check with our payment provider.</div>
            <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await api("/api/v1/producer/payouts", { method: "POST", json: { action: "verify" } }); await reload(); }, "Identity verified")}>Verify identity (sandbox)</button>
          </>
        ) : (
          <button className="btn btn-primary" disabled={busy || data.stats.availableMinor < 1000} onClick={() => run(async () => { await api("/api/v1/producer/payouts", { method: "POST", json: { action: "request" } }); await reload(); }, "Payout sent")}>Request payout</button>
        )}
        <span className="xs muted">Minimum GHS 10. Funds are held and settled by the licensed payment provider — SoundzRoot never holds your money directly.</span>
        </>}
      </div>
      {paystackOn ? (
        <div className="card stack">
          <h3>How payouts work</h3>
          <div className="small text-2">When someone buys a license, Paystack splits the payment straight away:</div>
          <ul className="small text-2" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
            <li>SoundzRoot keeps a 12% commission.</li>
            <li>Paystack&apos;s processing fee (about 1.95%) comes out of your share.</li>
            <li>The rest is settled to your account, usually the next working day.</li>
          </ul>
          <div className="small text-2">Every sale and what you earned from it is in the Sales tab. Refunds are taken back from your share.</div>
        </div>
      ) : (
      <div className="card stack">
        <h3>Payout history</h3>
        {payouts.length === 0 && <div className="muted small">No payouts yet.</div>}
        {payouts.map((p) => <div key={p.id} className="row between"><span>{new Date(p.created_at).toLocaleDateString()}</span><b>{money(p.amount_minor)}</b><StatusBadge status={p.status} /></div>)}
      </div>
      )}
    </div>
  );
}

function Profile({ profile, reload }: { profile: any; reload: () => void }) {
  const [f, setF] = useState({ displayName: profile?.displayName ?? "", bio: profile?.bio ?? "", city: profile?.city ?? "" });
  const { busy, run } = useAsync();
  return (
    <div className="card stack" style={{ maxWidth: 640 }}>
      <label className="label">Producer name<input className="input" value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></label>
      <label className="label">City<input className="input" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
      <label className="label">Bio<textarea className="textarea" value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
      <button className="btn btn-primary" style={{ justifySelf: "start" }} disabled={busy} onClick={() => run(async () => { await api("/api/v1/producer", { method: "PATCH", json: f }); await reload(); }, "Profile saved")}>Save profile</button>
    </div>
  );
}

/** The producer's default license offer, used to pre-fill every new beat. */
function LicenseDefaults({ reload }: { reload: () => Promise<void> }) {
  const toast = useToast();
  const { busy, run } = useAsync();
  const [rows, setRows] = useState<TierRow[] | null>(null);
  const toRows = (tpl: Template[]) => tpl.map((t) => ({ tier: t.tier, enabled: t.enabled, price: t.priceMinor ? t.priceMinor / 100 : 3500, priceMode: t.priceMode, terms: t.terms }));
  useEffect(() => { void api<Template[]>("/api/v1/producer/licenses").then((t) => setRows(toRows(t))); }, []);
  if (!rows) return <div className="muted">Loading license defaults…</div>;
  const save = () => run(async () => { setRows(toRows(await api<Template[]>("/api/v1/producer/licenses", { method: "PUT", json: rows }))); }, "License defaults saved");
  const apply = () => run(async () => {
    await api("/api/v1/producer/licenses", { method: "PUT", json: rows });
    const r = await api<{ updated: number; skipped: number; total: number }>("/api/v1/producer/licenses/apply", { method: "POST" });
    toast(`Updated ${r.updated} of ${r.total} beats${r.skipped ? ` · ${r.skipped} skipped (locked or mid-checkout)` : ""}`, "ok");
    await reload();
  });
  return (
    <div className="stack lg">
      <div className="card flat stack" style={{ gap: 6 }}>
        <h3>Your default licenses</h3>
        <p className="muted small">These prices and terms pre-fill every beat you upload. You can still change them per beat under <b>Prices & terms</b>. Buyers always keep the exact version they bought.</p>
      </div>
      {rows.map((row, i) => <TierCard key={row.tier} row={row} onChange={(r) => setRows(rows.map((x, j) => (j === i ? r : x)))} />)}
      <div className="row wrap">
        <button className="btn btn-primary" disabled={busy} onClick={save}>Save defaults</button>
        <button className="btn" disabled={busy} onClick={() => confirm("Apply these licenses to all your beats that aren't locked? Each changed beat gets a new license version; past buyers keep their terms.") && apply()}>Apply to all my beats</button>
      </div>
    </div>
  );
}

type Offer = { id: string; beatId: string; beatTitle: string; status: string; amountMinor: number | null; acceptedMinor: number | null; message: string; sellerNote: string; buyerName: string; expiresAt: string | null; createdAt: string };

/** Offers buyers have sent on exclusives that are open to offers. */
function OffersInbox({ onChange }: { onChange: () => void }) {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const load = useCallback(() => api<Offer[]>("/api/v1/producer/offers").then(setOffers), []);
  useEffect(() => { void load(); }, [load]);
  if (!offers) return <div className="muted">Loading offers…</div>;
  if (!offers.length) return <div className="empty">No offers yet. Set an Exclusive license to <b>Open to offers</b> under Prices & terms, and buyers can send you offers.</div>;
  return <div className="stack">{offers.map((o) => <OfferCard key={o.id} o={o} done={() => { void load(); onChange(); }} />)}</div>;
}

const OFFER_STATUS: Record<string, [string, string]> = {
  pending: ["warn", "Waiting for you"], accepted: ["ok", "Accepted — awaiting payment"], declined: ["neutral", "Declined"],
  withdrawn: ["neutral", "Withdrawn"], expired: ["neutral", "Expired"], purchased: ["ok", "Sold"], closed: ["neutral", "Closed"],
};

function OfferCard({ o, done }: { o: Offer; done: () => void }) {
  const { busy, run } = useAsync();
  const [price, setPrice] = useState(o.amountMinor ? o.amountMinor / 100 : 0);
  const [note, setNote] = useState("");
  const [tone, label] = OFFER_STATUS[o.status] ?? ["neutral", o.status];
  const respond = (action: "accept" | "decline") => run(async () => {
    await api(`/api/v1/offers/${o.id}`, { method: "PATCH", json: { action, amount: action === "accept" ? price : undefined, note } });
    done();
  }, action === "accept" ? "Offer accepted — the buyer has 72 hours to pay" : "Offer declined");
  return (
    <div className="card offer-card stack">
      <div className="row between wrap">
        <div style={{ minWidth: 0 }}>
          <Link href={`/beats/${o.beatId}`} className="truncate" style={{ fontWeight: 750, display: "block" }}>{o.beatTitle}</Link>
          <div className="muted small">{o.buyerName} · {new Date(o.createdAt).toLocaleString()}</div>
        </div>
        <span className={`badge ${tone}`}>{label}</span>
      </div>
      <div className="row wrap" style={{ gap: 18 }}>
        <div><div className="xs muted">Offer</div>{o.amountMinor ? <b className="gold" style={{ fontSize: "1.2rem" }}>{money(o.amountMinor)}</b> : <span className="text-2 small" style={{ display: "block", marginTop: 3 }}>No amount — asking your price</span>}</div>
        {o.acceptedMinor && <div><div className="xs muted">Agreed price</div><b className="teal" style={{ fontSize: "1.2rem" }}>{money(o.acceptedMinor)}</b></div>}
        {o.status === "accepted" && o.expiresAt && <div><div className="xs muted">Pay by</div><b>{new Date(o.expiresAt).toLocaleString()}</b></div>}
      </div>
      {o.message && <div className="offer-msg">“{o.message}”</div>}
      {o.sellerNote && <div className="xs muted">Your note: {o.sellerNote}</div>}
      {o.status === "pending" && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="field-row">
            <label className="label">Accept at (GHS)<input className="input" type="number" min={1} value={price || ""} placeholder="Your price" onChange={(e) => setPrice(Number(e.target.value))} /></label>
            <label className="label">Note to buyer (optional)<input className="input" maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Deal — includes stems" /></label>
          </div>
          <div className="row wrap">
            <button className="btn btn-teal" disabled={busy || !price} onClick={() => respond("accept")}>Accept{price ? ` at ${money(Math.round(price * 100))}` : ""}</button>
            <button className="btn btn-ghost" disabled={busy} onClick={() => confirm("Decline this offer? The buyer can send a new one.") && respond("decline")}>Decline</button>
          </div>
          <span className="xs muted">Accepting lets only this buyer check out the exclusive at that price for 72 hours. Other buyers can still make offers until it sells.</span>
        </div>
      )}
    </div>
  );
}

const GENRES = ["Afrobeats", "Amapiano", "Highlife", "Hiplife", "Asakaa Drill", "Gospel", "Afro House", "Afro Soul", "Alté", "Azonto"];
type Meta = { title: string; genre: string; mood: string; bpm: number; key: string; description: string };

/** Title, genre, mood, BPM, key and description — editable while the beat stays live. */
function BeatDetails({ beatId, meta, setMeta, onSaved }: { beatId: string; meta: Meta; setMeta: (m: Meta) => void; onSaved: () => Promise<void> }) {
  const { busy, run } = useAsync();
  const genres = GENRES.includes(meta.genre) ? GENRES : [meta.genre, ...GENRES];
  return (
    <div className="card flat stack beat-details">
      <b>Beat details</b>
      <label className="label">Title<input className="input" maxLength={120} value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></label>
      <div className="field-row">
        <label className="label">Genre
          <select className="select" value={meta.genre} onChange={(e) => setMeta({ ...meta, genre: e.target.value })}>{genres.map((g) => <option key={g}>{g}</option>)}</select>
        </label>
        <label className="label">Mood<input className="input" maxLength={40} value={meta.mood} onChange={(e) => setMeta({ ...meta, mood: e.target.value })} placeholder="e.g. Emotional" /></label>
        <label className="label">BPM<input className="input" type="number" min={40} max={220} value={meta.bpm} onChange={(e) => setMeta({ ...meta, bpm: Number(e.target.value) })} /></label>
        <label className="label">Key<input className="input" maxLength={20} value={meta.key} onChange={(e) => setMeta({ ...meta, key: e.target.value })} placeholder="A minor" /></label>
      </div>
      <label className="label">Description<textarea className="textarea" maxLength={600} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} placeholder="Vibe, references, what it's great for…" /></label>
      <span className="xs muted">Changes show on the store right away. Licenses already sold keep the details they were bought with.</span>
      <button className="btn btn-teal" style={{ justifySelf: "start" }} disabled={busy || meta.title.trim().length < 2 || meta.bpm < 40 || meta.bpm > 220}
        onClick={() => run(async () => { await api(`/api/v1/beats/${beatId}`, { method: "PATCH", json: { action: "update", data: meta } }); await onSaved(); }, "Beat details saved")}>Save details</button>
    </div>
  );
}
