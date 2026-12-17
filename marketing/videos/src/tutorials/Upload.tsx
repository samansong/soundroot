// Tutorial 2: "Upload a beat and set your licence prices" (producers).
// Screens come from scripts/record-upload.mjs; voice lines from public/vo/t2-*.mp3.
import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import shotData from "./upload-shots.json";
import voLen from "./upload-vo.json";
import { Highlight, mid, Note, on, TitleCard, Tutorial, tutorialFrames, TutorialEnd, WIDE, type Box, type TutScene } from "./Tutorial";

const box = (id: string): Box => {
  const s = shotData.shots.find((x) => x.id === id);
  if (!s?.target) throw new Error(`no target for shot ${id}`);
  return s.target;
};
const len = (k: keyof typeof voLen) => voLen[k];
/** Typing frames spread evenly between two times. */
const typing = (ids: string[], from: number, to: number): [number, string][] =>
  ids.map((id, i) => [from + ((to - from) * i) / Math.max(1, ids.length - 1), id]);
const right = (b: Box, dx = 30): [number, number] => [b.x + b.w - dx, b.y + b.h / 2];

const START: [number, number] = [1100, 700];
// "Edit terms" sits at the right end of the Premium summary row.
const EDIT_TERMS: [number, number] = right(box("premium-terms"), 45);
const PREVIEW_CARD: Box = { x: 290, y: 430, w: 1000, h: 300 };

