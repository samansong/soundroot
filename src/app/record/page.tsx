import { Recorder } from "@/components/recorder/Recorder";

export const metadata = { title: "Try the recorder", description: "Record your voice on a practice beat and hear it mixed, right in your browser." };

/** Practice run on a plain drum loop: no account, nothing uploaded. */
export default function PracticePage() {
  return <Recorder project="practice" challengeId={null} back="/challenges" artist="" entered={false} beat={{ title: "Practice beat", by: "Try the recorder", bpm: 100, hue: 168, artSeed: 42, cover: null }} />;
}
