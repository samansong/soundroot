// Microphone capture on the same clock as playback, so every sample's place in the song is known exactly.
import { CHIRP_GAP_S, CHIRPS, chirp, MAX_DELAY_S, measureDelay } from "../../lib/recorder/dsp.ts";

type Chunk = { at: number; d: Float32Array };
export class MicError extends Error {}

export function micProblem(): string | null {
  if (typeof window === "undefined") return null;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined")
    return "This browser can't record. If you opened the link inside WhatsApp, TikTok or Instagram, open it in Chrome or Safari instead.";
  return null;
}

export class Mic {
  level = 0; // loudest sample since it was last read
  latency: number;
  onlost: (() => void) | null = null;
  private keep: Chunk[] | null = null;
  private latest = 0;
  private closed = false;

  private constructor(readonly ctx: AudioContext, private stream: MediaStream, private tap: AudioWorkletNode, private src: MediaStreamAudioSourceNode) {
    const inS = (stream.getAudioTracks()[0]?.getSettings() as { latency?: number }).latency ?? 0.01;
    this.latency = (ctx.outputLatency || ctx.baseLatency || 0.02) + inS + 0.005; // a first guess until the timing check runs
    tap.port.onmessage = ({ data }: MessageEvent<Chunk>) => {
      for (const v of data.d) { const a = Math.abs(v); if (a > this.level) this.level = a; }
      this.latest = data.at + data.d.length;
      this.keep?.push(data);
    };
    const lost = () => { if (!this.closed) this.onlost?.(); };
    stream.getAudioTracks()[0]?.addEventListener("ended", lost);
    ctx.addEventListener("statechange", () => { if (ctx.state !== "running") lost(); });
  }

  static async open(deviceId?: string): Promise<Mic> {
    const problem = micProblem();
    if (problem) throw new MicError(problem);
    // Tells iPhones that this page plays and records at once (otherwise playback can drop to the earpiece).
    const session = (navigator as any).audioSession;
    if (session) try { session.type = "play-and-record"; } catch { /* older Safari */ }
    let stream: MediaStream;
    try {
      // Phone-call processing (echo, noise and volume control) ruins singing, so it is all off.
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(deviceId ? { deviceId: { exact: deviceId } } : {}) } });
    } catch (e: any) {
      throw new MicError(
        e?.name === "NotAllowedError" ? "The microphone is blocked. Allow it for this site in your browser settings, then try again."
        : e?.name === "NotFoundError" ? "We can't find a microphone. Plug one in and try again."
        : "We couldn't start the microphone. Close other apps that may be using it, then try again.");
    }
    const ctx = new AudioContext({ latencyHint: "interactive" });
    try {
      await ctx.resume();
      await ctx.audioWorklet.addModule("/recorder-worklet.js");
      const tap = new AudioWorkletNode(ctx, "mic-tap", { numberOfInputs: 1, numberOfOutputs: 1 });
      const src = ctx.createMediaStreamSource(stream), mute = ctx.createGain();
      mute.gain.value = 0;
      src.connect(tap).connect(mute).connect(ctx.destination);
      return new Mic(ctx, stream, tap, src);
    } catch {
      stream.getTracks().forEach((t) => t.stop()); void ctx.close();
      throw new MicError("We couldn't start the recorder. Reload the page and try again.");
    }
  }

  takeLevel() { const v = this.level; this.level = 0; return v; }
  arm() { this.keep = []; }

  /** Everything heard between two moments on the audio clock. Any dropout becomes silence, so the rest stays in time. */
  async collect(from: number, to: number): Promise<Float32Array> {
    const rate = this.ctx.sampleRate, a = Math.round(from * rate), b = Math.round(to * rate);
    for (let i = 0; i < 40 && this.latest < b && this.ctx.state === "running"; i++) await new Promise((r) => setTimeout(r, 25));
    const chunks = this.keep ?? [];
    this.keep = null;
    const end = Math.min(b, this.latest), out = new Float32Array(Math.max(0, end - a));
    for (const c of chunks) {
      const at = c.at - a, skip = Math.max(0, -at);
      if (skip < c.d.length && at < out.length) out.set(c.d.subarray(skip, Math.min(c.d.length, out.length - at)), at + skip);
    }
    return out;
  }

  /** Plays short sweeps through the headphones and listens for them. Sets and returns the delay, or null if it wasn't clear. */
  async checkTiming(): Promise<number | null> {
    const { ctx } = this, data = chirp(ctx.sampleRate), buf = ctx.createBuffer(1, data.length, ctx.sampleRate), g = ctx.createGain();
    buf.copyToChannel(data, 0);
    g.gain.value = 0.35;
    g.connect(ctx.destination);
    this.arm();
    const t0 = ctx.currentTime + 0.2;
    for (let i = 0; i < CHIRPS; i++) { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(g); s.start(t0 + i * CHIRP_GAP_S); }
    const end = t0 + (CHIRPS - 1) * CHIRP_GAP_S + MAX_DELAY_S + 0.1;
    await new Promise((r) => setTimeout(r, (end - ctx.currentTime) * 1000));
    const r = measureDelay(await this.collect(t0, end), ctx.sampleRate);
    g.disconnect();
    if (!r) return null;
    this.latency = r.delay;
    return r.delay;
  }

  deviceId() { return this.stream.getAudioTracks()[0]?.getSettings().deviceId ?? ""; }
  close() {
    this.closed = true;
    this.src.disconnect(); this.tap.port.onmessage = null;
    this.stream.getTracks().forEach((t) => t.stop());
    void this.ctx.close();
  }
}
