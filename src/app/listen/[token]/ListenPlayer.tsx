"use client";
import { useState } from "react";
import { IconPause, IconPlay } from "@/components/icons";
import { player, usePlayer, type Track } from "@/components/player-store";
import { api, useAsync } from "@/components/ui";
import { fmtTime, Spectrum, Waveform } from "@/components/visuals";

type Share = { projectTitle: string; studioName: string; label: string; versionNumber: number; hue: number; durationMs: number | null; waveform: number[] | null; streamUrl: string; allowFeedback: boolean };

/** Listen-only player for a share link, with optional guest feedback. */
export function ListenPlayer({ token, share }: { token: string; share: Share }) {
  const track: Track = { id: `share:${token}`, title: `${share.projectTitle} — v${share.versionNumber}`, subtitle: `${share.studioName} · shared mix`, src: share.streamUrl, hue: share.hue, artSeed: share.hue * 13 + share.versionNumber, waveform: share.waveform, kind: "version" };
  const current = usePlayer((s) => s.track?.id === track.id);
  const playing = usePlayer((s) => s.playing && s.track?.id === track.id);
  const time = usePlayer((s) => (current ? s.time : 0));
  const duration = usePlayer((s) => (current ? s.duration : 0)) || (share.durationMs ?? 0) / 1000;
  const [f, setF] = useState({ name: "", body: "", pin: true });
  const [sent, setSent] = useState(0);
  const { busy, run } = useAsync();
  const seek = (fr: number) => { if (!current) player.play(track); setTimeout(() => player.seek(fr * duration), current ? 0 : 250); };
  return (
    <div className="stack lg" onContextMenu={(e) => (e.target as HTMLElement).closest(".listen-card") && e.preventDefault()}>
      <div>
        <div className="eyebrow">Shared mix · {share.studioName}</div>
        <h1 style={{ marginTop: 10, overflowWrap: "anywhere" }}>{share.projectTitle}</h1>
        <div className="muted small" style={{ marginTop: 6 }}>{share.label !== share.projectTitle ? `${share.label} · ` : ""}Version {share.versionNumber} · listen only</div>
      </div>
      <div className="card stack listen-card" style={{ gap: 16, background: `linear-gradient(160deg, hsl(${share.hue} 50% 18% / .55), rgba(12,24,28,.75))` }}>
        <div className="row between">
          <button className="pb-play" style={{ width: 60, height: 60, flex: "none" }} onClick={() => player.toggle(track)} aria-label={playing ? "Pause" : "Play"}>{playing ? <IconPause /> : <IconPlay style={{ marginLeft: 3 }} />}</button>
          <Spectrum hue={share.hue} bars={14} />
        </div>
        <Waveform peaks={share.waveform} progress={duration ? time / duration : 0} duration={duration} height={96} hue={share.hue} active={current} onSeek={seek} label="Seek in shared mix" />
        <div className="row between xs muted"><span className="mono">{fmtTime(time)} / {fmtTime(duration)}</span><span>Streaming only · shared privately with you</span></div>
      </div>
      {share.allowFeedback && (
        <div className="card stack">
          <h3>Leave feedback</h3>
          <p className="muted small">Your note goes straight to the artist and the studio.</p>
          <label className="label">Your name<input className="input" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Kwame (manager)" /></label>
          <label className="label">Feedback<textarea className="textarea" maxLength={1000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder={f.pin ? `At ${fmtTime(time)}…` : "What do you think?"} /></label>
          <div className="row wrap between">
            <label className="check"><input type="checkbox" checked={f.pin} onChange={(e) => setF({ ...f, pin: e.target.checked })} />Pin to <span className="ts" style={{ marginLeft: 4 }}>{fmtTime(time)}</span></label>
            <button className="btn btn-primary" disabled={busy || !f.name.trim() || f.body.trim().length < 2} onClick={() => run(async () => {
              await api(`/api/v1/listen/${token}/feedback`, { method: "POST", json: { name: f.name, body: f.body, timestampMs: f.pin ? Math.round(time * 1000) : null } });
              setF({ ...f, body: "" }); setSent((n) => n + 1);
            }, "Thanks — your feedback was sent")}>Send feedback</button>
          </div>
          {sent > 0 && <span className="xs teal">Sent {sent} note{sent === 1 ? "" : "s"} — keep listening and add more anytime.</span>}
        </div>
      )}
    </div>
  );
}