export const uploadScenes: TutScene[] = [
  {
    vo: "t2-01", duration: len("t2-01"),
    text: "",
    card: <TitleCard kicker="Tutorial" title="Upload a beat and set your prices" sub="From your audio file to a live listing, in five steps" />,
  },
  {
    vo: "t2-02", duration: len("t2-02"), min: 3.8, step: "Details",
    text: "Open Producer studio, and click Upload beat.",
    shots: [[0, "dashboard"], [3.0, "details"]],
    camera: [[0, WIDE], [1.3, on(box("dashboard"), 1.5)], [2.9, on(box("dashboard"), 1.5)], [3.6, on(box("details"), 1.5)]],
    cursor: [[0, ...START], [2.2, ...mid(box("dashboard"))]],
    clicks: [2.6],
  },
  {
    vo: "t2-03", duration: len("t2-03"), min: 3.0, step: "Details",
    text: "Give your beat a title.",
    shots: [[0, "details"], ...typing(["title-02", "title-04", "title-06", "title-08", "title-10", "title-12", "title-13"], 0.5, 2.6)],
    camera: [[0, on(box("details"), 1.5)]],
    cursor: [[0, ...mid(box("dashboard"))], [0.4, ...right(box("details"))]],
    clicks: [0.45],
  },
  {
    vo: "t2-04", duration: len("t2-04"), min: 4.4, step: "Details",
    text: "Pick the genre, then add the mood, tempo and key.",
    shots: [[0, "genre"], [1.4, "genre-set"], [2.9, "details-filled"]],
    camera: [[0, on(box("details"), 1.5)], [0.9, on(box("genre"), 1.5)], [2.0, on(box("genre-set"), 1.5)], [3.2, { x: 930, y: 680, z: 1.25 }]],
    cursor: [[0, ...right(box("details"))], [0.8, ...mid(box("genre"))], [1.8, ...mid(box("genre"))], [2.5, ...mid(box("genre-set"))]],
    clicks: [1.0, 2.6],
  },
  {
    vo: "t2-05", duration: len("t2-05"), step: "Details",
    text: "A short description helps artists find it. | Then click Save and continue.",
    shots: [[0, "details-filled"]],
    camera: [[0, { x: 930, y: 680, z: 1.25 }], [2.4, { x: 930, y: 680, z: 1.25 }], [3.4, on(box("details-filled"), 1.55)]],
    cursor: [[0, ...mid(box("genre-set"))], [1.0, 800, 760], [2.4, 800, 760], [3.5, ...mid(box("details-filled"))]],
    clicks: [4.4],
  },
  {
    vo: "t2-06", duration: len("t2-06"), step: "Audio & art",
    text: "Now add your beat, as a WAV or MP3. | SoundzRoot makes a tagged preview for the store automatically, | so your clean file stays safe.",
    shots: [[0, "audio"], [1.7, "audio-progress"], [4.6, "stems"]],
    camera: [[0, WIDE], [1.0, on(box("audio"), 1.45)]],
    cursor: [[0, ...mid(box("details-filled"))], [1.1, ...mid(box("audio"))]],
    clicks: [1.4],
  },
  {
    vo: "t2-07", duration: len("t2-07"), step: "Audio & art",
    text: "If you sell Unlimited or Exclusive licences, | add your stems as a ZIP file too.",
    shots: [[0, "stems"], [3.6, "audio-ready"]],
    camera: [[0, on(box("audio"), 1.45)], [1.4, on(box("stems"), 1.45)]],
    cursor: [[0, ...mid(box("audio"))], [2.4, ...mid(box("stems"))]],
    clicks: [2.8],
  },
  {
    vo: "t2-08", duration: len("t2-08"), min: 4.8, step: "Audio & art",
    text: "Upload a square cover image, then continue to licences.",
    shots: [[0, "audio-ready"], [1.7, "cover-done"]],
    camera: [[0, on(box("stems"), 1.45)], [0.9, { ...on(box("audio-ready"), 1.45), x: 900 }], [2.6, { ...on(box("audio-ready"), 1.45), x: 900 }], [3.4, { x: 900, y: 820, z: 1.35 }]],
    cursor: [[0, ...mid(box("stems"))], [1.0, ...mid(box("audio-ready"))], [2.4, ...mid(box("audio-ready"))], [3.6, ...mid(box("cover-done"))]],
    clicks: [1.3, 4.3],
  },
  {
    vo: "t2-09", duration: len("t2-09"), step: "Licences",
    text: "Your licences start from your usual prices. | Type a price for each one. | Here, Basic is 200 cedis,",
    shots: [[0, "licences"], ...typing(["basic-01", "basic-02", "basic-03"], 5.2, 6.4)],
    camera: [[0, WIDE], [3.4, WIDE], [4.6, on(box("licences"), 1.6)]],
    cursor: [[0, ...mid(box("cover-done"))], [1.2, 900, 640], [3.6, 900, 640], [4.6, ...mid(box("licences"))]],
    clicks: [4.9],
  },
  {
    vo: "t2-10", duration: len("t2-10"), min: 3.4, step: "Licences",
    text: "and Premium is 450.",
    shots: [[0, "premium"], ...typing(["premium-01", "premium-02", "premium-03"], 0.9, 2.3)],
    camera: [[0, on(box("licences"), 1.6)], [0.7, on(box("premium"), 1.6)]],
    cursor: [[0, ...mid(box("licences"))], [0.6, ...mid(box("premium"))]],
    clicks: [0.7],
  },
  {
    vo: "t2-11", duration: len("t2-11"), step: "Licences",
    text: "Click Edit terms to change what the buyer gets: | the files, streams, copies, music videos, | and how long the licence lasts.",
    shots: [[0, "premium-terms"], [1.7, "terms-open"]],
    camera: [[0, on(box("premium"), 1.6)], [1.0, { x: EDIT_TERMS[0] - 200, y: EDIT_TERMS[1], z: 1.6 }], [1.7, { x: EDIT_TERMS[0] - 200, y: EDIT_TERMS[1], z: 1.6 }], [2.6, on(box("terms-open"), 1.3)]],
    cursor: [[0, ...mid(box("premium"))], [1.1, ...EDIT_TERMS], [1.8, ...EDIT_TERMS], [2.8, 1240, 560]],
    clicks: [1.4],
  },
  {
    vo: "t2-12", duration: len("t2-12"), step: "Licences",
    text: "For the Exclusive, set a fixed price, | or choose Open to offers and let artists bid. | Then save your licences.",
    shots: [[0, "exclusive"], [3.6, "exclusive-set"]],
    camera: [[0, WIDE], [1.0, { ...on(box("exclusive"), 1.45), x: 900 }], [5.0, { ...on(box("exclusive"), 1.45), x: 900 }], [5.8, on(box("exclusive-set"), 1.5)]],
    cursor: [[0, 1240, 560], [2.6, ...mid(box("exclusive"))], [5.0, ...mid(box("exclusive"))], [6.0, ...mid(box("exclusive-set"))]],
    clicks: [3.2, 7.0],
  },
  {
    vo: "t2-13", duration: len("t2-13"), min: 3.8, step: "Publish",
    text: "Check the preview, and click Looks good.",
    shots: [[0, "preview"]],
    camera: [[0, on(PREVIEW_CARD, 1.3)]],
    cursor: [[0, ...mid(box("exclusive-set"))], [2.2, ...mid(box("preview"))]],
    clicks: [2.9],
  },
  {
    vo: "t2-14", duration: len("t2-14"), min: 5.2, step: "Publish",
    text: "Finally, confirm that you own the rights to the beat, | and click Publish.",
    shots: [[0, "declare"], [1.4, "declared"]],
    camera: [[0, { x: 900, y: 560, z: 1.4 }]],
    cursor: [[0, ...mid(box("preview"))], [0.9, ...mid(box("declare"))], [2.6, ...mid(box("declare"))], [3.6, ...mid(box("declared"))]],
    clicks: [1.2, 4.5],
  },
  {
    vo: "t2-15", duration: len("t2-15"), step: "Publish",
    text: "Your beat is live! | SoundzRoot keeps 12% of each sale, and the rest goes straight to your payout account.",
    shots: [[0, "published"]],
    camera: [[0, WIDE], [1.2, on(box("published"), 1.35)]],
    cursor: [[0, ...mid(box("declared"))], [1.2, 1700, 900]],
    overlay: <PublishedOverlay />,
  },
  {
    vo: "t2-16", duration: len("t2-16"), step: "Tip",
    text: "Tip: set your usual prices once in the Licences tab, | and every new beat starts with them.",
    shots: [[0, "defaults-tab"], [2.4, "defaults"]],
    camera: [[0, on(box("published"), 1.35)], [1.0, on(box("defaults-tab"), 1.6)], [2.6, on(box("defaults-tab"), 1.6)], [3.4, { ...on(box("defaults"), 1.4), y: box("defaults").y + 150 }]],
    cursor: [[0, 1700, 900], [1.4, ...mid(box("defaults-tab"))]],
    clicks: [2.0],
    overlay: <DefaultsOverlay />,
  },
  {
    vo: "t2-17", duration: len("t2-17"),
    text: "",
    card: <TutorialEnd line="Your beats, your prices, paid straight to you." cta="Producer studio → Upload beat · Licences" />,
  },
];

// Overlays use scene time, so they read the frame themselves.
const useFade = (from: number, to: number) => {
  const f = useCurrentFrame() / 30;
  return interpolate(f, [from, from + 0.4, to, to + 0.3], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
};
function PublishedOverlay() {
  const a = useFade(1.4, 20);
  const b = box("published");
  return (
    <div style={{ opacity: a }}>
      <Highlight b={b} pad={6} />
      <Note x={b.x} y={b.y - 64}>SoundzRoot 12% · the rest is yours, less the payment fee</Note>
    </div>
  );
}
function DefaultsOverlay() {
  const a = useFade(3.6, 20);
  return <div style={{ opacity: a }}><Highlight b={box("defaults")} pad={6} /></div>;
}

export const uploadFrames = tutorialFrames(uploadScenes);
export const UploadTutorial: React.FC = () => <Tutorial scenes={uploadScenes} dir="upload" />;
