// Puts the finished takes on the beat. The same graph plays the live preview and renders the final song.
import type { Clip } from "../../lib/recorder/arrange.ts";
import { STYLES } from "../../lib/recorder/dsp.ts";
import type { Mix, Take } from "./store";

const lin = (d: number) => 10 ** (d / 20);
const FADE = 0.015;

export type Scene = {
  beat: AudioBuffer;
  beatLufs: number;
  bpm: number;
  length: number; // seconds of song
  fade?: boolean; // fade out when the song ends before the beat does
  clips: Clip[];
  takes: Map<string, Take>;
  voices: Map<string, AudioBuffer>; // processed takes, or the untouched ones for "before"
  mix: Mix;
  raw?: boolean;
};

/** A room, made from fading noise. Seeded, so the preview and the final song are identical. */
function room(ctx: BaseAudioContext, secs: number) {
  const n = Math.round(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate);
  let s = 12345;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let e = 0;
    for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = ((s / 2147483647) * 2 - 1) * 10 ** ((-3 * i) / n) * Math.min(1, i / (ctx.sampleRate * 0.012)); e += d[i] * d[i]; }
    const g = 1 / Math.sqrt(e);
    for (let i = 0; i < n; i++) d[i] *= g;
  }
  return b;
}

const eq = (ctx: BaseAudioContext, type: BiquadFilterType, f: number, gain = 0, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.gain.value = gain; n.Q.value = q; return n; };
const gain = (ctx: BaseAudioContext, v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };

/** Starts the song at `offset` seconds when the clock reads `when`. Returns live controls. */
export function playScene(ctx: BaseAudioContext, out: AudioNode, s: Scene, when: number, offset: number) {
  const style = STYLES[s.mix.style], sources: AudioScheduledSourceNode[] = [];
  const bus = gain(ctx, 1), end = when + s.length - offset;
  bus.connect(out);
  if (s.fade && s.length < s.beat.duration - 0.1) {
    const from = Math.max(when, end - 4);
    bus.gain.setValueAtTime(Math.min(1, (end - from) / 4), from);
    bus.gain.linearRampToValueAtTime(0, end);
  }

  // The beat, with a small dip where the voice sits.
  const beat = ctx.createBufferSource(), dip = eq(ctx, "peaking", 2500, s.raw || !s.clips.length ? 0 : -2.5, 0.8);
  beat.buffer = s.beat;
  beat.connect(dip).connect(bus);
  beat.start(when, offset);
  beat.stop(end);
  sources.push(beat);

  // Voices were brought to -18 LUFS; place them against this beat's own loudness.
  const base = (isFinite(s.beatLufs) ? s.beatLufs : -14) + 18 - 1 + style.voiceDb;
  const level = (m: Mix) => ({ lead: lin(base + m.voice), adlib: lin(base - 6 + m.voice + m.adlib) });
  const lead = gain(ctx, 1), adlib = gain(ctx, 1), dry = gain(ctx, 1);
  lead.connect(dry); adlib.connect(dry); dry.connect(bus);

  const verbSend = gain(ctx, 0), echoSend = gain(ctx, 0);
  if (!s.raw) {
    const verb = ctx.createConvolver();
    verb.normalize = false;
    verb.buffer = room(ctx, style.decay);
    dry.connect(verbSend).connect(eq(ctx, "highpass", 350)).connect(verb).connect(eq(ctx, "lowpass", 7500)).connect(bus);
    const time = (60 / s.bpm) * style.beats, delay = ctx.createDelay(2), back = gain(ctx, style.feedback), tone = eq(ctx, "lowpass", 3500), thin = eq(ctx, "highpass", 400);
    delay.delayTime.value = Math.min(1.9, time);
    dry.connect(echoSend).connect(thin).connect(delay).connect(tone).connect(bus);
    tone.connect(back).connect(delay);
  }

  const smooth = (p: AudioParam, v: number, now: boolean) => { if (now) p.value = v; else p.setTargetAtTime(v, ctx.currentTime, 0.03); };
  const set = (m: Mix, now = false) => {
    const l = level(m);
    smooth(lead.gain, l.lead, now); smooth(adlib.gain, l.adlib, now);
    smooth(verbSend.gain, style.reverb * m.fx, now); smooth(echoSend.gain, style.echo * m.fx, now);
  };
  set(s.mix, true);

  const shift = s.mix.nudge / 1000;
  for (const c of s.clips) {
    const t = s.takes.get(c.takeId), buf = s.voices.get(c.takeId);
    if (!t || !buf) continue;
    const from = Math.max(c.from, t.start), to = Math.min(c.to, t.start + buf.duration);
    let at = when + from + shift - offset, skip = from - t.start, len = to - from;
    if (at < when) { const cut = when - at; at = when; skip += cut; len -= cut; }
    if (len < FADE * 2) continue;
    // Ad-libs go wide: one copy each side, the second a touch later. The lead stays in the middle.
    const spots = c.lane === "adlib" && !s.raw ? [{ pan: -0.6, at, g: 0.75 }, { pan: 0.6, at: at + 0.014, g: 0.75 }] : [{ pan: 0, at, g: 1 }];
    for (const spot of spots) {
      const n = ctx.createBufferSource(), env = ctx.createGain(), p = ctx.createStereoPanner(), stop = spot.at + len;
      n.buffer = buf;
      p.pan.value = spot.pan;
      env.gain.setValueAtTime(0, spot.at);
      env.gain.linearRampToValueAtTime(spot.g, spot.at + FADE);
      env.gain.setValueAtTime(spot.g, stop - FADE);
      env.gain.linearRampToValueAtTime(0, stop);
      n.connect(env).connect(p).connect(c.lane === "adlib" ? adlib : lead);
      n.start(spot.at, skip, len);
      sources.push(n);
    }
  }
  return {
    set,
    ended: beat,
    stop() { for (const n of sources) { n.onended = null; try { n.stop(); } catch { /* not started */ } } bus.disconnect(); },
  };
}

