"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { beatTrack, type BeatLite } from "@/components/beats";
import { IconFlag, IconPause, IconPlay } from "@/components/icons";
import { player, usePlayer } from "@/components/player-store";
import { api, Modal, money, useAsync } from "@/components/ui";
import { fmtTime, Spectrum, Waveform } from "@/components/visuals";

interface License {
  id: string; tier: string; name: string; priceMinor: number; priceMode?: "fixed" | "offer"; currency: string; version: number;
  terms: { summary: string; permittedUses: string[]; distributionLimit: number | null; streamLimit: number | null; musicVideos: number | null; commercial: boolean; creditRequired: string; term: string; territory: string; includedFiles: string[]; exclusive: boolean };
}
type Offer = { id: string; status: string; amountMinor: number | null; acceptedMinor: number | null; message: string; sellerNote: string; expiresAt: string | null; licenseVersionId: string };
type Beat = BeatLite & { licenses: License[]; status: string; exclusiveOnHold: boolean; challenge?: { id: string; title: string } | null; isOwner: boolean; durationMs: number | null; myOffer?: Offer | null; openOffers?: number };

export function BeatHeroPlayer({ beat }: { beat: Beat }) {
  const current = usePlayer((s) => s.track?.id === beat.id);
  const playing = usePlayer((s) => s.playing && s.track?.id === beat.id);
  const time = usePlayer((s) => (current ? s.time : 0));
  const duration = usePlayer((s) => (current ? s.duration : 0)) || (beat.durationMs ? Math.min(30, beat.durationMs / 1000) : 30);
  if (!beat.previewUrl) return <div className="notice warn">Preview is still processing.</div>;
  return (
    <div className="glass" style={{ padding: 16, display: "grid", gap: 10 }}>
      <div className="row bd-player" style={{ gap: 14 }}>
        <button className="pb-play" style={{ width: 56, height: 56, flex: "none" }} onClick={() => player.toggle(beatTrack(beat))} aria-label={playing ? "Pause preview" : "Play preview"}>
          {playing ? <IconPause /> : <IconPlay style={{ marginLeft: 3 }} />}
        </button>
        <div className="grow">
          <Waveform peaks={beat.waveform} progress={duration ? time / duration : 0} duration={duration} height={64} hue={beat.hue} active={current}
            onSeek={(f) => (current ? player.seekFraction(f) : player.play(beatTrack(beat)))} label={`Seek ${beat.title} preview`} />
        </div>
        <Spectrum hue={beat.hue} bars={10} className="pb-spectrum" />
      </div>
      <div className="row between xs muted bd-meta"><span style={{ whiteSpace: "nowrap" }}>{fmtTime(time)} / {fmtTime(duration)}</span><span>Tagged 30-second preview · full untagged files come with your licence</span></div>
    </div>
  );
}

const lim = (n: number | null) => (n === null ? "Unlimited" : n === 0 ? "None" : n.toLocaleString());

