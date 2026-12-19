// Song parts and which take plays where. Times are seconds in the song.
export type Section = { start: number; end: number };
export type Lane = "lead" | "adlib";
/** `start` is where the take's first sample belongs in the song, already corrected for the headphone delay. */
export type TakeInfo = { id: string; lane: Lane; start: number; end: number; from: number };
export type Clip = { takeId: string; lane: Lane; from: number; to: number };

/** Parts of eight bars, following the beat's tempo. A short leftover joins the part before it. */
export function makeSections(duration: number, bpm: number): Section[] {
  const len = (60 / (bpm >= 40 && bpm <= 240 ? bpm : 100)) * 4 * 8, out: Section[] = [];
  for (let t = 0; t < duration - 0.5; t += len) out.push({ start: t, end: Math.min(duration, t + len) });
  const last = out[out.length - 1];
  if (out.length > 1 && last.end - last.start < len / 2) { out.pop(); out[out.length - 1].end = duration; }
  return out;
}

/** The parts a fresh take should now play in: those it mostly covers, plus empty ones it reaches into. */
export function assignTake(sections: Section[], chosen: (string | null)[], take: TakeInfo): (string | null)[] {
  return sections.map((s, i) => {
    const part = (Math.min(s.end, take.end) - Math.max(s.start, take.from)) / (s.end - s.start);
    return part >= 0.5 || (!chosen[i] && part > 0.1) ? take.id : chosen[i] ?? null;
  });
}

type Level = (takeId: string, time: number) => number;

/** Joins the chosen takes. Where two takes meet, the cut moves to the quietest moment within a beat, so no word is chopped. */
export function makeClips(lane: Lane, sections: Section[], chosen: (string | null)[], takes: Map<string, TakeInfo>, beat: number, level: Level): Clip[] {
  const clips: Clip[] = [];
  sections.forEach((s, i) => {
    const t = chosen[i] ? takes.get(chosen[i]!) : undefined;
    if (!t) return;
    const prev = clips[clips.length - 1], joined = prev && chosen[i - 1];
    if (joined && prev.takeId === t.id) { prev.to = Math.min(t.end, s.end + beat * 2); return; }
    const to = Math.min(t.end, s.end + beat * 2); // let the last word ring out
    let from = Math.max(t.start, s.start - beat);
    if (joined) {
      const p = takes.get(prev.takeId)!;
      const lo = Math.max(s.start - beat, t.start), hi = Math.min(s.start + beat, t.end);
      if (p.end <= lo) from = lo;
      else {
        let best = Infinity;
        for (let x = lo; x <= Math.min(hi, p.end); x += 0.01) {
          const v = level(p.id, x) + level(t.id, x) + Math.abs(x - s.start) * 0.002;
          if (v < best) { best = v; from = x; }
        }
      }
      prev.to = Math.min(prev.to, from);
    }
    if (to - from > 0.05) clips.push({ takeId: t.id, lane, from, to });
  });
  return clips.filter((c) => c.to - c.from > 0.05);
}

/** Mono at 6 kHz: plenty for lining up two copies of the same music, and quick to compare. */
function coarse(x: Float32Array, rate: number) {
  const step = rate / 6000, out = new Float32Array(Math.floor(x.length / step));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step));
    let s = 0;
    for (let j = a; j < b; j++) s += x[j];
    out[i] = s / (b - a);
  }
  return out;
}

/**
 * How many seconds later the music sits in `copy` than in `original`. Compressed files start with a sliver of silence that
 * differs from file to file, which would push a voice recorded over one of them off the beat of the other.
 */
export function copyDelay(original: Float32Array, rateA: number, copy: Float32Array, rateB: number): number {
  const a = coarse(original, rateA), b = coarse(copy, rateB), reach = 900, len = Math.min(60_000, Math.min(a.length, b.length) - reach * 2);
  if (len < 6000) return 0;
  const from = reach + Math.floor((Math.min(a.length, b.length) - reach * 2 - len) / 3);
  let ea = 0, best = 0, at = 0;
  for (let i = 0; i < len; i++) ea += a[from + i] ** 2;
  for (let lag = -reach; lag <= reach; lag++) {
    let s = 0, eb = 0;
    for (let i = 0; i < len; i++) { const v = b[from + i + lag]; s += a[from + i] * v; eb += v * v; }
    const r = s / Math.sqrt(ea * eb || 1);
    if (r > best) { best = r; at = lag; }
  }
  return best > 0.5 ? at / 6000 : 0;
}
