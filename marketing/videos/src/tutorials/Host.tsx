// Tutorial 3: "Start a beat challenge" (producers).
// Screens come from scripts/record-challenge.mjs; voice lines from public/vo/t3-*.mp3.
import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import shotData from "./host-shots.json";
import voLen from "./host-vo.json";
import { Highlight, mid, Note, on, TitleCard, Tutorial, tutorialFrames, TutorialEnd, WIDE, type Box, type TutScene } from "./Tutorial";

const box = (id: string): Box => {
  const s = shotData.shots.find((x) => x.id === id);
  if (!s?.target) throw new Error(`no target for shot ${id}`);
  return s.target;
};
const len = (k: keyof typeof voLen) => voLen[k];
/** Every frame of a typed field, spread evenly between two times. */
const typing = (field: string, from: number, to: number): [number, string][] => {
  const ids = shotData.shots.map((s) => s.id).filter((id) => new RegExp(`^${field}-\\d+$`).test(id));
  return ids.map((id, i) => [from + ((to - from) * i) / Math.max(1, ids.length - 1), id]);
};
/** Just inside the left end of a field. */
const inside = (b: Box, dx = 260): [number, number] => [b.x + dx, b.y + b.h / 2 + 4];

const START: [number, number] = [1100, 760];
const SHARE: Box = { x: 1172, y: 254, w: 338, h: 42 }; // the gold button in the producer's panel
const PANEL: Box = { x: 1148, y: 117, w: 380, h: 200 };
const PAIR: Box = { x: 288, y: 424, w: 1280, h: 230 };
const FORM = { x: 648, y: 560 }; // the form sits in the left half, so zooms stay there

