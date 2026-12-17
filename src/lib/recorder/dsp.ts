// Sound processing for the in-browser recorder. Plain maths on Float32Arrays (no Web Audio), so it runs in a
// worker, behaves the same in every browser and can be tested in Node. Nothing in here shifts the audio in time.

const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-9));
const lin = (d: number) => 10 ** (d / 20);

export const toInt16 = (x: Float32Array) => Int16Array.from(x, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
export const toFloat = (x: Int16Array) => Float32Array.from(x, (v) => v / 32768);

// ---------------- Filters (RBJ cookbook)
type Kind = "hp" | "lp" | "peak" | "high" | "low";
export type Eq = { type: Kind; f: number; g?: number; q?: number };

function coeffs(rate: number, { type, f, g = 0, q = 0.707 }: Eq) {
  const w = (2 * Math.PI * Math.min(f, rate * 0.45)) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (g / 40), s = 2 * Math.sqrt(A) * al;
  const [b0, b1, b2, a0, a1, a2] =
    type === "hp" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al]
    : type === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al]
    : type === "peak" ? [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A]
    : type === "high" ? [A * (A + 1 + (A - 1) * c + s), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - s), A + 1 - (A - 1) * c + s, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - s]
    : [A * (A + 1 - (A - 1) * c + s), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - s), A + 1 + (A - 1) * c + s, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - s];
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** Filters in place. */
export function filter(x: Float32Array, rate: number, eq: Eq) {
  const [b0, b1, b2, a1, a2] = coeffs(rate, eq);
  let z1 = 0, z2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = b0 * v + z1;
    z1 = b1 * v - a1 * y + z2;
    z2 = b2 * v - a2 * y;
    x[i] = y;
  }
  return x;
}

// ---------------- Loudness (ITU-R BS.1770, gated), in LUFS
export function loudness(channels: Float32Array[], rate: number) {
  const hop = Math.round(rate * 0.1), n = channels[0].length, hops = Math.max(1, Math.floor(n / hop));
  const pow = new Float64Array(hops);
  for (const ch of channels) {
    const k = filter(filter(ch.slice(), rate, { type: "high", f: 1500, g: 4 }), rate, { type: "hp", f: 38, q: 0.5 });
    for (let h = 0; h < hops; h++) {
      let s = 0;
      const end = Math.min(n, (h + 1) * hop);
      for (let i = h * hop; i < end; i++) s += k[i] * k[i];
      pow[h] += s / hop;
    }
  }
  const blocks: number[] = [];
  for (let h = 0; h < Math.max(1, hops - 3); h++) { let s = 0, c = 0; for (let j = h; j < Math.min(hops, h + 4); j++) { s += pow[j]; c++; } blocks.push(s / c); }
  const L = (p: number) => -0.691 + 10 * Math.log10(Math.max(p, 1e-12));
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const loud = blocks.filter((p) => L(p) > -70);
  if (!loud.length) return -Infinity;
  const gate = L(mean(loud)) - 10;
  return L(mean(loud.filter((p) => L(p) > gate)));
}

// ---------------- Dynamics
/** Multiplies by a gain curve given at block edges, moving smoothly between them. */
function applyGain(chs: Float32Array[], edges: Float32Array, block: number) {
  for (const x of chs) for (let i = 0; i < x.length; i++) {
    const b = Math.floor(i / block), t = (i - b * block) / block;
    x[i] *= edges[b] + (edges[b + 1] - edges[b]) * t;
  }
}

function frameDb(x: Float32Array, block: number) {
  const out = new Float32Array(Math.ceil(x.length / block));
  for (let b = 0; b < out.length; b++) {
    let s = 0; const end = Math.min(x.length, (b + 1) * block);
    for (let i = b * block; i < end; i++) s += x[i] * x[i];
    out[b] = db(Math.sqrt(s / (end - b * block)));
  }
  return out;
}

/** Turns the room down between phrases. Opens slightly early so the first consonant survives. Returns the noise floor in dB. */
export function gate(x: Float32Array, rate: number, depthDb = 18) {
  const block = Math.round(rate * 0.01), lv = frameDb(x, block), n = lv.length;
  const sorted = Float32Array.from(lv).sort();
  const floor = sorted[Math.floor(n * 0.1)] ?? -90, top = sorted[Math.floor(n * 0.95)] ?? -90;
  if (top - floor < 12) return { floor, top }; // steady sound or only noise: nothing to separate
  const open = Math.min(floor + 10, top - 18 > floor ? top - 18 : floor + (top - floor) * 0.4), close = open - 4;
  const on = new Uint8Array(n);
  let hold = 0, state = false;
  for (let b = 0; b < n; b++) {
    if (lv[b] > (state ? close : open)) { state = true; hold = 18; } else if (--hold <= 0) state = false;
    on[b] = state ? 1 : 0;
  }
  for (let b = 0; b < n - 4; b++) if (on[b + 4]) on[b] = 1;
  const edges = new Float32Array(n + 1), low = lin(-depthDb);
  let g = low;
  for (let b = 0; b <= n; b++) { const want = on[Math.min(b, n - 1)] ? 1 : low; g = want > g ? g + (want - g) * 0.6 : g + (want - g) * 0.12; edges[b] = g; }
  applyGain([x], edges, block);
  return { floor, top };
}

