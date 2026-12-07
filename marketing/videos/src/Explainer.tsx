// Shared frame for every explainer: one scene per voice line, scene length = line length + a breath,
// voiceover + ducked music bed, word-synced captions, quick fade between scenes.
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, Captions, vo, type VoKey } from "./brand";

export const FPS = 30;
const GAP = 0.35; // seconds of breathing room after each line
const END_HOLD = 1.6; // extra seconds on the final scene

export type Scene = { vo: VoKey; bg?: "gold" | "teal" | "plum"; captions?: boolean; el: React.ReactNode };

export const sceneFrames = (scenes: Scene[]) =>
  scenes.map((s, i) => Math.ceil((vo(s.vo).duration + GAP + (i === scenes.length - 1 ? END_HOLD : 0)) * FPS));
export const totalFrames = (scenes: Scene[]) => sceneFrames(scenes).reduce((a, b) => a + b, 0);

const SceneShell: React.FC<{ scene: Scene; frames: number }> = ({ scene, frames }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: interpolate(frame, [0, 6, frames - 4, frames], [0, 1, 1, 0.85], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
      {scene.el}
      {scene.captions !== false && <Captions voKey={scene.vo} />}
    </AbsoluteFill>
  );
};

export const Explainer: React.FC<{ scenes: Scene[]; music?: string }> = ({ scenes, music = "music/bed.mp3" }) => {
  const { durationInFrames } = useVideoConfig();
  const frames = sceneFrames(scenes);
  let at = 0;
  return (
    <AbsoluteFill style={{ background: "#070d10" }}>
      <Background hue={scenes[0].bg} />
      <Audio
        src={staticFile(music)}
        volume={(f) => interpolate(f, [0, 12, durationInFrames - 45, durationInFrames], [0, 0.2, 0.2, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
      />
      {scenes.map((s, i) => {
        const from = at;
        at += frames[i];
        return (
          <Sequence key={i} from={from} durationInFrames={frames[i]} name={`Scene ${i + 1} · ${s.vo}`}>
            {s.bg && i > 0 && <Background hue={s.bg} />}
            <Audio src={staticFile(`vo/${s.vo}.mp3`)} volume={1} />
            <SceneShell scene={s} frames={frames[i]} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
