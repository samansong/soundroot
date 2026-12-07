// SoundzRoot brand kit for videos: colours, fonts and shared building blocks.
import { loadFont as loadDisplay } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadBody } from "@remotion/google-fonts/Manrope";
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import voiceover from "./voiceover.json";

export const display = loadDisplay("normal", { weights: ["600", "700", "800"], subsets: ["latin"] }).fontFamily;
export const body = loadBody("normal", { weights: ["500", "600", "700", "800"], subsets: ["latin"] }).fontFamily;

export const C = {
  ink: "#070d10", ink1: "#0b1519", ink2: "#102026", ink3: "#162b32",
  text: "#eef4f2", text2: "#b4c6c2", muted: "#7f9894", line: "rgba(190,230,220,0.14)",
  gold: "#f2b84b", gold2: "#ffd27a", teal: "#3fd1b3", teal2: "#7fe6d0", plum: "#9b7bf0", rose: "#f0688b", clay: "#e7774f", ok: "#4fd39a",
};

export type VoKey = keyof typeof voiceover;
export const vo = (k: VoKey) => voiceover[k] as { duration: number; words: { text: string; start: number; end: number }[] };

const ease = Easing.bezier(0.16, 1, 0.3, 1);
/** 0→1 progress between two times (seconds) in the current scene, eased. */
export const useP = (from: number, to: number, easing = ease) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return interpolate(frame / fps, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing });
};
export const useT = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};

/** Night-studio background: ink gradient, drifting gold/teal/plum glows, faint kente grid. */
export const Background: React.FC<{ hue?: "gold" | "teal" | "plum" }> = ({ hue = "teal" }) => {
  const t = useT();
  const a = hue === "gold" ? C.gold : hue === "plum" ? C.plum : C.teal;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 80% at 50% 0%, ${C.ink2} 0%, ${C.ink} 60%)` }}>
      <AbsoluteFill style={{ background: `radial-gradient(40% 30% at ${30 + Math.sin(t * 0.6) * 10}% ${25 + Math.cos(t * 0.5) * 6}%, ${a}44, transparent 70%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(45% 30% at ${70 + Math.cos(t * 0.4) * 10}% ${75 + Math.sin(t * 0.7) * 6}%, ${C.plum}33, transparent 70%)` }} />
      <AbsoluteFill style={{ opacity: 0.05, background: `repeating-linear-gradient(90deg, transparent 0 92px, ${C.gold} 92px 96px, transparent 96px 116px, ${C.teal} 116px 118px, transparent 118px 192px), repeating-linear-gradient(0deg, transparent 0 92px, ${C.gold} 92px 94px, transparent 94px 192px)` }} />
    </AbsoluteFill>
  );
};

/** Frosted glass panel. */
export const Glass: React.FC<{ style?: React.CSSProperties; children?: React.ReactNode }> = ({ style, children }) => (
  <div style={{
    background: "linear-gradient(135deg, rgba(255,255,255,0.13), rgba(255,255,255,0.04))", border: "2px solid rgba(255,255,255,0.16)",
    boxShadow: "inset 0 2px 0 rgba(255,255,255,0.22), 0 40px 90px -30px rgba(0,0,0,0.8)", borderRadius: 40, backdropFilter: "blur(20px)", ...style,
  }}>{children}</div>
);

/** Official SoundzRoot mark (same geometry as the app's Logo): gold→teal ring around six equaliser bars. */
export const MARK_BARS = [4, 8, 11, 7, 9, 3];
/** Deeper gold/teal for the mark on light backgrounds (the bright pair washes out on white). */
export const ON_LIGHT = { gold: "#d08a12", gold2: "#e0a52e", teal: "#12927a" };
export const Mark: React.FC<{ size?: number; animate?: boolean; mono?: string; t?: number; light?: boolean }> = ({ size = 90, animate = false, mono, t = 0, light = false }) => {
  const k = light ? ON_LIGHT : C;
  const id = React.useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" style={{ display: "block", flex: "none" }}>
      <defs><linearGradient id={`g${id}`} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor={k.gold2} /><stop offset="1" stopColor={k.teal} /></linearGradient></defs>
      <circle cx="16" cy="16" r="15" fill="none" stroke={mono ?? `url(#g${id})`} strokeWidth="2" />
      {MARK_BARS.map((h0, i) => {
        const h = animate ? h0 * (0.8 + 0.2 * Math.sin(t * 6 + i * 1.3)) : h0;
        return <rect key={i} x={5 + i * 4} y={16 - h} width="2" height={h * 2} rx="1" fill={mono ?? (i % 2 ? k.teal : k.gold)} />;
      })}
    </svg>
  );
};

