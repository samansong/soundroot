"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ChallengeSummary } from "@/server/modules/challenges";
import { ChallengeCard } from "@/app/challenges/ChallengeCard";
import { api, money, useAsync } from "@/components/ui";

const TIER_ORDER = ["basic", "premium", "unlimited", "exclusive"];
const paidLicences = (b: any): any[] => (b?.licenses ?? []).filter((l: any) => l.tier !== "free").sort((x: any, y: any) => TIER_ORDER.indexOf(x.tier) - TIER_ORDER.indexOf(y.tier));
const LIVE = ["open", "voting", "judging"];

/** Start a beat challenge and follow the ones you're running. */
export function ChallengesTab({ beats }: { beats: any[] }) {
  const router = useRouter();
  const { busy, run } = useAsync();
  const [mine, setMine] = useState<ChallengeSummary[] | null>(null);
  useEffect(() => { void api<ChallengeSummary[]>("/api/v1/producer/challenges").then(setMine).catch(() => setMine([])); }, []);
  const [f, setF] = useState({ beatId: "", title: "", brief: "", extraPrize: "", prizeLicenseVersionId: "", entryDays: 10, votingDays: 5 });
  if (!mine) return <div className="muted">Loading your challenges…</div>;

  const taken = new Set(mine.filter((c) => LIVE.includes(c.status)).map((c) => c.beat.id));
  const available = beats.filter((b) => b.status === "published" && !taken.has(b.id));
  const beat = available.find((b) => b.id === f.beatId);
  const prizes = paidLicences(beat);
  const prize = prizes.find((l) => l.id === f.prizeLicenseVersionId);
  const choose = (id: string) => {
    const b = available.find((x) => x.id === id);
    const first = paidLicences(b)[0];
    setF({ ...f, beatId: id, prizeLicenseVersionId: first?.id ?? "", title: f.title || (b ? `${b.title} challenge` : "") });
  };
  const create = () => run(async () => {
    const r = await api<{ id: string }>("/api/v1/challenges", { method: "POST", json: f });
    router.push(`/challenges/${r.id}`);
  }, "Your challenge is live");

  return (
    <div className="stack xl">
      {mine.length > 0 && <div className="grid cols-2">{mine.map((c) => <ChallengeCard key={c.id} c={c} />)}</div>}
      <div className="card stack" style={{ maxWidth: 720 }}>
        <h3>Start a challenge</h3>
        <p className="text-2 small">Artists download your beat and enter a song. Fans vote on them in pairs, then you pick the winner from the top 10. Entry is free, and only the winner gets a licence to release.</p>
        {available.length === 0 ? (
          <div className="notice info">{beats.some((b) => b.status === "published") ? "All your published beats already have a challenge running." : "Publish a beat first, then you can run a challenge with it."}</div>
        ) : (
          <>
            <label className="label">Beat
              <select className="select" value={f.beatId} onChange={(e) => choose(e.target.value)}>
                <option value="">Choose a beat</option>
                {available.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
              </select>
            </label>
            {beat && prizes.length === 0 && <div className="notice warn small">This beat only has a free licence. Add a paid one so you have something to give the winner.</div>}
            {beat && prizes.length > 0 && (
              <>
                <label className="label">Challenge name<input className="input" maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
                <label className="label">The winner gets
                  <select className="select" value={f.prizeLicenseVersionId} onChange={(e) => setF({ ...f, prizeLicenseVersionId: e.target.value })}>
                    {prizes.map((l) => <option key={l.id} value={l.id}>{l.name}{l.price_mode === "offer" ? "" : ` (worth ${money(l.price_minor)})`}</option>)}
                  </select>
                </label>
                {prize?.tier === "exclusive" && <div className="notice warn small">The winner gets the exclusive, so this beat will leave your store when you pick them.</div>}
                <label className="label">Anything else they win? <span className="hint">Optional. You deliver this yourself.</span><input className="input" maxLength={200} value={f.extraPrize} onChange={(e) => setF({ ...f, extraPrize: e.target.value })} placeholder="e.g. a free two-hour session at our studio" /></label>
                <label className="label">What are you looking for? <span className="hint">Optional</span><textarea className="textarea" maxLength={1000} value={f.brief} onChange={(e) => setF({ ...f, brief: e.target.value })} placeholder="Language, mood, theme…" /></label>
                <div className="field-row">
                  <label className="label">Days to enter<input className="input" type="number" min={3} max={30} value={f.entryDays} onChange={(e) => setF({ ...f, entryDays: Number(e.target.value) })} /></label>
                  <label className="label">Days to vote<input className="input" type="number" min={2} max={14} value={f.votingDays} onChange={(e) => setF({ ...f, votingDays: Number(e.target.value) })} /></label>
                </div>
                <p className="xs muted">Artists who join can download the full beat without the tag. While the challenge runs, the beat stays listed and its exclusive can't be sold. You can cancel until the first song is entered. You and the winner will see each other's email address.</p>
                <button className="btn btn-primary" style={{ justifySelf: "start" }} disabled={busy || !f.prizeLicenseVersionId || f.title.trim().length < 4} onClick={create}>Start challenge</button>
              </>
            )}
          </>
        )}
        <Link href="/challenges" className="small muted">See all challenges</Link>
      </div>
    </div>
  );
}