export async function renderScene(s: Scene): Promise<{ left: Float32Array; right: Float32Array; rate: number }> {
  const rate = 44100, ctx = new OfflineAudioContext(2, Math.ceil(s.length * rate), rate);
  playScene(ctx, ctx.destination, s, 0, 0);
  const b = await ctx.startRendering();
  return { left: b.getChannelData(0), right: b.getChannelData(1), rate };
}

/** A plain drum loop for trying the recorder without joining a challenge. */
export function practiceBeat(ctx: BaseAudioContext, secs = 64, bpm = 100): AudioBuffer {
  const r = ctx.sampleRate, b = ctx.createBuffer(1, Math.round(secs * r), r), d = b.getChannelData(0), step = 60 / bpm / 4;
  const hit = (t: number, len: number, f: (x: number) => number) => { const a = Math.round(t * r); for (let i = 0; i < len * r && a + i < d.length; i++) d[a + i] += f(i / r); };
  const notes = [55, 65.41, 49, 58.27];
  for (let i = 0; i * step < secs; i++) {
    const t = i * step, s = i % 16;
    if ([0, 6, 10].includes(s)) hit(t, 0.25, (x) => 0.55 * Math.sin(2 * Math.PI * (48 * x + 9 * (1 - Math.exp(-x * 30)) / 3)) * Math.exp(-x * 14));
    if ([4, 12].includes(s)) hit(t, 0.18, (x) => (0.22 * (Math.random() * 2 - 1) + 0.12 * Math.sin(1200 * x)) * Math.exp(-x * 22));
    if (s % 2 === 0) hit(t, 0.04, (x) => 0.07 * (Math.random() * 2 - 1) * Math.exp(-x * 90));
    if ([0, 3, 8, 11].includes(s)) { const f = notes[Math.floor(i / 16) % 4] * 2; hit(t, 0.3, (x) => 0.14 * Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 6)); }
  }
  return b;
}
