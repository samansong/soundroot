// Tutorial 1: "Set up your payout account" (producers, studios, and studio owners who also sell beats).
// Screens come from scripts/record-payouts.mjs; voice lines from public/vo/t1-*.mp3.
import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { C, body } from "../brand";
import shotData from "./payouts-shots.json";
import voLen from "./payouts-vo.json";
import { mid, on, TitleCard, Tutorial, tutorialFrames, TutorialEnd, WIDE, type Box, type TutScene } from "./Tutorial";

const box = (id: string): Box => {
  const s = shotData.shots.find((x) => x.id === id);
  if (!s?.target) throw new Error(`no target for shot ${id}`);
  return s.target;
};
const len = (k: keyof typeof voLen) => voLen[k];
const type = (prefix: string, from: number, to: number): [number, string][] =>
  ["02", "04", "06", "08", "10"].map((n, i) => [from + ((to - from) * i) / 4, `${prefix}-type-${n}`]);

/** Gold outline that draws attention to part of the screen. */
const Highlight: React.FC<{ b: Box; pad?: number }> = ({ b, pad = 10 }) => (
  <div style={{ position: "absolute", left: b.x - pad, top: b.y - pad, width: b.w + pad * 2, height: b.h + pad * 2, borderRadius: 16, border: `3px solid ${C.gold}`, boxShadow: `0 0 0 9999px rgba(4,8,10,0.38), 0 0 30px ${C.gold}88` }} />
);
const Note: React.FC<{ x: number; y: number; children: React.ReactNode }> = ({ x, y, children }) => (
  <div style={{ position: "absolute", left: x, top: y, padding: "10px 18px", borderRadius: 14, background: C.gold, color: "#1b1305", fontFamily: body, fontWeight: 800, fontSize: 22, whiteSpace: "nowrap", boxShadow: "0 12px 30px -8px rgba(0,0,0,0.6)" }}>{children}</div>
);

// Areas of the screen that aren't click targets (measured from the screenshots, 1920×1080).
const HOW_PAYOUTS_WORK: Box = { x: 957, y: 438, w: 610, h: 233 };
const STUDIO_SPLIT_NOTE: Box = { x: 288, y: 884, w: 1279, h: 68 };

const START: [number, number] = [1100, 700];