export type Comp = { thr: number; ratio: number; att: number; rel: number };
export function compress(x: Float32Array, rate: number, { thr, ratio, att, rel }: Comp) {
  const a = Math.exp(-1 / (rate * att)), r = Math.exp(-1 / (rate * rel)), d = Math.exp(-1 / (rate * 0.005));
  let env = 0, red = 0;
  for (let i = 0; i < x.length; i++) {
    env = Math.max(Math.abs(x[i]), env * d);
    const over = db(env) - thr;
    const want = over > 0 ? over * (1 - 1 / ratio) : 0;
    const k = want > red ? a : r;
    red = want + (red - want) * k;
    if (red > 0.01) x[i] *= lin(-red);
  }
}

/** Softens harsh "s" sounds: only the top end is turned down, and only while it sticks out. */
export function deEss(x: Float32Array, rate: number, maxDb = 8) {
  const hi = filter(x.slice(), rate, { type: "hp", f: 5500 });
  const r = Math.exp(-1 / (rate * 0.04)), slow = Math.exp(-1 / (rate * 0.3));
  let eh = 0, ef = 0, red = 0;
  const att = 1 - Math.exp(-1 / (rate * 0.002));
  for (let i = 0; i < x.length; i++) {
    eh = Math.max(Math.abs(hi[i]), eh * r); ef = Math.max(Math.abs(x[i]), ef * slow);
    const over = ef > 1e-4 ? db(eh / ef) + 9 : 0;
    const want = Math.min(maxDb, Math.max(0, over));
    red += (want - red) * (want > red ? att : att * 0.1);
    x[i] -= hi[i] * (1 - lin(-red));
  }
}

/** Keeps every sample under the ceiling, easing in before a peak and out after it. */
export function limit(chs: Float32Array[], ceilingDb = -1) {
  const block = 64, n = Math.ceil(chs[0].length / block), ceil = lin(ceilingDb), need = new Float32Array(n);
  for (let b = 0; b < n; b++) {
    let p = 0; const end = Math.min(chs[0].length, (b + 1) * block);
    for (const x of chs) for (let i = b * block; i < end; i++) { const v = Math.abs(x[i]); if (v > p) p = v; }
    need[b] = p > ceil ? ceil / p : 1;
  }
  const e = new Float32Array(n + 1);
  for (let b = 0; b <= n; b++) e[b] = Math.min(need[Math.max(0, b - 1)], need[Math.min(n - 1, b)]);
  for (let b = n - 1; b >= 0; b--) e[b] = Math.min(e[b], e[b + 1] * 1.12);
  for (let b = 1; b <= n; b++) e[b] = Math.min(e[b], e[b - 1] * 1.004);
  applyGain(chs, e, block);
}

// ---------------- The styles
export type StyleId = "clean" | "warm" | "afro" | "drill";
export type Style = {
  name: string; blurb: string; hp: number; eq: Eq[]; comp: Comp[]; drive: number;
  voiceDb: number; reverb: number; decay: number; echo: number; beats: number; feedback: number;
};
export const STYLES: Record<StyleId, Style> = {
  clean: {
    name: "Clean", blurb: "Clear and natural", hp: 90, drive: 0, voiceDb: 0, reverb: 0.1, decay: 1.1, echo: 0.04, beats: 0.5, feedback: 0.2,
    eq: [{ type: "peak", f: 280, g: -2.5, q: 1 }, { type: "peak", f: 3200, g: 2.5, q: 0.9 }, { type: "high", f: 10000, g: 2 }],
    comp: [{ thr: -16, ratio: 4, att: 0.004, rel: 0.08 }, { thr: -22, ratio: 2, att: 0.02, rel: 0.2 }],
  },
  warm: {
    name: "Warm", blurb: "Full and smooth, for singing", hp: 75, drive: 1.6, voiceDb: 0, reverb: 0.2, decay: 2, echo: 0.06, beats: 1, feedback: 0.25,
    eq: [{ type: "low", f: 190, g: 2 }, { type: "peak", f: 450, g: -2, q: 1 }, { type: "peak", f: 2600, g: 1.5, q: 0.8 }, { type: "high", f: 9000, g: 0.5 }],
    comp: [{ thr: -18, ratio: 3, att: 0.01, rel: 0.12 }, { thr: -23, ratio: 2, att: 0.03, rel: 0.25 }],
  },
  afro: {
    name: "Afrobeats", blurb: "Bright with a bouncing echo", hp: 100, drive: 1.2, voiceDb: 0.5, reverb: 0.16, decay: 1.6, echo: 0.16, beats: 0.75, feedback: 0.35,
    eq: [{ type: "peak", f: 300, g: -3, q: 1 }, { type: "peak", f: 3500, g: 3, q: 0.9 }, { type: "high", f: 9500, g: 3.5 }],
    comp: [{ thr: -18, ratio: 5, att: 0.003, rel: 0.07 }, { thr: -23, ratio: 2.5, att: 0.015, rel: 0.18 }],
  },
  drill: {
    name: "Drill", blurb: "Dry, hard and up front", hp: 110, drive: 2.6, voiceDb: 1, reverb: 0.06, decay: 0.8, echo: 0.07, beats: 0.5, feedback: 0.15,
    eq: [{ type: "peak", f: 350, g: -3.5, q: 1 }, { type: "peak", f: 2200, g: 2.5, q: 1 }, { type: "peak", f: 4500, g: 2.5, q: 1 }, { type: "high", f: 10000, g: 1.5 }],
    comp: [{ thr: -20, ratio: 6, att: 0.002, rel: 0.05 }, { thr: -24, ratio: 3, att: 0.01, rel: 0.12 }],
  },
};

