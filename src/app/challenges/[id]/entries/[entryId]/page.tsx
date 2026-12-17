import Link from "next/link";
import { notFound } from "next/navigation";
import { getActor } from "@/server/session";
import { getEntry } from "@/server/modules/challenges";
import { Artwork, ArtworkSvg } from "@/components/Artwork";
import { Countdown, ShareButton } from "../../../parts";
import { EntryPlayer, EntryTools } from "./EntryClient";

type P = { params: Promise<{ id: string; entryId: string }> };
export async function generateMetadata({ params }: P) {
  try {
    const p = await params;
    const { entry, challenge } = getEntry(null, p.id, p.entryId);
    const title = `${entry.title} by ${entry.artist}`, description = `Entered in “${challenge.title}”, a beat challenge by ${challenge.host.name} on SoundzRoot.`;
    const image = entry.coverUrl ?? challenge.beat.coverUrl;
    return { title, description, metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"), openGraph: { title, description, siteName: "SoundzRoot", ...(image ? { images: [image] } : {}) } };
  } catch { return { title: "Challenge entry" }; }
}

export default async function EntryPage({ params }: P) {
  const p = await params;
  const actor = await getActor();
  let d;
  try { d = getEntry(actor, p.id, p.entryId); } catch { notFound(); }
  const { entry: e, challenge: c } = d;
  return (
    <div className="page stack xl">
      <section className="beat-hero fade-up">
        <div className="backdrop" aria-hidden>{e.coverThumbUrl ? <img src={e.coverThumbUrl} alt="" /> : <ArtworkSvg seed={e.artSeed} hue={e.hue} />}</div>
        <div className="beat-hero-grid">
          <Artwork seed={e.artSeed} hue={e.hue} src={e.coverUrl} alt={`${e.title} cover art`} />
          <div className="stack lg" style={{ minWidth: 0 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <Link href={`/challenges/${c.id}`} className="eyebrow">{c.title}</Link>
              {d.isWinner && <span className="badge ok plain">🏆 Winner</span>}
            </div>
            <h1 style={{ fontSize: "clamp(2.2rem, 5vw, 3.8rem)" }}>{e.title}</h1>
            <span className="text-2"><b style={{ color: "var(--text)" }}>{e.artist}</b> · Prod. by <Link href={`/producers/${c.host.slug}`}>{c.host.name}</Link></span>
            <EntryPlayer entry={e} challengeTitle={c.title} />
            <div className="row wrap">
              <ShareButton path={`/challenges/${c.id}/entries/${e.id}`} title={e.title} text={`Listen to “${e.title}” by ${e.artist} on SoundzRoot`} />
              <EntryTools entryId={e.id} challengeId={c.id} signedIn={d.signedIn} canRemove={d.canRemove} isMine={d.isMine} />
            </div>
          </div>
        </div>
      </section>
      <section className="card row between wrap">
        <div>
          <h3>{c.status === "voting" ? "Voting is open" : c.status === "open" ? "Think you can top this?" : "See the whole challenge"}</h3>
          <p className="text-2 small" style={{ marginTop: 6 }}>
            {c.status === "voting" ? <>Hear the songs in pairs and pick the better one. <Countdown to={c.votingCloseAt} /> left.</>
              : c.status === "open" ? <>Record on the same beat. Free to enter, <Countdown to={c.entriesCloseAt} /> left.</>
              : `${c.counts.entries} ${c.counts.entries === 1 ? "song" : "songs"} on one beat.`}
          </p>
        </div>
        <Link href={`/challenges/${c.id}${c.status === "voting" ? "#vote" : ""}`} className="btn btn-primary">{c.status === "voting" ? "Vote" : c.status === "open" ? "Join the challenge" : "Open challenge"}</Link>
      </section>
    </div>
  );
}
