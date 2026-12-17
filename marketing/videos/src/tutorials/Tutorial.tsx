// Shared frame for screen tutorials (16:9): real app screenshots with a camera that eases in on what matters,
// an animated cursor with click ripples, subtitles, a step chip, voice-over and a quiet music bed.
//
// A tutorial is a list of scenes, one per voice line. Inside a scene, times are seconds from the scene's start:
//   shots:  [[t, shotId], ...]          which screenshot is on screen from time t (quick cross-fade)
//   camera: [[t, {x, y, z}], ...]       zoom z centred on point (x, y) of the 1920×1080 screen
//   cursor: [[t, x, y], ...]            cursor path; clicks: [t, ...] ripple + press at those times
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, body, C, display, Wordmark } from "../brand";

export const TUT_FPS = 30;
const W = 1920, H = 1080;
const GAP = 0.45;

export type Box = { x: number; y: number; w: number; h: number };
export type Focus = { x: number; y: number; z: number };
export type TutScene = {
  vo: string; // file in public/vo, without .mp3
  duration: number; // voice-over length in seconds
  text: string; // subtitle; "|" splits it into parts shown one after another (timed by length)
  min?: number; // minimum scene length in seconds (for steps longer than the line)
  step?: string; // chip in the corner, e.g. "Producers"
  shots?: [number, string][];
  camera?: [number, Focus][];
  cursor?: [number, number, number][];
  clicks?: number[];
  overlay?: React.ReactNode; // drawn over the screen, in screen coordinates (moves with the camera)
  card?: React.ReactNode; // a full-frame card instead of the screen (intro, end)
};

export const sceneSeconds = (s: TutScene, last: boolean) => Math.max(s.min ?? 0, s.duration + GAP) + (last ? 1.4 : 0);
export const tutorialFrames = (scenes: TutScene[]) =>
  scenes.reduce((a, s, i) => a + Math.ceil(sceneSeconds(s, i === scenes.length - 1) * TUT_FPS), 0);

const ease = Easing.bezier(0.45, 0, 0.2, 1);
/** Value along keyframes [[t, v], ...] at time t, eased between neighbours. */
export function along<T>(keys: [number, T][], t: number, mix: (a: T, b: T, p: number) => T): T {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    const [t0, v0] = keys[i - 1];
    if (t <= t1) return mix(v0, v1, ease((t - t0) / Math.max(0.001, t1 - t0)));
  }
  return keys[keys.length - 1][1];
}
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** Centre-and-zoom on a box, e.g. the button about to be clicked. */
export const on = (b: Box, z = 1.6): Focus => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, z });
export const WIDE: Focus = { x: W / 2, y: H / 2, z: 1 };
export const mid = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2];

const Cursor: React.FC<{ x: number; y: number; press: number; scale: number }> = ({ x, y, press, scale }) => (
  <svg width={34} height={40} viewBox="0 0 34 40" style={{ position: "absolute", left: x - 4, top: y - 3, transform: `scale(${scale * (1 - 0.14 * press)})`, transformOrigin: "4px 3px", filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.55))" }}>
    <path d="M4 3 L4 32 L11.5 25 L16.5 36.5 L21.5 34.3 L16.6 23 L27 23 Z" fill="#fff" stroke="#0b1519" strokeWidth="2.2" strokeLinejoin="round" />
  </svg>
);

const Ripple: React.FC<{ x: number; y: number; p: number; scale: number }> = ({ x, y, p, scale }) => (
  <div style={{ position: "absolute", left: x, top: y, width: 0, height: 0 }}>
    <div style={{ position: "absolute", left: -40 * scale, top: -40 * scale, width: 80 * scale, height: 80 * scale, borderRadius: "50%", border: `${4 * scale}px solid ${C.gold}`, opacity: 1 - p, transform: `scale(${0.3 + 1.1 * p})` }} />
  </div>
);