export function LicensePicker({ beat, signedIn, paymentsOpen = true, sellerReady = true }: { beat: Beat; signedIn: boolean; paymentsOpen?: boolean; sellerReady?: boolean }) {
  const router = useRouter();
  const paid = beat.licenses.filter((l) => l.priceMinor > 0);
  const [sel, setSel] = useState<string | null>((paid[1] ?? paid[0] ?? beat.licenses[0])?.id ?? null);
  const [accept, setAccept] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { busy, run } = useAsync();
  const chosen = beat.licenses.find((l) => l.id === sel);
  // On phones the selection panel sits below the cards: bring it into view after a tap.
  const revealPanel = () => {
    if (!window.matchMedia("(max-width: 900px)").matches) return;
    requestAnimationFrame(() => document.querySelector(".license-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const available = beat.status === "published" && !beat.isOwner;
  const inChallenge = chosen?.tier === "exclusive" && !!beat.challenge;

  const checkout = () => run(async () => {
    if (!signedIn) { router.push(`/login?next=/beats/${beat.id}`); return; }
    const o = await api<{ orderId: string; free: boolean }>("/api/v1/orders", { method: "POST", json: { licenseVersionId: sel, acceptTerms: accept } });
    if (o.free) { router.push(`/orders/${o.orderId}`); return; }
    const c = await api<{ checkoutUrl: string }>("/api/v1/payments/checkout", { method: "POST", json: { orderId: o.orderId, idempotencyKey: crypto.randomUUID(), method: "momo" } });
    (c.checkoutUrl.startsWith("http") ? window.location.assign(c.checkoutUrl) : router.push(c.checkoutUrl));
  });

  return (
    <div className="stack lg">
      <div className="license-grid">
        {beat.licenses.map((l) => {
          const blocked = l.tier === "exclusive" && beat.exclusiveOnHold;
          return (
            <button key={l.id} className={`license ${sel === l.id ? "on" : ""} ${blocked ? "disabled" : ""}`} onClick={() => { if (blocked) return; setSel(l.id); revealPanel(); }} aria-pressed={sel === l.id} disabled={blocked}>
              <div className="row between"><b>{l.name}</b>{l.tier === "exclusive" && <span className="badge plum plain">1 available</span>}</div>
              {l.priceMode === "offer"
                ? <div className="lprice offer">Open to offers</div>
                : <div className="lprice">{l.priceMinor === 0 ? "Free" : money(l.priceMinor, l.currency)}</div>}
              <div className="small text-2">{l.terms.summary}</div>
              <ul>
                <li>{l.terms.includedFiles.map((f) => f.toUpperCase()).join(" + ")}</li>
                <li className={l.terms.commercial ? "" : "no"}>{l.terms.commercial ? "Commercial use" : "Non-commercial only"}</li>
                <li>{lim(l.terms.streamLimit)} streams</li>
                <li>{l.terms.term} · {l.terms.territory}</li>
              </ul>
            </button>
          );
        })}
      </div>

      {chosen && (
        <div className="grid" style={{ gridTemplateColumns: "minmax(0, 1.4fr) minmax(280px, 1fr)", gap: 18 }}>
          <div className="card flat table-wrap">
            <h3 style={{ marginBottom: 12 }}>Full licence comparison</h3>
            <table className="compare">
              <thead><tr><th>Term</th>{beat.licenses.map((l) => <th key={l.id} style={l.id === sel ? { color: "var(--gold)" } : undefined}>{l.name}</th>)}</tr></thead>
              <tbody>
                {[
                  ["Files", (l: License) => l.terms.includedFiles.map((f) => f.toUpperCase()).join(", ")],
                  ["Distribution (units)", (l: License) => lim(l.terms.distributionLimit)],
                  ["Audio streams", (l: License) => lim(l.terms.streamLimit)],
                  ["Music videos", (l: License) => lim(l.terms.musicVideos)],
                  ["Commercial", (l: License) => (l.terms.commercial ? "Yes" : "No")],
                  ["Term", (l: License) => l.terms.term],
                  ["Exclusive", (l: License) => (l.terms.exclusive ? "Yes — beat leaves the store" : "No")],
                ].map(([label, fn]) => (
                  <tr key={label as string}><td className="muted">{label as string}</td>{beat.licenses.map((l) => <td key={l.id}>{(fn as (l: License) => string)(l)}</td>)}</tr>
                ))}
              </tbody>
            </table>
            <p className="xs muted" style={{ marginTop: 12 }}>Credit required on all tiers: {chosen.terms.creditRequired}. A licence grants usage rights — it is not an assignment of copyright.</p>
          </div>
          {chosen.priceMode === "offer" ? (
            <OfferPanel beat={beat} license={chosen} signedIn={signedIn} available={available} paymentsOpen={paymentsOpen && sellerReady} />
          ) : (
          <div className="card stack license-panel" style={{ alignContent: "start", position: "sticky", top: 90 }}>
            <div className="eyebrow">Your selection</div>
            <div className="row between"><b style={{ fontSize: "1.1rem" }}>{chosen.name}</b><span className="xs muted">v{chosen.version}</span></div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: "2.4rem", fontWeight: 700 }}>{chosen.priceMinor ? money(chosen.priceMinor) : "Free"}</div>
            <div className="muted small">Pay with Mobile Money (MTN, Telecel, AirtelTigo) or card. Licence PDF and downloads unlock as soon as the payment is verified.</div>
            {available && inChallenge ? (
              <div className="notice info">This beat is in a challenge, so its exclusive isn't for sale until the challenge ends.</div>
            ) : available && chosen.priceMinor > 0 && !paymentsOpen ? (
              <div className="notice info">Online payments are coming soon. Preview this beat now, and check back shortly to license it.</div>
            ) : available && chosen.priceMinor > 0 && !sellerReady ? (
              <div className="notice info">{beat.isOwner ? "Add where you get paid (Producer studio → Payouts) so buyers can license this beat." : "This producer is finishing their payment setup. Check back soon to license this beat."}</div>
            ) : available ? (
              <>
                <label className="check"><input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />I have read and accept the {chosen.name} terms (version {chosen.version}).</label>
                <button className="btn btn-primary btn-lg" disabled={!accept || busy} onClick={checkout}>
                  {busy ? "Starting checkout…" : chosen.priceMinor ? `Buy ${chosen.name}` : "Get free licence"}
                </button>
                {!signedIn && <span className="xs muted">You'll sign in before paying. Previews are free for everyone.</span>}
              </>
            ) : (
              <div className="notice info">{beat.isOwner ? "This is your beat — manage it from your producer dashboard." : "This beat isn't available for new licences."}</div>
            )}
            <button className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }} onClick={() => (signedIn ? setReportOpen(true) : router.push("/login"))}><IconFlag />Report infringement</button>
          </div>
          )}
        </div>
      )}

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report this beat">
        <div className="stack">
          <p className="muted small">Tell us which rights you believe are infringed (e.g. uncleared sample, stolen beat). Our moderators review every report and keep an audit record.</p>
          <textarea className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Describe the issue…" />
          <button className="btn btn-primary" disabled={busy || reason.length < 10} onClick={() => run(async () => { await api(`/api/v1/beats/${beat.id}/report`, { method: "POST", json: { reason } }); setReportOpen(false); setReason(""); }, "Report sent to moderation")}>Send report</button>
        </div>
      </Modal>
    </div>
  );
}