export const payoutScenes: TutScene[] = [
  {
    vo: "t1-01", duration: len("t1-01"),
    text: "",
    card: <TitleCard kicker="Tutorial" title="Set up your payout account" sub="Get paid straight to your Mobile Money wallet or bank account" />,
  },
  {
    vo: "t1-02", duration: len("t1-02"), step: "Producers",
    text: "If you sell beats, open Producer studio, then click the Payouts tab.",
    shots: [[0, "p-dashboard"], [3.35, "p-form"]],
    camera: [[0, WIDE], [1.4, on(box("p-dashboard"), 1.5)], [3.5, on(box("p-dashboard"), 1.5)], [4.6, on(box("p-form"), 1.5)]],
    cursor: [[0, ...START], [1.2, 200, 395], [2.0, 200, 395], [2.9, ...mid(box("p-dashboard"))]],
    clicks: [3.1],
  },
  {
    vo: "t1-03", duration: len("t1-03"), min: 3.0, step: "Producers",
    text: "Choose your mobile money network, or your bank.",
    shots: [[0, "p-form"], [1.5, "p-network"]],
    camera: [[0, on(box("p-form"), 1.5)], [2.6, on(box("p-network"), 1.7)]],
    cursor: [[0, ...mid(box("p-dashboard"))], [0.9, ...mid(box("p-form"))], [2.0, ...mid(box("p-form"))], [2.8, box("p-network").x + 160, box("p-network").y + 24]],
    clicks: [1.1],
  },
  {
    vo: "t1-04", duration: len("t1-04"), min: 2.6, step: "Producers",
    text: "Then type your number.",
    shots: [[0, "p-network"], ...type("p", 0.4, 2.0)],
    camera: [[0, on(box("p-network"), 1.7)]],
    cursor: [[0, box("p-network").x + 160, box("p-network").y + 24]],
    clicks: [0.15],
  },
  {
    vo: "t1-05", duration: len("t1-05"), step: "Producers",
    text: "Click Save payout account. | We check the name on the account with your network, so you know it's really yours.",
    shots: [[0, "p-save"], [1.6, "p-saved"]],
    camera: [[0, on(box("p-network"), 1.7)], [0.9, on(box("p-save"), 1.7)], [2.0, on(box("p-save"), 1.7)], [3.0, on(box("p-saved"), 1.6)]],
    cursor: [[0, box("p-network").x + 160, box("p-network").y + 24], [1.0, ...mid(box("p-save"))], [2.2, ...mid(box("p-save"))], [3.0, 1000, 760]],
    clicks: [1.25],
  },
  {
    vo: "t1-06", duration: len("t1-06"), step: "Producers",
    text: "Done! Your name and the last four digits show here. | From now on, every sale is split at checkout. | SoundzRoot's 12% and the Paystack fee come out, | and the rest goes straight to you, usually the next working day.",
    shots: [[0, "p-saved"]],
    camera: [[0, on(box("p-saved"), 1.6)], [3.5, on(box("p-saved"), 1.6)], [5.0, on(HOW_PAYOUTS_WORK, 1.45)], [12.5, on(HOW_PAYOUTS_WORK, 1.5)]],
    cursor: [[0, 1000, 760]],
    overlay: <PayoutsOverlay />,
  },
  {
    vo: "t1-07", duration: len("t1-07"), step: "Studios",
    text: "Running a studio? Open Studio workspace, and click the Payments tab. | Only the studio owner can do this.",
    shots: [[0, "s-dashboard"], [4.15, "s-form"]],
    camera: [[0, WIDE], [1.6, { x: 420, y: 400, z: 1.45 }], [2.8, on(box("s-dashboard"), 1.5)], [4.3, on(box("s-dashboard"), 1.5)], [5.6, on(box("s-form"), 1.5)]],
    cursor: [[0, ...START], [1.3, 180, 398], [2.2, 180, 398], [3.4, ...mid(box("s-dashboard"))]],
    clicks: [3.75],
  },
  {
    vo: "t1-08", duration: len("t1-08"), min: 5.4, step: "Studios",
    text: "Add the studio's account the same way. Pick the network, type the number, and save.",
    shots: [[0, "s-form"], [0.9, "s-network"], ...type("s", 1.5, 3.0), [3.3, "s-save"], [4.4, "s-saved"]],
    camera: [[0, on(box("s-form"), 1.5)], [1.2, on(box("s-network"), 1.6)], [3.1, on(box("s-network"), 1.6)], [3.6, on(box("s-save"), 1.6)], [4.6, on(box("s-saved"), 1.6)]],
    cursor: [[0, ...mid(box("s-dashboard"))], [0.5, ...mid(box("s-form"))], [1.2, box("s-network").x + 160, box("s-network").y + 24], [3.1, box("s-network").x + 160, box("s-network").y + 24], [3.7, ...mid(box("s-save"))], [4.6, 960, 700]],
    clicks: [0.55, 1.3, 3.95],
  },
  {
    vo: "t1-09", duration: len("t1-09"), step: "Studios",
    text: "Booking deposits and project payments now go straight to the studio. | 80% to you, 20% to SoundzRoot, less the payment fee.",
    shots: [[0, "s-saved"]],
    camera: [[0, on(box("s-saved"), 1.6)], [2.2, on(box("s-saved"), 1.6)], [3.6, { ...on(STUDIO_SPLIT_NOTE, 1.35), y: STUDIO_SPLIT_NOTE.y + 150 }]],
    cursor: [[0, 960, 700]],
    overlay: <StudioOverlay />,
  },
  {
    vo: "t1-10", duration: len("t1-10"), min: 8.9, step: "Studio owners who sell beats",
    text: "Own a studio and sell beats too? Go to Producer studio, open Payouts, | and just click \"Use my studio's account\". No need to type it again.",
    shots: [[0, "b-dashboard"], [3.6, "b-use"], [7.5, "b-saved"]],
    camera: [[0, WIDE], [1.8, on(box("b-dashboard"), 1.5)], [3.8, on(box("b-dashboard"), 1.5)], [5.0, on(box("b-use"), 1.7)], [7.6, on(box("b-use"), 1.7)], [8.4, on(box("b-saved"), 1.6)]],
    cursor: [[0, ...START], [1.1, 200, 395], [2.0, 200, 395], [3.0, ...mid(box("b-dashboard"))], [4.0, ...mid(box("b-dashboard"))], [5.6, ...mid(box("b-use"))], [7.6, ...mid(box("b-use"))], [8.4, 1000, 760]],
    clicks: [3.3, 7.0],
  },
  {
    vo: "t1-11", duration: len("t1-11"), step: "Studio owners who sell beats",
    text: "That's it. Beat sales and bookings now land in the same wallet.",
    shots: [[0, "b-saved"]],
    camera: [[0, on(box("b-saved"), 1.6)], [4.6, on(box("b-saved"), 1.45)]],
    cursor: [[0, 1000, 760]],
    overlay: <Highlight b={box("b-saved")} />,
  },
  {
    vo: "t1-12", duration: len("t1-12"),
    text: "",
    card: <TutorialEnd line="Now customers can pay you online with MoMo or card." cta="Producer studio → Payouts · Studio workspace → Payments" />,
  },
];

// Overlays use scene time, so they read the frame themselves.
const useFade = (from: number, to: number) => {
  const f = useCurrentFrame() / 30;
  return interpolate(f, [from, from + 0.4, to, to + 0.3], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
};
function PayoutsOverlay() {
  const a = useFade(0.3, 3.6);
  const b = useFade(5.6, 20);
  const s = box("p-saved");
  return (
    <>
      <div style={{ opacity: a }}><Highlight b={s} /></div>
      <div style={{ opacity: b }}><Highlight b={HOW_PAYOUTS_WORK} pad={6} /></div>
    </>
  );
}
function StudioOverlay() {
  const a = useFade(0.3, 2.4);
  const b = useFade(3.9, 20);
  return (
    <>
      <div style={{ opacity: a }}><Highlight b={box("s-saved")} /></div>
      <div style={{ opacity: b }}>
        <Highlight b={STUDIO_SPLIT_NOTE} pad={6} />
        <Note x={STUDIO_SPLIT_NOTE.x} y={STUDIO_SPLIT_NOTE.y - 58}>Studio 80% · SoundzRoot 20%</Note>
      </div>
    </>
  );
}

export const payoutFrames = tutorialFrames(payoutScenes);
export const PayoutsTutorial: React.FC = () => <Tutorial scenes={payoutScenes} />;