const Screen: React.FC<{ scene: TutScene; dir: string }> = ({ scene, dir }) => {
  const frame = useCurrentFrame();
  const t = frame / TUT_FPS;
  const shots = scene.shots ?? [];
  const cam = along<Focus>(scene.camera ?? [[0, WIDE]], t, (a, b, p) => ({ x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), z: lerp(a.z, b.z, p) }));
  // Keep the screenshot covering the frame while zoomed.
  const tx = Math.min(0, Math.max(W - W * cam.z, W / 2 - cam.x * cam.z));
  const ty = Math.min(0, Math.max(H - H * cam.z, H / 2 - cam.y * cam.z));
  const cur = scene.cursor && along<[number, number]>(scene.cursor.map(([k, x, y]) => [k, [x, y]]), t, (a, b, p) => [lerp(a[0], b[0], p), lerp(a[1], b[1], p)]);
  const press = Math.max(0, ...(scene.clicks ?? []).map((c) => (t >= c - 0.08 && t <= c + 0.16 ? 1 : 0)));
  const k = 1 / Math.sqrt(cam.z); // cursor shrinks a little less than the zoom, so it stays readable
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div style={{ position: "absolute", width: W, height: H, transformOrigin: "0 0", transform: `translate(${tx}px, ${ty}px) scale(${cam.z})` }}>
        {shots.map(([at, id], i) => {
          const end = shots[i + 1]?.[0] ?? Infinity;
          const fadeIn = i === 0 ? 1 : interpolate(t, [at, at + 0.14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          if (t < at || t > end + 0.2) return null;
          return <Img key={i} src={staticFile(`tut/${dir}/${id}.jpg`)} style={{ position: "absolute", inset: 0, width: W, height: H, opacity: fadeIn }} />;
        })}
        {scene.overlay}
        {(scene.clicks ?? []).map((c, i) => t >= c && t < c + 0.6 && cur ? <Ripple key={i} x={cur[0]} y={cur[1]} p={(t - c) / 0.6} scale={k} /> : null)}
        {cur && <Cursor x={cur[0]} y={cur[1]} press={press} scale={k * 1.15} />}
      </div>
    </AbsoluteFill>
  );
};

const Subtitle: React.FC<{ text: string; frames: number; speech: number }> = ({ text: full, frames, speech }) => {
  const frame = useCurrentFrame();
  const o = interpolate(frame, [2, 10, frames - 8, frames - 2], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // Show each part for a share of the spoken line proportional to its length.
  const parts = full.split("|").map((x) => x.trim());
  const total = parts.reduce((a, x) => a + x.length, 0);
  let acc = 0, text = parts[0];
  for (const x of parts) { if (frame / TUT_FPS >= (acc / total) * speech) text = x; acc += x.length; }
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 46, display: "flex", justifyContent: "center", opacity: o }}>
      <div style={{ maxWidth: 1500, padding: "16px 30px", borderRadius: 18, background: "rgba(7,13,16,0.86)", border: `1.5px solid ${C.line}`, fontFamily: body, fontWeight: 700, fontSize: 36, lineHeight: 1.3, color: C.text, textAlign: "center", boxShadow: "0 18px 50px -12px rgba(0,0,0,0.7)" }}>
        {text}
      </div>
    </div>
  );
};

const StepChip: React.FC<{ label: string }> = ({ label }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", top: 34, right: 40, opacity: p, translate: `${30 * (1 - p)}px 0`, padding: "12px 24px", borderRadius: 999, background: `linear-gradient(135deg, ${C.gold2}, ${C.gold})`, color: "#1b1305", fontFamily: display, fontWeight: 800, fontSize: 30, boxShadow: `0 14px 40px -10px ${C.gold}99` }}>
      {label}
    </div>
  );
};

