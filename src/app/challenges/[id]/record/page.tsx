import { notFound, redirect } from "next/navigation";
import { Recorder } from "@/components/recorder/Recorder";
import { getChallenge } from "@/server/modules/challenges";
import { getActor } from "@/server/session";

export const metadata = { title: "Record on the beat" };

export default async function RecordPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor(), { id } = await params;
  let c;
  try { c = getChallenge(actor, id); } catch { notFound(); }
  const v = c.viewer;
  // Only artists who accepted the challenge licence get the untagged beat.
  if (!actor || !v.joined || c.status !== "open" || v.entry?.removed) redirect(`/challenges/${id}`);
  return (
    <Recorder
      project={`${id}:${actor.id}`} challengeId={id} back={`/challenges/${id}`} artist={v.entry?.artist ?? v.name} entered={!!v.entry}
      beat={{ title: c.beat.title, by: `Beat by ${c.host.name}`, bpm: c.beat.bpm, hue: c.beat.hue, artSeed: c.beat.artSeed, cover: c.beat.coverThumbUrl }}
    />
  );
}
