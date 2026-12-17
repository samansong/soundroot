// Tutorial frame for things people do on a phone (16:9): a big phone with real app screenshots on the right, and the
// step, a headline and the spoken line on the left. Same timing rules as Tutorial.tsx, but positions are phone pixels.
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, body, C, display } from "../brand";
import { along, lerp, sceneSeconds, TUT_FPS, type Box } from "./Tutorial";

const PW = 390, PH = 844; // the phone's own size
const FULL = 1.15; // scale at which the whole phone fits
const CX = 1400; // middle of the phone on the 1920-wide frame
const EDGE = 46;

export type PhoneScene = {
  vo: string;
  duration: number;
  text: string; // "|" splits it into parts shown one after another
  min?: number;
  part?: number; // which of `parts` this scene belongs to
  title?: string;
  shots?: [number, string][];
  /** Looks at height y of the phone's screen, at scale z (about 1.15 shows all of it). */
  look?: [number, { y: number; z: number }][];
  taps?: [number, number, number][]; // [time, x, y]
  mark?: { from: number; to?: number; box: Box };
  card?: React.ReactNode;
};
export const WHOLE = { y: PH / 2, z: FULL };
export const at = (b: Box, z = 1.95) => ({ y: b.y + b.h / 2, z });
export const tap = (t: number, b: Box): [number, number, number] => [t, b.x + b.w / 2, b.y + b.h / 2];
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const Device: React.FC<{ scene: PhoneScene; dir: string }> = ({ scene, dir }) => {
  const t = useCurrentFrame() / TUT_FPS;
  const { y, z } = along(scene.look ?? [[0, WHOLE]], t, (a, b, p) => ({ y: lerp(a.y, b.y, p), z: lerp(a.z, b.z, p) }));
  const h = PH * z;
  const top = h <= 1080 - EDGE * 2 ? (1080 - h) / 2 : Math.min(EDGE, Math.max(1080 - EDGE - h, 540 - y * z));
  const shots = scene.shots ?? [], bezel = 9 * z, round = 34 * z;
  const m = scene.mark;
  const mo = m ? interpolate(t, [m.from, m.from + 0.3, m.to ?? 999, (m.to ?? 999) + 0.3], [0, 1, 1, 0], clamp) : 0;
  return (
    <div style={{ position: "absolute", left: CX - (PW * z) / 2 - bezel, top: top - bezel, width: PW * z + bezel * 2, height: h + bezel * 2, borderRadius: round + bezel, background: "linear-gradient(160deg, #35474e, #0b1114)", boxShadow: "0 50px 130px -30px rgba(0,0,0,0.95), inset 0 2px 0 rgba(255,255,255,0.18)" }}>
      <div style={{ position: "absolute", left: bezel, top: bezel, width: PW * z, height: h, borderRadius: round, overflow: "hidden", background: C.ink }}>
        <div style={{ position: "absolute", width: PW, height: PH, transformOrigin: "0 0", transform: `scale(${z})` }}>
          {shots.map(([s, id], i) => {
            const end = shots[i + 1]?.[0] ?? Infinity;
            if (t < s || t > end + 0.2) return null;
            return <Img key={i} src={staticFile(`tut/${dir}/${id}.jpg`)} style={{ position: "absolute", inset: 0, width: PW, height: PH, opacity: i === 0 ? 1 : interpolate(t, [s, s + 0.12], [0, 1], clamp) }} />;
          })}
          {m && <div style={{ position: "absolute", left: m.box.x - 6, top: m.box.y - 6, width: m.box.w + 12, height: m.box.h + 12, borderRadius: 12, border: `2.5px solid ${C.gold}`, boxShadow: `0 0 18px ${C.gold}88`, opacity: mo }} />}
          {(scene.taps ?? []).map(([k, x, ty], i) => {
            if (t < k - 0.5 || t > k + 0.6) return null;
            const near = interpolate(t, [k - 0.5, k - 0.05], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
            const p = interpolate(t, [k, k + 0.6], [0, 1], clamp);
            return (
              <React.Fragment key={i}>
                <div style={{ position: "absolute", left: x - 21, top: ty - 21, width: 42, height: 42, borderRadius: "50%", background: "rgba(255,255,255,0.55)", border: "2px solid #fff", boxShadow: "0 4px 14px rgba(0,0,0,0.5)", opacity: near * (1 - p), transform: `scale(${t < k ? 1.5 - 0.5 * near : 0.85})` }} />
                {t >= k && <div style={{ position: "absolute", left: x - 34, top: ty - 34, width: 68, height: 68, borderRadius: "50%", border: `3px solid ${C.gold}`, opacity: 1 - p, transform: `scale(${0.5 + p})` }} />}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const Side: React.FC<{ scene: PhoneScene; parts: string[]; frames: number; fresh: boolean }> = ({ scene, parts, frames, fresh }) => {
  const frame = useCurrentFrame();
  const inn = interpolate(frame, [2, 16], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const out = interpolate(frame, [frames - 7, frames - 1], [1, 0], clamp);
  const pieces = scene.text.split("|").map((x) => x.trim());
  const total = pieces.reduce((a, x) => a + x.length, 0);
  let acc = 0, text = pieces[0];
  for (const x of pieces) { if (frame / TUT_FPS >= (acc / total) * scene.duration) text = x; acc += x.length; }
  return (
    <div style={{ position: "absolute", left: 110, top: 0, bottom: 0, width: 820, display: "flex", flexDirection: "column", justifyContent: "center", gap: 34 }}>
      <div style={{ display: "flex", gap: 12, opacity: fresh ? inn : 1 }}>
        {parts.map((p, i) => {
          const now = i === scene.part, done = i < (scene.part ?? 0);
          return <div key={p} style={{ padding: "10px 22px", borderRadius: 999, fontFamily: display, fontWeight: 800, fontSize: 26, background: now ? `linear-gradient(135deg, ${C.gold2}, ${C.gold})` : "rgba(255,255,255,0.06)", color: now ? "#1b1305" : done ? C.teal : C.muted, border: `2px solid ${now ? C.gold : C.line}` }}>{p}</div>;
        })}
      </div>
      <div style={{ opacity: inn * out, translate: `0 ${24 * (1 - inn)}px`, fontFamily: display, fontWeight: 800, fontSize: 92, lineHeight: 1.02, letterSpacing: -2, color: C.text }}>{scene.title}</div>
      <div style={{ opacity: inn * out, minHeight: 190, fontFamily: body, fontWeight: 600, fontSize: 43, lineHeight: 1.35, color: C.text2 }}>{text}</div>
    </div>
  );
};

/** `parts` are the steps shown along the top; `dir` is the folder of screenshots under public/tut. */
export const PhoneTutorial: React.FC<{ scenes: PhoneScene[]; parts: string[]; dir: string; music?: string }> = ({ scenes, parts, dir, music = "music/bed.mp3" }) => {
  const { durationInFrames } = useVideoConfig();
  const last = scenes.length - 1;
  let start = 0;
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <Background hue="teal" />
      <Audio src={staticFile(music)} loop volume={(f) => interpolate(f, [0, 15, durationInFrames - 45, durationInFrames], [0, 0.07, 0.07, 0], clamp)} />
      {scenes.map((s, i) => {
        const frames = Math.ceil(sceneSeconds(s, i === last) * TUT_FPS), from = start;
        start += frames;
        return (
          <Sequence key={i} from={from} durationInFrames={frames} name={`${i + 1} · ${s.vo}`}>
            <Audio src={staticFile(`vo/${s.vo}.mp3`)} />
            {s.card ?? <><Side scene={s} parts={parts} frames={frames} fresh={!!scenes[i - 1]?.card} /><Device scene={s} dir={dir} /></>}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
