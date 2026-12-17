"use client";
import { useEffect, useState } from "react";
import { IconPause, IconPlay, IconShare } from "@/components/icons";
import { player, usePlayer, type Track } from "@/components/player-store";
import { useToast } from "@/components/ui";

/** Always Accra time and one format, so the server and the browser print the same text. */
export const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Accra" }).format(new Date(iso));

/** "3 days 4 hours", counting down. Empty on the server, where "now" would differ from the browser's. */
export function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (now === null) return <span>{day(to)}</span>;
  const s = Math.max(0, Math.floor((Date.parse(to) - now) / 1000));
  const n = (v: number, u: string) => `${v} ${u}${v === 1 ? "" : "s"}`;
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return <span title={day(to)}>{s === 0 ? "closing now" : d ? `${n(d, "day")} ${n(h, "hour")}` : h ? `${n(h, "hour")} ${n(m, "min")}` : `${m}:${String(s % 60).padStart(2, "0")}`}</span>;
}

type EntryLite = { id: string; challengeId: string; title: string; artist: string; hue: number; artSeed: number; coverThumbUrl: string | null; waveform: number[] | null };
export const entryTrack = (e: EntryLite, challenge: string): Track => ({
  id: `entry:${e.id}`, title: e.title, subtitle: `${e.artist} · ${challenge}`, src: `/api/v1/challenge-entries/${e.id}/audio`,
  hue: e.hue, artSeed: e.artSeed, cover: e.coverThumbUrl, waveform: e.waveform, href: `/challenges/${e.challengeId}/entries/${e.id}`, kind: "song",
});

export function PlayDisc({ track, queue, size = 34 }: { track: Track; queue?: Track[]; size?: number }) {
  const playing = usePlayer((s) => s.playing && s.track?.id === track.id);
  return (
    <button className="play-disc" style={{ width: size, height: size, border: "none", cursor: "pointer" }} onClick={() => player.toggle(track, queue)} aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`}>
      {playing ? <IconPause /> : <IconPlay />}
    </button>
  );
}

/** Phone share sheet (WhatsApp, TikTok…) where there is one; otherwise copies the link. */
export function ShareButton({ path, title, text, primary }: { path: string; title: string; text: string; primary?: boolean }) {
  const toast = useToast();
  const share = async () => {
    const url = `${location.origin}${path}`;
    if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) { try { await navigator.share({ title, text, url }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(url); toast("Link copied", "ok"); } catch { window.prompt("Copy this link", url); }
  };
  return <button className={`btn ${primary ? "btn-primary" : "btn-sm"}`} onClick={share}><IconShare />Share</button>;
}