/** `dir` is the folder of screenshots under public/tut. */
export const Tutorial: React.FC<{ scenes: TutScene[]; dir: string; music?: string }> = ({ scenes, dir, music = "music/bed.mp3" }) => {
  const { durationInFrames } = useVideoConfig();
  let at = 0;
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <Background hue="teal" />
      <Audio src={staticFile(music)} loop volume={(f) => interpolate(f, [0, 15, durationInFrames - 45, durationInFrames], [0, 0.07, 0.07, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
      {scenes.map((s, i) => {
        const frames = Math.ceil(sceneSeconds(s, i === scenes.length - 1) * TUT_FPS);
        const from = at;
        at += frames;
        return (
          <Sequence key={i} from={from} durationInFrames={frames} name={`${i + 1} · ${s.vo}`}>
            <Audio src={staticFile(`vo/${s.vo}.mp3`)} />
            {s.card ?? <Screen scene={s} dir={dir} />}
            {s.step && <StepChip label={s.step} />}
            {!s.card && <Subtitle text={s.text} frames={frames} speech={s.duration} />}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};


/** Gold outline that draws attention to part of the screen. */
export const Highlight: React.FC<{ b: Box; pad?: number }> = ({ b, pad = 10 }) => (
  <div style={{ position: "absolute", left: b.x - pad, top: b.y - pad, width: b.w + pad * 2, height: b.h + pad * 2, borderRadius: 16, border: `3px solid ${C.gold}`, boxShadow: `0 0 0 9999px rgba(4,8,10,0.38), 0 0 30px ${C.gold}88` }} />
);
export const Note: React.FC<{ x: number; y: number; children: React.ReactNode }> = ({ x, y, children }) => (
  <div style={{ position: "absolute", left: x, top: y, padding: "10px 18px", borderRadius: 14, background: C.gold, color: "#1b1305", fontFamily: body, fontWeight: 800, fontSize: 22, whiteSpace: "nowrap", boxShadow: "0 12px 30px -8px rgba(0,0,0,0.6)" }}>{children}</div>
);

/** Title card for the start of a tutorial. */
export const TitleCard: React.FC<{ kicker: string; title: string; sub: string }> = ({ kicker, title, sub }) => {
  const frame = useCurrentFrame();
  const p = (a: number, b: number) => interpolate(frame / TUT_FPS, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 34, padding: 120 }}>
      <div style={{ opacity: p(0, 0.6), scale: String(0.85 + 0.15 * p(0, 0.6)) }}><Wordmark size={56} /></div>
      <div style={{ opacity: p(0.3, 0.9), fontFamily: body, fontWeight: 800, fontSize: 30, letterSpacing: 6, textTransform: "uppercase", color: C.gold }}>{kicker}</div>
      <div style={{ opacity: p(0.45, 1.1), translate: `0 ${30 * (1 - p(0.45, 1.1))}px`, fontFamily: display, fontWeight: 800, fontSize: 118, lineHeight: 1, letterSpacing: -3, color: C.text, textAlign: "center" }}>{title}</div>
      <div style={{ opacity: p(0.8, 1.5), fontFamily: body, fontWeight: 600, fontSize: 42, color: C.text2, textAlign: "center", maxWidth: 1300 }}>{sub}</div>
    </AbsoluteFill>
  );
};

/** End card: wordmark, line, site. */
export const TutorialEnd: React.FC<{ line: string; cta: string }> = ({ line, cta }) => {
  const frame = useCurrentFrame();
  const p = (a: number, b: number) => interpolate(frame / TUT_FPS, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 46 }}>
      <div style={{ opacity: p(0, 0.6) }}><Wordmark size={64} /></div>
      <div style={{ opacity: p(0.3, 1), translate: `0 ${30 * (1 - p(0.3, 1))}px`, fontFamily: display, fontWeight: 800, fontSize: 96, lineHeight: 1.04, letterSpacing: -2, color: C.text, textAlign: "center", maxWidth: 1500 }}>{line}</div>
      <div style={{ opacity: p(0.7, 1.4), display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
        <div style={{ padding: "22px 50px", borderRadius: 999, background: `linear-gradient(135deg, ${C.gold2}, ${C.gold} 55%, #e79a36)`, color: "#1b1305", fontFamily: display, fontWeight: 800, fontSize: 54, boxShadow: `0 20px 60px -10px ${C.gold}88` }}>soundzroot.com</div>
        <div style={{ fontFamily: body, fontWeight: 700, fontSize: 36, color: C.text2 }}>{cta}</div>
      </div>
    </AbsoluteFill>
  );
};
