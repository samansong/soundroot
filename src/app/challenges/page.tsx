import Link from "next/link";
import { getActor } from "@/server/session";
import { listChallenges } from "@/server/modules/challenges";
import { IconMic } from "@/components/icons";
import { ChallengeCard } from "./ChallengeCard";

export const metadata = { title: "Beat challenges", description: "Record on a beat, let the fans vote, and win a full licence." };

export default async function ChallengesPage() {
  const actor = await getActor();
  const list = listChallenges();
  const groups = [
    { title: "Vote now", items: list.filter((c) => c.status === "voting") },
    { title: "Open for entries", items: list.filter((c) => c.status === "open") },
    { title: "Picking the winner", items: list.filter((c) => c.status === "judging") },
    { title: "Past winners", items: list.filter((c) => c.status === "finished") },
  ].filter((g) => g.items.length);
  const producer = actor?.roles.includes("beatmaker");
  return (
    <div className="page stack xl">
      <header className="row between wrap" style={{ alignItems: "end" }}>
        <div>
          <div className="eyebrow">Beat challenges</div>
          <h1 style={{ marginTop: 10 }}>One beat. Every voice.</h1>
          <p className="text-2" style={{ marginTop: 10, maxWidth: 620 }}>Record your song on the beat, right here or in your own studio, and enter for free. No account needed to try it. Fans vote, the producer picks, and the winner gets the licence.</p>
          <Link href="/record" className="btn btn-sm" style={{ marginTop: 16 }}><IconMic />Try the recorder</Link>
        </div>
        {producer && <Link href="/producer?tab=challenges" className="btn btn-primary">Start a challenge</Link>}
      </header>
      {groups.map((g) => (
        <section key={g.title}>
          <div className="section-head"><h2>{g.title}</h2></div>
          <div className="grid cols-2">{g.items.map((c) => <ChallengeCard key={c.id} c={c} />)}</div>
        </section>
      ))}
      {groups.length === 0 && (
        <div className="empty stack" style={{ justifyItems: "center" }}>
          <span>No challenges are running right now.</span>
          <Link href={producer ? "/producer?tab=challenges" : "/beats"} className="btn btn-sm">{producer ? "Start the first one" : "Explore beats"}</Link>
        </div>
      )}
    </div>
  );
}