/** Animated mark for videos. */
export const LogoMark: React.FC<{ size?: number; animate?: boolean }> = ({ size = 90, animate = true }) => {
  const t = useT();
  return <Mark size={size} animate={animate} t={t} />;
};

export const Wordmark: React.FC<{ size?: number }> = ({ size = 64 }) => (
  <div style={{ display: "flex", alignItems: "center", gap: size * 0.35 }}>
    <LogoMark size={size * 1.25} />
    <div style={{ fontFamily: display, fontWeight: 800, fontSize: size, letterSpacing: size * 0.14, color: C.gold }}>SOUNDZROOT</div>
  </div>
);

/** Word-synced captions from the voiceover's timings: 3–4 words at a time, current word in gold. */
export const Captions: React.FC<{ voKey: VoKey; y?: number }> = ({ voKey, y = 1330 }) => {
  const t = useT();
  const words = vo(voKey).words.filter((w) => !/[[\]]/.test(w.text) && w.text.trim());
  const chunks: typeof words[] = [];
  let cur: typeof words = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length >= 4 || /[.,!?—]$/.test(w.text)) { chunks.push(cur); cur = []; }
  }
  if (cur.length) chunks.push(cur);
  const idx = chunks.findIndex((c, i) => t < (chunks[i + 1]?.[0].start ?? 999));
  const chunk = chunks[Math.max(0, idx)];
  if (!chunk || t < chunk[0].start - 0.1) return null;
  return (
    <div style={{ position: "absolute", left: 80, right: 80, top: y, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "10px 20px" }}>
      {chunk.map((w, i) => {
        const on = t >= w.start - 0.03;
        const active = on && t < (chunk[i + 1]?.start ?? w.end + 0.25);
        return (
          <span key={i} style={{
            fontFamily: display, fontWeight: 800, fontSize: 64, lineHeight: 1.12, color: active ? C.gold2 : C.text,
            opacity: on ? 1 : 0.28, textShadow: "0 6px 30px rgba(0,0,0,0.75)", scale: active ? "1.06" : "1",
          }}>{w.text}</span>
        );
      })}
    </div>
  );
};

/** Small uppercase label above a headline. */
export const Eyebrow: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color = C.gold }) => (
  <div style={{ fontFamily: body, fontWeight: 800, fontSize: 34, letterSpacing: 8, textTransform: "uppercase", color }}>{children}</div>
);

/** A phone frame for UI moments. */
export const Phone: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div style={{ width: 760, height: 1080, borderRadius: 90, padding: 22, background: "linear-gradient(160deg, #26343a, #0b1114)", boxShadow: "0 60px 140px -40px rgba(0,0,0,0.9), inset 0 2px 0 rgba(255,255,255,0.12)", ...style }}>
    <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 70, overflow: "hidden", background: `linear-gradient(180deg, ${C.ink2}, ${C.ink})` }}>
      <div style={{ position: "absolute", top: 18, left: "50%", translate: "-50% 0", width: 150, height: 34, borderRadius: 20, background: "#000", zIndex: 5 }} />
      {children}
    </div>
  </div>
);

/** Photo with slow Ken-Burns zoom. */
export const Photo: React.FC<{ src: string; style?: React.CSSProperties; zoom?: [number, number]; position?: string }> = ({ src, style, zoom = [1.05, 1.15], position = "center" }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ overflow: "hidden", ...style }}>
      <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: position, scale: String(interpolate(frame, [0, durationInFrames], zoom)) }} />
    </div>
  );
};

