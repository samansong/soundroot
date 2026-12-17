"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconFlag, IconPause, IconPlay, IconTrash } from "@/components/icons";
import { player, usePlayer } from "@/components/player-store";
import { api, Modal, useAsync } from "@/components/ui";
import { fmtTime, Waveform } from "@/components/visuals";
import { entryTrack } from "../../../parts";

type Entry = Parameters<typeof entryTrack>[0] & { durationMs: number | null };

export function EntryPlayer({ entry, challengeTitle }: { entry: Entry; challengeTitle: string }) {
  const track = entryTrack(entry, challengeTitle);
  const current = usePlayer((s) => s.track?.id === track.id);
  const playing = usePlayer((s) => s.playing && s.track?.id === track.id);
  const time = usePlayer((s) => (s.track?.id === track.id ? s.time : 0));
  const dur = (entry.durationMs ?? 0) / 1000;
  return (
    <div className="glass" style={{ padding: 16, display: "grid", gap: 10 }}>
      <div className="row" style={{ gap: 14 }}>
        <button className="pb-play" style={{ width: 56, height: 56, flex: "none" }} onClick={() => player.toggle(track, [])} aria-label={playing ? "Pause" : "Play"}>{playing ? <IconPause /> : <IconPlay style={{ marginLeft: 3 }} />}</button>
        <div className="grow"><Waveform peaks={entry.waveform} progress={dur ? time / dur : 0} duration={dur} height={64} hue={entry.hue} active={current} onSeek={(f) => (current ? player.seek(f * dur) : player.play(track, []))} label={`Seek in ${entry.title}`} /></div>
      </div>
      <span className="xs muted">{fmtTime(time)} / {fmtTime(dur)}</span>
    </div>
  );
}

export function EntryTools({ entryId, challengeId, signedIn, canRemove, isMine }: { entryId: string; challengeId: string; signedIn: boolean; canRemove: boolean; isMine: boolean }) {
  const router = useRouter();
  const { busy, run } = useAsync();
  const [mode, setMode] = useState<"report" | "remove" | null>(null);
  const [reason, setReason] = useState("");
  const send = () => run(async () => {
    await api(`/api/v1/challenge-entries/${entryId}`, { method: "POST", json: { action: mode, reason } });
    const removed = mode === "remove";
    setMode(null); setReason("");
    if (removed) { router.push(`/challenges/${challengeId}`); router.refresh(); }
  }, mode === "remove" ? "Entry removed" : "Report sent to our moderators");
  return (
    <>
      {!isMine && <button className="btn btn-ghost btn-sm" onClick={() => (signedIn ? setMode("report") : router.push(`/login?next=/challenges/${challengeId}/entries/${entryId}`))}><IconFlag />Report</button>}
      {canRemove && <button className="btn btn-ghost btn-sm" onClick={() => setMode("remove")}><IconTrash />Remove entry</button>}
      <Modal open={!!mode} onClose={() => setMode(null)} title={mode === "remove" ? "Remove this entry" : "Report this entry"}>
        <div className="stack">
          <p className="muted small">{mode === "remove" ? "The song leaves the challenge for good. The artist will see your reason." : "Tell us what's wrong, for example a stolen vocal, an uncleared sample or abusive lyrics."}</p>
          <textarea className="textarea" maxLength={mode === "remove" ? 300 : 1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason…" />
          <button className={`btn ${mode === "remove" ? "btn-danger" : "btn-primary"}`} disabled={busy || reason.trim().length < 10} onClick={send}>{mode === "remove" ? "Remove entry" : "Send report"}</button>
        </div>
      </Modal>
    </>
  );
}
