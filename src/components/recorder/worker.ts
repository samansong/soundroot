// Heavy sound work, off the page's main thread so the controls stay smooth.
import { Mp3Encoder } from "@breezystack/lamejs";
import { loudness, master, processVoice, type StyleId, toFloat } from "../../lib/recorder/dsp.ts";

export type Job =
  | { kind: "voice"; pcm: Int16Array; rate: number; style: StyleId }
  | { kind: "loudness"; channels: Float32Array[]; rate: number }
  | { kind: "finish"; left: Float32Array; right: Float32Array; rate: number };

const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data;
  try {
    if (job.kind === "voice") {
      const out = processVoice(toFloat(job.pcm), job.rate, job.style);
      post({ id, done: out }, [out.buffer]);
    } else if (job.kind === "loudness") {
      post({ id, done: loudness(job.channels, job.rate) });
    } else {
      const { left, right, rate } = job;
      master([left, right], rate);
      const enc = new Mp3Encoder(2, rate, 256), parts: BlobPart[] = [], size = 1152 * 40;
      const pcm = (x: Float32Array, a: number) => Int16Array.from(x.subarray(a, a + size), (v) => Math.round(v * 32767));
      for (let a = 0; a < left.length; a += size) {
        parts.push(new Uint8Array(enc.encodeBuffer(pcm(left, a), pcm(right, a))));
        post({ id, progress: Math.min(1, (a + size) / left.length) });
      }
      parts.push(new Uint8Array(enc.flush()));
      post({ id, done: new Blob(parts, { type: "audio/mpeg" }) });
    }
  } catch (x: any) { post({ id, error: String(x?.message ?? x) }); }
};
post({ ready: true }); // the page holds jobs back until this arrives
