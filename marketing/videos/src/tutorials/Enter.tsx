// Tutorial 4: "Enter a beat challenge" (artists), on a phone.
// Screens come from scripts/record-challenge.mjs; voice lines from public/vo/t4-*.mp3.
import React from "react";
import shotData from "./enter-shots.json";
import voLen from "./enter-vo.json";
import { at, PhoneTutorial, tap, WHOLE, type PhoneScene } from "./PhoneTutorial";
import { TitleCard, tutorialFrames, TutorialEnd, type Box } from "./Tutorial";

const box = (id: string): Box => {
  const s = shotData.shots.find((x) => x.id === id);
  if (!s?.target) throw new Error(`no target for shot ${id}`);
  return s.target;
};
const len = (k: keyof typeof voLen) => voLen[k];
/** All numbered frames of a moving moment, spread evenly between two times. */
const frames = (name: string, from: number, to: number): [number, string][] => {
  const ids = shotData.shots.map((s) => s.id).filter((id) => new RegExp(`^${name}-\\d+$`).test(id));
  return ids.map((id, i) => [from + ((to - from) * i) / Math.max(1, ids.length - 1), id]);
};
const PARTS = ["Join", "Set up", "Record", "Mix", "Win"];
const Z = 1.85;

export const enterScenes: PhoneScene[] = [
  {
    vo: "t4-01", duration: len("t4-01"), text: "",
    card: <TitleCard kicker="Tutorial for artists" title="Enter a beat challenge" sub="Record on your phone, get it mixed, and win the licence" />,
  },
  {
    vo: "t4-02", duration: len("t4-02"), min: 4.4, part: 0, title: "Find a challenge",
    text: "Open Challenges, and tap one that's open for entries.",
    shots: [[0, "list"], [3.2, "challenge"]],
    look: [[0, WHOLE], [1.0, WHOLE], [2.0, at(box("list"), Z)], [3.1, at(box("list"), Z)], [4.0, WHOLE]],
    taps: [tap(2.9, box("list"))],
  },
  {
    vo: "t4-03", duration: len("t4-03"), min: 6.2, part: 0, title: "Join for free",
    text: "Sign in, read the rules, | accept the challenge licence, and join. | It's free to enter.",
    shots: [[0, "signin"], [1.4, "terms"], [3.3, "accepted"], [5.1, "joined"]],
    look: [[0, at(box("signin"), Z)], [1.4, at(box("signin"), Z)], [2.2, at(box("terms"), Z)]],
    taps: [tap(1.0, box("signin")), tap(3.1, box("terms")), tap(4.8, box("accepted"))],
  },
  {
    vo: "t4-04", duration: len("t4-04"), min: 7.0, part: 0, title: "Record here, or anywhere",
    text: "Tap Record here to sing on the beat right on your phone. | Or download the beat, and upload your own song.",
    shots: [[0, "joined"], [3.3, "download"], [5.9, "joined"]],
    look: [[0, at(box("joined"), Z)], [3.2, at(box("joined"), Z)], [4.0, { y: 500, z: 1.6 }], [5.7, { y: 500, z: 1.6 }], [6.3, at(box("joined"), Z)]],
    taps: [tap(6.7, box("joined"))],
    mark: { from: 3.7, to: 5.5, box: box("download") },
  },
  {
    vo: "t4-05", duration: len("t4-05"), min: 9.0, part: 1, title: "Headphones on, mic on",
    text: "Plug in your headphones, find a quiet room, and turn on your microphone. | Use Chrome or Safari, not the browser inside WhatsApp or TikTok.",
    shots: [[0, "setup"], [4.4, "beeps"]],
    look: [[0, WHOLE], [1.2, at(box("setup"), Z)], [4.6, at(box("setup"), Z)], [5.6, at(box("beeps"), Z)]],
    taps: [tap(4.0, box("setup"))],
  },
  {
    vo: "t4-06", duration: len("t4-06"), min: 7.0, part: 1, title: "Line up your voice",
    text: "Hold one earphone against your phone's microphone, and play the beeps. | This lines up your voice with the beat.",
    shots: [[0, "beeps"], [3.1, "beeping"], [5.0, "lined"]],
    look: [[0, at(box("beeps"), Z)]],
    taps: [tap(2.8, box("beeps"))],
    mark: { from: 5.3, box: box("lined") },
  },
  {
    vo: "t4-07", duration: len("t4-07"), min: 5.8, part: 1, title: "Check your level",
    text: "Put your headphones back on, and sing your loudest line. | Aim for green.",
    shots: [[0, "meter-00"], ...frames("meter", 0.9, 4.4), [4.7, "ready"]],
    look: [[0, at(box("ready"), Z)]],
    taps: [tap(5.3, box("ready"))],
    mark: { from: 3.2, to: 4.6, box: box("meter-01") },
  },
  {
    vo: "t4-08", duration: len("t4-08"), min: 10.6, part: 2, title: "Record a part",
    text: "Choose a part of the song, | and tap the red button. | Wait for the count, then go!",
    shots: [[0, "parts"], ...frames("rec", 2.5, 10.4)],
    look: [[0, WHOLE], [1.0, at({ x: 0, y: 440, w: 0, h: 60 }, Z)]],
    taps: [tap(1.2, box("parts")), tap(2.4, box("red"))],
  },
  {
    vo: "t4-09", duration: len("t4-09"), min: 6.6, part: 2, title: "Keep your best take",
    text: "Not happy? Record it again, and use the take you like best. | You can add ad-libs too.",
    shots: [[0, "take2"], [2.9, "used"], [4.2, "adlib"], [5.5, "adlib-on"]],
    look: [[0, at(box("take2"), Z)], [4.1, at(box("take2"), Z)], [4.8, at(box("adlib"), Z)]],
    taps: [tap(2.6, box("take2")), tap(5.3, box("adlib"))],
  },
  {
    vo: "t4-10", duration: len("t4-10"), min: 9.2, part: 3, title: "Get it mixed",
    text: "Then tap Mix my song. | Try the four styles, | and set your voice and echo the way you like.",
    shots: [[0, "to-mix"], [1.4, "style-clean"], [2.4, "style-warm"], [3.4, "playing"], [5.0, "sliders"], [5.8, "voice-1"], [6.0, "voice-2"], [6.2, "voice-3"], [7.3, "echo-1"], [7.5, "echo-2"], [7.7, "echo-3"]],
    look: [[0, at(box("to-mix"), Z)], [1.2, at(box("to-mix"), Z)], [2.0, at(box("style-afro"), Z)], [5.0, at(box("style-afro"), Z)], [5.6, { y: 340, z: Z }]],
    taps: [tap(1.1, box("to-mix")), tap(2.3, box("style-warm")), tap(3.3, box("style-afro")), [5.8, box("sliders").x + 180, box("sliders").y + 12], [7.3, box("echo-1").x + 190, box("echo-1").y + 12]],
  },
  {
    vo: "t4-11", duration: len("t4-11"), min: 6.4, part: 3, title: "Enter your song",
    text: "Give your song a title, and tap Enter the challenge.",
    shots: [[0, "title"], ...frames("title", 0.7, 2.0), [2.5, "send"], ...frames("sending", 3.7, 6.2)],
    look: [[0, at(box("title"), Z)]],
    taps: [tap(0.5, box("title")), tap(3.5, box("send"))],
  },
  {
    vo: "t4-12", duration: len("t4-12"), min: 8.6, part: 4, title: "Your song is in",
    text: "When entries close, fans hear two songs at a time, with no names, | and vote for the better one.",
    shots: [[0, "in"], [1.9, "pair"], [3.2, "hear-a1"], [4.0, "hear-a2"], [4.8, "hear-a3"], [5.4, "hear-b1"], [6.1, "choose"], [7.2, "voted"]],
    look: [[0, at(box("in"), Z)], [1.8, at(box("in"), Z)], [2.6, { y: 400, z: 1.5 }]],
    taps: [tap(3.0, box("pair")), tap(5.1, box("hear-a3")), tap(7.0, box("choose"))],
  },
  {
    vo: "t4-13", duration: len("t4-13"), min: 5.8, part: 4, title: "Win the licence",
    text: "The producer picks the winner from the fans' top 10. | That could be you!",
    shots: [[0, "won-top"], [2.6, "won"]],
    look: [[0, WHOLE], [2.4, WHOLE], [3.4, at(box("won"), Z)]],
    taps: [],
  },
  {
    vo: "t4-14", duration: len("t4-14"), text: "",
    card: <TutorialEnd line="Want to practise first?" cta="Challenges → Try the recorder" />,
  },
];

export const enterFrames = tutorialFrames(enterScenes);
export const EnterTutorial: React.FC = () => <PhoneTutorial scenes={enterScenes} parts={PARTS} dir="enter" />;