export const hostScenes: TutScene[] = [
  {
    vo: "t3-01", duration: len("t3-01"), text: "",
    card: <TitleCard kicker="Tutorial for producers" title="Start a beat challenge" sub="Artists compete on your beat. Fans vote. You pick the winner." />,
  },
  {
    vo: "t3-02", duration: len("t3-02"), min: 4.4, step: "Start",
    text: "Open Producer studio, and go to the Challenges tab.",
    shots: [[0, "studio"], [3.1, "tab"]],
    camera: [[0, WIDE], [1.6, on(box("studio"), 1.5)], [3.2, on(box("studio"), 1.5)], [4.0, { ...FORM, z: 1.5 }]],
    cursor: [[0, ...START], [2.3, ...mid(box("studio"))]],
    clicks: [2.8],
  },
  {
    vo: "t3-03", duration: len("t3-03"), step: "Start",
    text: "Choose one of your published beats. | It has to be at least 45 seconds long.",
    shots: [[0, "tab"], [1.9, "chosen"]],
    camera: [[0, { ...FORM, z: 1.5 }], [1.9, { ...FORM, z: 1.5 }], [2.6, { ...FORM, y: 430, z: 1.6 }]],
    cursor: [[0, ...mid(box("studio"))], [1.2, ...inside(box("tab"))], [1.9, ...inside(box("tab"))], [2.6, ...inside(box("chosen"))]],
    clicks: [1.5],
  },
  {
    vo: "t3-04", duration: len("t3-04"), step: "The prize",
    text: "Pick the licence the winner gets. | They receive it free, with a SoundzRoot certificate.",
    shots: [[0, "prize"], [1.9, "prize-set"]],
    camera: [[0, { ...FORM, y: 430, z: 1.6 }], [1.0, { ...FORM, y: 540, z: 1.6 }]],
    cursor: [[0, ...inside(box("chosen"))], [1.1, ...inside(box("prize"))]],
    clicks: [1.5],
  },
  {
    vo: "t3-05", duration: len("t3-05"), step: "The prize",
    text: "Add an extra prize if you like, such as studio time. | You deliver that part yourself.",
    shots: [[0, "extra"], ...typing("extra", 1.1, 3.4)],
    camera: [[0, { ...FORM, y: 540, z: 1.6 }], [1.0, { ...FORM, y: 620, z: 1.6 }]],
    cursor: [[0, ...inside(box("prize"))], [0.7, ...inside(box("extra"), 480)]],
    clicks: [0.8],
  },
  {
    vo: "t3-06", duration: len("t3-06"), step: "The brief",
    text: "Tell artists what you're looking for: | the language, the mood, or the theme.",
    shots: [[0, "brief"], ...typing("brief", 1.0, 4.0)],
    camera: [[0, { ...FORM, y: 600, z: 1.6 }]],
    cursor: [[0, ...inside(box("extra"), 480)], [0.7, ...inside(box("brief"), 560)]],
    clicks: [0.8],
  },
  {
    vo: "t3-07", duration: len("t3-07"), step: "The dates",
    text: "Set how many days artists have to enter, | and how many days fans have to vote. | Then click Start challenge.",
    shots: [[0, "days"], [2.6, "vdays"], [4.6, "start"]],
    camera: [[0, { ...FORM, y: 600, z: 1.6 }], [0.9, { ...FORM, y: 740, z: 1.6 }]],
    cursor: [[0, ...inside(box("brief"), 560)], [1.0, ...inside(box("days"), 200)], [2.4, ...inside(box("days"), 200)], [3.2, ...inside(box("vdays"), 200)], [4.8, ...inside(box("vdays"), 200)], [5.7, ...mid(box("start"))]],
    clicks: [6.6],
  },
  {
    vo: "t3-08", duration: len("t3-08"), min: 5.2, step: "Share",
    text: "Your challenge is live! | Share the link everywhere your artists are.",
    shots: [[0, "live"], [3.4, "shared"]],
    camera: [[0, WIDE], [1.4, WIDE], [2.6, { ...on(PANEL, 1.5), x: 1330 }]],
    cursor: [[0, ...START], [1.4, ...START], [2.7, ...mid(SHARE)]],
    clicks: [3.2],
  },
  {
    vo: "t3-09", duration: len("t3-09"), step: "Songs come in",
    text: "Artists can record right on the site, or download your beat. | You can only cancel until the first song comes in.",
    shots: [[0, "progress"], [2.6, "songs"]],
    camera: [[0, on(PANEL, 1.5)], [1.8, on(PANEL, 1.5)], [3.0, { x: 928, y: 640, z: 1.25 }]],
    cursor: [[0, ...mid(SHARE)], [1.8, ...mid(SHARE)], [3.0, 1120, 860]],
  },
  {
    vo: "t3-10", duration: len("t3-10"), min: 9.4, step: "Fans vote",
    text: "When entries close, fans hear two songs at a time, with no names, | and choose the better one. | The scores stay hidden until voting ends.",
    shots: [[0, "pair"], [1.5, "hear-a1"], [2.4, "hear-a2"], [3.3, "hear-a3"], [3.8, "hear-b1"], [4.6, "choose"], [5.9, "voted"], [7.4, "voting"]],
    camera: [[0, on(PAIR, 1.3)], [7.2, on(PAIR, 1.3)], [8.2, on(PANEL, 1.5)]],
    cursor: [[0, 1120, 860], [1.0, ...mid(box("pair"))], [2.9, ...mid(box("pair"))], [3.5, ...mid(box("hear-a3"))], [4.4, ...mid(box("hear-a3"))], [5.2, ...mid(box("choose"))], [7.2, ...mid(box("choose"))], [8.2, 1600, 420]],
    clicks: [1.3, 3.6, 5.6],
  },
  {
    vo: "t3-11", duration: len("t3-11"), min: 8.6, step: "You choose",
    text: "Then it's your turn. Pick your winner from the fans' top 10. | If you don't choose within 7 days, the fans' favourite wins.",
    shots: [[0, "judge"], [2.0, "pick"], [7.8, "finished"]],
    camera: [[0, WIDE], [1.8, WIDE], [3.0, { x: 928, y: 600, z: 1.3 }], [7.6, { x: 928, y: 600, z: 1.3 }], [8.4, WIDE]],
    cursor: [[0, 1600, 420], [2.0, 1600, 420], [3.6, ...mid(box("pick"))]],
    clicks: [7.3],
  },
  {
    vo: "t3-12", duration: len("t3-12"), step: "The winner",
    text: "The winner gets their licence straight away. | You'll see each other's email address, so you can arrange the extra prize.",
    shots: [[0, "finished"]],
    camera: [[0, WIDE], [2.2, WIDE], [3.2, on(box("finished"), 1.6)]],
    cursor: [[0, ...mid(box("pick"))], [1.4, 1640, 700]],
    overlay: <FinishedOverlay />,
  },
  {
    vo: "t3-13", duration: len("t3-13"), text: "",
    card: <TutorialEnd line="One beat. Every voice." cta="Producer studio → Challenges" />,
  },
];

// Overlays use scene time, so they read the frame themselves.
function FinishedOverlay() {
  const f = useCurrentFrame() / 30, b = box("finished");
  const o = interpolate(f, [3.2, 3.6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <div style={{ opacity: o }}><Highlight b={b} pad={6} /><Note x={b.x} y={b.y + b.h + 20}>Their email and what you owe them</Note></div>;
}

export const hostFrames = tutorialFrames(hostScenes);
export const HostTutorial: React.FC = () => <Tutorial scenes={hostScenes} dir="host" />;