/** Animated waveform bars; `progress` 0–1 tints played bars. */
export const Wave: React.FC<{ bars?: number; height?: number; progress?: number; color?: string; seed?: number; cut?: number }> = ({ bars = 60, height = 140, progress = 0, color = C.teal, seed = 3, cut }) => {
  const t = useT();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5, height }}>
      {Array.from({ length: bars }).map((_, i) => {
        const base = 0.25 + 0.75 * Math.abs(Math.sin(i * 0.55 + seed) * Math.cos(i * 0.21 + seed * 2));
        const live = base * (0.85 + 0.15 * Math.sin(t * 8 + i));
        const past = cut !== undefined && i / bars > cut;
        return <div key={i} style={{ flex: 1, height: height * live, borderRadius: 6, background: past ? "rgba(255,255,255,0.08)" : i / bars < progress ? color : "rgba(238,244,242,0.32)" }} />;
      })}
    </div>
  );
};

/** Check badge. */
export const Check: React.FC<{ size?: number; color?: string }> = ({ size = 64, color = C.ok }) => (
  <div style={{ width: size, height: size, borderRadius: size, background: color, display: "grid", placeItems: "center", color: "#04211b", fontSize: size * 0.6, fontWeight: 900, fontFamily: body }}>✓</div>
);

/** Closing card: logo, tagline, URL pill. */
export const EndCard: React.FC<{ line: string; cta: string; start?: number }> = ({ line, cta, start = 0 }) => {
  const p1 = useP(start, start + 0.7);
  const p2 = useP(start + 0.4, start + 1.1);
  const p3 = useP(start + 0.8, start + 1.5);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 60, padding: 80 }}>
      <div style={{ opacity: p1, scale: String(0.8 + 0.2 * p1) }}><Wordmark size={70} /></div>
      <div style={{ opacity: p2, translate: `0 ${40 * (1 - p2)}px`, fontFamily: display, fontWeight: 800, fontSize: 96, lineHeight: 1.02, letterSpacing: -2, color: C.text, textAlign: "center" }}>{line}</div>
      <div style={{ opacity: p3, scale: String(0.9 + 0.1 * p3), display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
        <div style={{ padding: "28px 56px", borderRadius: 999, background: `linear-gradient(135deg, ${C.gold2}, ${C.gold} 55%, #e79a36)`, color: "#1b1305", fontFamily: display, fontWeight: 800, fontSize: 64, boxShadow: `0 20px 60px -10px ${C.gold}88` }}>soundzroot.com</div>
        <div style={{ fontFamily: body, fontWeight: 700, fontSize: 44, color: C.text2 }}>{cta}</div>
      </div>
    </AbsoluteFill>
  );
};

/** Eyebrow + big headline at the top of a scene, fading up on entry. */
export const Headline: React.FC<{ eyebrow?: string; children: React.ReactNode; color?: string; top?: number }> = ({ eyebrow, children, color = C.gold, top = 170 }) => {
  const p = useP(0, 0.6);
  return (
    <div style={{ position: "absolute", top, left: 80, right: 80, opacity: p, translate: `0 ${30 * (1 - p)}px` }}>
      {eyebrow && <Eyebrow color={color}>{eyebrow}</Eyebrow>}
      <div style={{ marginTop: 18, fontFamily: display, fontWeight: 800, fontSize: 100, lineHeight: 1, letterSpacing: -3, color: C.text }}>{children}</div>
    </div>
  );
};

/** Progress 0→1 for a staggered item that starts at `at` seconds. */
export const stagger = (t: number, at: number, dur = 0.4) => Math.min(1, Math.max(0, (t - at) / dur));

/** Rounded pill label. */
export const Pill: React.FC<{ children: React.ReactNode; color?: string; bg?: string; size?: number; style?: React.CSSProperties }> = ({ children, color = C.teal2, bg = "rgba(63,209,179,0.14)", size = 30, style }) => (
  <span style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: `${size * 0.35}px ${size * 0.75}px`, borderRadius: 999, background: bg, color, fontFamily: body, fontWeight: 800, fontSize: size, ...style }}>{children}</span>
);