export const VOICE_LUFS = -18;

function gainTo(x: Float32Array, rate: number, target: number, maxDb: number) {
  const l = loudness([x], rate);
  if (!isFinite(l)) return false;
  const g = lin(Math.min(maxDb, target - l));
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return true;
}

/** One raw take in, the same take out: cleaned, evened out, shaped and brought to a known loudness. Same length. */
export function processVoice(raw: Float32Array, rate: number, id: StyleId): Float32Array {
  const s = STYLES[id], x = raw.slice();
  filter(filter(x, rate, { type: "hp", f: s.hp }), rate, { type: "hp", f: s.hp });
  const { floor, top } = gate(x, rate);
  // Nobody sang on this take: don't lift the room noise into the song.
  if (top < -55 || (top - floor < 8 && top < -42)) return x.fill(0);
  gainTo(x, rate, -20, 36);
  for (const e of s.eq) filter(x, rate, e);
  deEss(x, rate);
  for (const c of s.comp) compress(x, rate, c);
  if (s.drive) for (let i = 0, d = s.drive; i < x.length; i++) x[i] = Math.tanh(x[i] * d) / d;
  gainTo(x, rate, VOICE_LUFS, 24);
  limit([x], -3);
  return x;
}

/** Final loudness for the finished song, in place. Never pushes peaks more than 7 dB into the limiter. */
export function master(chs: Float32Array[], rate: number, target = -11) {
  const l = loudness(chs, rate);
  if (!isFinite(l)) return;
  let peak = 0;
  for (const x of chs) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > peak) peak = v; }
  const g = lin(Math.min(target - l, 6 - db(peak)));
  for (const x of chs) for (let i = 0; i < x.length; i++) x[i] *= g;
  limit(chs, -1.2);
}

// ---------------- Timing check: short sweeps played through the headphones and heard by the microphone
export const CHIRP_S = 0.06, CHIRPS = 6, CHIRP_GAP_S = 1, MAX_DELAY_S = 0.8;

export function chirp(rate: number) {
  const n = Math.round(rate * CHIRP_S), out = new Float32Array(n), f0 = 1000, f1 = 5000;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    out[i] = Math.sin(2 * Math.PI * (f0 * t + ((f1 - f0) * t * t) / (2 * CHIRP_S))) * Math.sin((Math.PI * i) / n) ** 2;
  }
  return out;
}

const decimate = (x: Float32Array, rate: number, k: number) => {
  const f = filter(filter(x.slice(), rate, { type: "lp", f: 6500 }), rate, { type: "lp", f: 6500 });
  return Float32Array.from({ length: Math.floor(x.length / k) }, (_, i) => f[i * k]);
};

/**
 * Finds how long sound takes to go out of the headphones and back in through the microphone.
 * `rec` starts at the moment the first sweep was scheduled. Returns null unless most sweeps agree.
 */
export function measureDelay(rec: Float32Array, rate: number): { delay: number; heard: number } | null {
  const k = Math.max(1, Math.floor(rate / 16000)), r = rate / k;
  const x = decimate(rec, rate, k), tpl = decimate(chirp(rate), rate, k);
  let te = 0; for (const v of tpl) te += v * v;
  const found: number[] = [];
  for (let c = 0; c < CHIRPS; c++) {
    const from = Math.round(c * CHIRP_GAP_S * r), lags = Math.round(MAX_DELAY_S * r);
    let best = 0, at = -1;
    for (let l = 0; l < lags && from + l + tpl.length <= x.length; l++) {
      let s = 0, e = 0;
      for (let i = 0; i < tpl.length; i++) { const v = x[from + l + i]; s += v * tpl[i]; e += v * v; }
      const score = e > 1e-9 ? Math.abs(s) / Math.sqrt(e * te) : 0; // 1 = exactly our sweep
      if (score > best) { best = score; at = l; }
    }
    if (best > 0.4) found.push(at / r);
  }
  if (found.length < 3) return null;
  found.sort((a, b) => a - b);
  const mid = found[found.length >> 1], near = found.filter((d) => Math.abs(d - mid) < 0.004);
  if (near.length < 3 || near.length < found.length * 0.6) return null;
  return { delay: near.reduce((a, b) => a + b, 0) / near.length, heard: near.length };
}