/** Exclusive that's open to offers: send an offer, track it, and buy at the agreed price once accepted. */
function OfferPanel({ beat, license, signedIn, available, paymentsOpen = true }: { beat: Beat; license: License; signedIn: boolean; available: boolean; paymentsOpen?: boolean }) {
  const router = useRouter();
  const { busy, run } = useAsync();
  const [offer, setOffer] = useState<Offer | null>(beat.myOffer ?? null);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [accept, setAccept] = useState(false);
  const live = offer && ["pending", "accepted"].includes(offer.status) && !(offer.status === "accepted" && offer.expiresAt && offer.expiresAt < new Date().toISOString());
  const canBuy = offer?.status === "accepted" && live && offer.licenseVersionId === license.id;

  const send = () => run(async () => {
    if (!signedIn) { router.push(`/login?next=/beats/${beat.id}`); return; }
    setOffer(await api<Offer>(`/api/v1/beats/${beat.id}/offers`, { method: "POST", json: { amount: amount ? Number(amount) : null, message } }));
    setAmount(""); setMessage("");
  }, "Offer sent — the producer will get an email and a notification");
  const withdraw = () => run(async () => {
    await api(`/api/v1/offers/${offer!.id}`, { method: "PATCH", json: { action: "withdraw" } });
    setOffer({ ...offer!, status: "withdrawn" });
  }, "Offer withdrawn");
  const buy = () => run(async () => {
    const o = await api<{ orderId: string }>("/api/v1/orders", { method: "POST", json: { licenseVersionId: license.id, acceptTerms: accept, offerId: offer!.id } });
    const c = await api<{ checkoutUrl: string }>("/api/v1/payments/checkout", { method: "POST", json: { orderId: o.orderId, idempotencyKey: crypto.randomUUID(), method: "momo" } });
    (c.checkoutUrl.startsWith("http") ? window.location.assign(c.checkoutUrl) : router.push(c.checkoutUrl));
  });

  return (
    <div className="card stack offer-panel license-panel" style={{ alignContent: "start", position: "sticky", top: 90 }}>
      <div className="eyebrow">Exclusive · open to offers</div>
      <div className="row between"><b style={{ fontSize: "1.1rem" }}>{license.name}</b><span className="xs muted">v{license.version}</span></div>
      {canBuy ? (
        <>
          <div className="notice ok small">Your offer was accepted 🎉{offer!.sellerNote ? <> — “{offer!.sellerNote}”</> : null}</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: "2.4rem", fontWeight: 700 }}>{money(offer!.acceptedMinor!)}</div>
          {offer!.expiresAt && <div className="muted small">Agreed price, reserved for you until {new Date(offer!.expiresAt).toLocaleString()}.</div>}
          <label className="check"><input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />I have read and accept the {license.name} terms (version {license.version}).</label>
          <button className="btn btn-primary btn-lg" disabled={!accept || busy || beat.exclusiveOnHold || !paymentsOpen} onClick={buy}>{busy ? "Starting checkout…" : `Buy exclusive for ${money(offer!.acceptedMinor!)}`}</button>
          {!paymentsOpen && <span className="xs muted">Online payments are coming soon. Your accepted offer is saved.</span>}
        </>
      ) : offer?.status === "pending" ? (
        <>
          <div className="notice info small">Offer sent{offer.amountMinor ? ` — ${money(offer.amountMinor)}` : ""}. The producer has been notified; you'll get an email when they reply.</div>
          {offer.message && <div className="offer-msg">“{offer.message}”</div>}
          <button className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }} disabled={busy} onClick={() => confirm("Withdraw your offer?") && withdraw()}>Withdraw offer</button>
        </>
      ) : !available ? (
        <div className="notice info">{beat.isOwner ? `This is your beat — ${beat.openOffers ? `${beat.openOffers} offer${beat.openOffers === 1 ? "" : "s"} waiting in` : "offers arrive in"} your producer dashboard.` : "This beat isn't available for new licences."}</div>
      ) : (
        <>
          {offer && ["declined", "expired", "withdrawn", "closed"].includes(offer.status) && (
            <div className="notice warn small">Your last offer was {offer.status}{offer.sellerNote ? ` — “${offer.sellerNote}”` : ""}. You can send a new one.</div>
          )}
          <p className="muted small">The producer hasn't set a fixed price. Make an offer (or just ask for their price) — if they accept, you can buy the exclusive at the agreed price.</p>
          <label className="label">Your offer (GHS, optional)<input className="input" type="number" min={1} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 3000" /></label>
          <label className="label">Message to the producer<textarea className="textarea" maxLength={600} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What's it for? Release plans, budget, questions…" /></label>
          <button className="btn btn-primary btn-lg" disabled={busy || (!amount && message.trim().length < 5)} onClick={send}>{signedIn ? "Send offer" : "Sign in to make an offer"}</button>
          <span className="xs muted">Payment happens on SoundzRoot only after the producer accepts — never pay outside the platform.</span>
        </>
      )}
    </div>
  );
}
