import Link from "next/link";
import { notFound } from "next/navigation";
import { money } from "@/lib/format";
import { getActor } from "@/server/session";
import { getChallenge } from "@/server/modules/challenges";
import { Artwork, ArtworkSvg } from "@/components/Artwork";
import { STATUS_LABEL } from "../ChallengeCard";
import { Countdown, PlayDisc, ShareButton } from "../parts";
import { ActionPanel, EntryList, PairVote, Phases } from "./ChallengeClient";

type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P) {
  try {
    const c = getChallenge(null, (await params).id);
    const description = `Win the ${c.prize.name} for “${c.beat.title}” by ${c.host.name}${c.extraPrize ? `, plus ${c.extraPrize}` : ""}. Free to enter on SoundzRoot.`;
    return {
      title: c.title, description, metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
      openGraph: { title: c.title, description, siteName: "SoundzRoot", ...(c.beat.coverUrl ? { images: [c.beat.coverUrl] } : {}) },
    };
  } catch { return { title: "Beat challenge" }; }
}

export default async function ChallengePage({ params }: P) {
  const actor = await getActor();
  let c;
  try { c = getChallenge(actor, (await params).id); } catch { notFound(); }
  const [tone, label] = STATUS_LABEL[c.status];
  const closes = c.status === "open" ? c.entriesCloseAt : c.status === "voting" ? c.votingCloseAt : null;
  const winner = c.entries.find((e) => e.id === c.winnerEntryId);
  const b = c.beat;
  return (
    <div className="page stack xl">
      <section className="beat-hero fade-up">
        <div className="backdrop" aria-hidden>{b.coverThumbUrl ? <img src={b.coverThumbUrl} alt="" /> : <ArtworkSvg seed={b.artSeed} hue={b.hue} />}</div>
        <div className="ch-hero">
          <div className="stack lg" style={{ alignContent: "start", minWidth: 0 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <span className={`badge ${tone}`}>{label}</span>
              {closes && <span className="badge neutral plain">Closes in&nbsp;<Countdown to={closes} /></span>}
            </div>
            <h1 style={{ fontSize: "clamp(2.2rem, 5vw, 3.8rem)", overflowWrap: "anywhere" }}>{c.title}</h1>
            <div className="glass ch-beat">
              <Artwork seed={b.artSeed} hue={b.hue} size={64} src={b.coverThumbUrl} alt="" />
              <div className="grow">
                {b.listed ? <Link href={`/beats/${b.id}`} style={{ fontWeight: 800, overflowWrap: "anywhere" }}>{b.title}</Link> : <b>{b.title}</b>}
                <div className="muted small">Beat by <Link href={`/producers/${c.host.slug}`}>{c.host.name}</Link> · {b.genre} · {b.bpm} BPM · {b.key}</div>
              </div>
              {b.previewUrl && <PlayDisc size={46} queue={[]} track={{ id: b.id, title: b.title, subtitle: `${c.host.name} · ${b.genre}`, src: `${b.previewUrl}?play=1`, hue: b.hue, artSeed: b.artSeed, cover: b.coverThumbUrl, waveform: b.waveform, href: `/beats/${b.id}`, kind: "beat" }} />}
            </div>
            <div className="ch-prize">
              <div className="eyebrow">The prize</div>
              <b>{c.prize.name}{c.prize.valueMinor ? <span className="muted"> · worth {money(c.prize.valueMinor)}</span> : null}</b>
              {c.extraPrize && <b>+ {c.extraPrize}</b>}
            </div>
            {c.brief && <p className="text-2" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxWidth: 640 }}>{c.brief}</p>}
            <div className="row wrap">
              <ShareButton path={`/challenges/${c.id}`} title={c.title} text={`“${c.title}” on SoundzRoot`} />
              <span className="muted small">{c.counts.joined} joined · {c.counts.entries} {c.counts.entries === 1 ? "song" : "songs"}{c.counts.votes ? ` · ${c.counts.votes} ${c.counts.votes === 1 ? "vote" : "votes"}` : ""}</span>
            </div>
          </div>
          <ActionPanel c={c} />
        </div>
      </section>

      <Phases c={c} />

      {winner && (
        <section className="card ch-winner">
          <Artwork seed={winner.artSeed} hue={winner.hue} size={120} src={winner.coverThumbUrl} alt="" />
          <div className="stack" style={{ gap: 6, minWidth: 0 }}>
            <div className="eyebrow">Winner</div>
            <h2 style={{ overflowWrap: "anywhere" }}>{winner.title}</h2>
            <span className="text-2">{winner.artist} · {c.decidedBy === "host" ? `chosen by ${c.host.name}` : "the fans' favourite"}</span>
          </div>
        </section>
      )}

      {c.status === "voting" && !c.viewer.isHost && (
        <section id="vote" style={{ scrollMarginTop: 90 }}>
          <div className="section-head"><h2>Vote</h2></div>
          <PairVote c={c} />
        </section>
      )}

      {c.status !== "cancelled" && (
        <section>
          <div className="section-head"><h2>{["judging", "finished"].includes(c.status) ? "How the fans voted" : "The songs"}</h2></div>
          <EntryList c={c} />
        </section>
      )}

      <details className="card flat">
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>Challenge licence and rules</summary>
        <ul className="ch-terms" style={{ marginTop: 14 }}>
          {c.terms.points.map((p) => <li key={p}>{p}</li>)}
          <li>One entry per artist. One vote per pair for each account with a confirmed email, and never on your own song.</li>
          <li>The fans' votes decide the top 10. {c.host.name} picks the winner from those within 7 days, or the fans' favourite wins.</li>
          <li>Entries that break these rules can be removed, and the artist is told why.</li>
        </ul>
      </details>
    </div>
  );
}
