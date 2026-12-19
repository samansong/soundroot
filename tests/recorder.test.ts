// The recorder's sound engine: timing, take joining, mixing.
import test from "node:test";
import assert from "node:assert/strict";
import { CHIRP_GAP_S, CHIRPS, chirp, deEss, filter, limit, loudness, master, measureDelay, processVoice, STYLES, type StyleId } from "../src/lib/recorder/dsp.ts";
import { assignTake, copyDelay, makeClips, makeSections, type TakeInfo } from "../src/lib/recorder/arrange.ts";

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const noise = (n: number, a: number) => Float32Array.from({ length: n }, () => rnd() * a);
const rms = (x: Float32Array, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
const dB = (v: number) => 20 * Math.log10(v);
/** Sung-ish phrases (harmonics at 180 Hz) with gaps of room noise. */
function voice(rate: number, secs: number, amp: number, room = 0.0015) {
  const x = noise(rate * secs, room);
  for (let i = 0; i < x.length; i++) { const t = i / rate; if (t % 3 < 2) for (let h = 1; h < 9; h++) x[i] += (amp / h) * Math.sin(2 * Math.PI * 180 * h * t); }
  return x;
}

test("timing check finds the headphone delay, even faint and noisy, and refuses to guess", () => {
  for (const rate of [44100, 48000]) for (const [delay, level] of [[0.043, 0.2], [0.287, 0.02], [0.61, 0.05]]) {
    const rec = noise(rate * (CHIRPS * CHIRP_GAP_S + 1), 0.004), c = chirp(rate);
    for (let k = 0; k < CHIRPS; k++) { const at = Math.round((k * CHIRP_GAP_S + delay) * rate); for (let i = 0; i < c.length; i++) rec[at + i] += c[i] * level; }
    const r = measureDelay(rec, rate);
    assert.ok(r && Math.abs(r.delay - delay) < 0.001, `${rate} ${delay}: ${r?.delay}`);
  }
  assert.equal(measureDelay(noise(48000 * 7, 0.05), 48000), null);
  assert.equal(measureDelay(voice(48000, 7, 0.2), 48000), null);
});

test("loudness follows the standard: a -23 dBFS 1 kHz stereo tone reads -23 LUFS", () => {
  const t = Float32Array.from({ length: 48000 * 5 }, (_, i) => 10 ** (-23 / 20) * Math.sin((2 * Math.PI * 1000 * i) / 48000));
  assert.ok(Math.abs(loudness([t, t], 48000) + 23) < 0.6, String(loudness([t, t], 48000)));
  assert.equal(loudness([new Float32Array(48000)], 48000), -Infinity);
});

test("every style evens out quiet and loud takes, cleans the gaps and keeps the timing", () => {
  const rate = 48000;
  for (const id of Object.keys(STYLES) as StyleId[]) {
    const out = [0.02, 0.3].map((a) => processVoice(voice(rate, 9, a), rate, id));
    for (const x of out) {
      assert.equal(x.length, rate * 9);
      assert.ok(x.every((v) => Math.abs(v) <= 0.72), `${id} peaks`);
      assert.ok(Math.abs(loudness([x], rate) + 18) < 2, `${id} loudness ${loudness([x], rate)}`);
    }
    const x = out[1];
    assert.ok(dB(rms(x, rate * 0.5, rate * 1.5)) - dB(rms(x, rate * 2.5, rate * 2.9)) > 45, `${id} gap`);
    const first = x.slice(rate * 2.9, rate * 3.1).findIndex((v) => Math.abs(v) > 0.05);
    assert.ok(Math.abs(first / rate - 0.1) < 0.006, `${id} onset moved: ${first / rate}`);
    assert.equal(rms(processVoice(noise(rate * 4, 0.002), rate, id)), 0, `${id}: an empty take must stay silent`);
  }
});

test("de-esser turns down hiss and leaves the body alone", () => {
  const rate = 48000, n = rate;
  const body = Float32Array.from({ length: n }, (_, i) => 0.2 * Math.sin((2 * Math.PI * 220 * i) / rate)), b2 = body.slice();
  deEss(b2, rate);
  assert.ok(Math.abs(dB(rms(b2) / rms(body))) < 0.2);
  const s = filter(noise(n, 0.3), rate, { type: "hp", f: 6000 }), s2 = s.slice();
  deEss(s2, rate);
  assert.ok(dB(rms(s2) / rms(s)) < -4);
});

test("the finished song is loud enough and never clips", () => {
  const rate = 44100;
  for (const a of [0.02, 0.2, 1.5]) {
    const l = voice(rate, 12, a, a / 10), r = l.slice();
    master([l, r], rate);
    assert.ok(l.every((v) => Math.abs(v) <= 10 ** (-1.2 / 20) + 1e-4));
    assert.ok(Math.abs(loudness([l, r], rate) + 11) < 1.6, `${a}: ${loudness([l, r], rate)}`);
  }
  const spike = new Float32Array(44100).fill(0.1); spike[20000] = 4;
  limit([spike], -1);
  assert.ok(Math.max(...spike) <= 10 ** (-1 / 20) + 1e-4);
  assert.ok(spike[10000] > 0.099);
});

test("song parts follow the tempo and cover the whole beat", () => {
  const s = makeSections(100, 100); // eight bars = 19.2 s
  assert.deepEqual(s.map((x) => Math.round(x.start * 10) / 10), [0, 19.2, 38.4, 57.6, 76.8]);
  assert.equal(s.at(-1)!.end, 100);
  assert.equal(makeSections(80, 100).length, 4);
  assert.equal(makeSections(5, 0).length, 1);
});

test("retakes replace the right parts and cuts land in the silence between words", () => {
  const sec = makeSections(57.6, 100);
  const whole: TakeInfo = { id: "a", lane: "lead", start: -0.5, from: 0, end: 57 };
  let chosen = assignTake(sec, [], whole);
  assert.deepEqual(chosen, ["a", "a", "a"]);
  const redo: TakeInfo = { id: "b", lane: "lead", start: 16.8, from: 19.2, end: 39.6 };
  chosen = assignTake(sec, chosen, redo);
  assert.deepEqual(chosen, ["a", "b", "a"], "a few words into part three don't replace it");
  assert.deepEqual(assignTake(sec, [null, null, null], { ...redo, end: 24 }), [null, "b", null]);
  const takes = new Map([whole, redo].map((t) => [t.id, t]));
  const clips = makeClips("lead", sec, chosen, takes, 0.6, (_, t) => (Math.abs(t - 18.9) < 0.05 || Math.abs(t - 38.7) < 0.05 ? 0 : 0.2));
  assert.deepEqual(clips.map((c) => c.takeId), ["a", "b", "a"]);
  assert.ok(Math.abs(clips[1].from - 18.9) < 0.06 && clips[0].to === clips[1].from);
  assert.ok(Math.abs(clips[2].from - 38.7) < 0.06 && clips[1].to === clips[2].from);
  assert.equal(makeClips("lead", sec, ["a", null, "a"], takes, 0.6, () => 0).length, 2);
});

test("takes sung over the tagged copy land in the right place on the clean beat", () => {
  // The same looping music at two qualities, the copy starting late and with chimes on it.
  const music = (t: number) => (t < 0 ? 0 : Math.sin(2 * Math.PI * 55 * t) * Math.exp(-((t % 0.6) * 8)) + 0.4 * Math.sin(2 * Math.PI * (220 + 110 * (Math.floor(t / 1.2) % 4)) * t) * Math.exp(-((t % 0.3) * 6)));
  for (const late of [0, 0.0505, -0.026]) {
    const a = Float32Array.from({ length: 44100 * 20 }, (_, i) => 0.5 * music(i / 44100));
    const b = Float32Array.from({ length: 48000 * 20 }, (_, i) => { const t = i / 48000; return 0.3 * music(t - late) + (t % 9 > 4 && t % 9 < 4.4 ? 0.12 * Math.sin(2 * Math.PI * 1568 * t) : 0); });
    const d = copyDelay(a, 44100, b, 48000);
    assert.ok(Math.abs(d - late) < 0.0006, `${late}: ${d}`);
  }
  assert.equal(copyDelay(noise(44100 * 10, 0.3), 44100, noise(44100 * 10, 0.3), 44100), 0); // unrelated audio: leave it alone
});
