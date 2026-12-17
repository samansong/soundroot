import Link from "next/link";
import type { ChallengeSummary } from "@/server/modules/challenges";
import { Artwork } from "@/components/Artwork";
import { Countdown } from "./parts";

export const STATUS_LABEL = { open: ["info", "Open for entries"], voting: ["warn", "Voting now"], judging: ["plum", "Picking the winner"], finished: ["neutral", "Finished"], cancelled: ["neutral", "Cancelled"] } as const;

export function ChallengeCard({ c }: { c: ChallengeSummary & { winner?: { title: string; artist: string } | null } }) {
  const [tone, label] = STATUS_LABEL[c.status];
  return (
    <Link href={`/challenges/${c.id}`} className="card ch-card">
      <Artwork seed={c.beat.artSeed} hue={c.beat.hue} size={96} src={c.beat.coverThumbUrl} alt="" />
      <div className="stack" style={{ gap: 6, minWidth: 0, alignContent: "start" }}>
        <span className={`badge ${tone}`} style={{ justifySelf: "start" }}>{label}</span>
        <h3 style={{ overflowWrap: "anywhere" }}>{c.title}</h3>
        <span className="muted small">{c.host.name} · {c.beat.genre} · {c.beat.bpm} BPM</span>
        {c.winner
          ? <span className="small">🏆 {c.winner.title} by {c.winner.artist}</span>
          : <span className="small text-2">Win the {c.prize.name}{c.extraPrize ? ` and ${c.extraPrize}` : ""}</span>}
        <span className="small muted">
          {c.counts.entries} {c.counts.entries === 1 ? "song" : "songs"}
          {c.status === "open" && <> · <Countdown to={c.entriesCloseAt} /> left to enter</>}
          {c.status === "voting" && <> · <Countdown to={c.votingCloseAt} /> left to vote</>}
        </span>
      </div>
    </Link>
  );
}
