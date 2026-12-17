import type { Job } from "./worker";

let worker: Worker | null = null, up: Promise<void> | null = null, seq = 0;
const waiting = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void; progress?: (p: number) => void }>();

export function runJob<T>(job: Job, opts: { transfer?: Transferable[]; progress?: (p: number) => void } = {}): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    // Its code loads in the background, and anything sent before that would be lost.
    let ready = () => {};
    up = new Promise((ok) => { ready = ok; });
    worker.onmessage = ({ data }) => {
      if (data.ready) return ready();
      const w = waiting.get(data.id);
      if (!w) return;
      if (data.progress !== undefined) return w.progress?.(data.progress);
      waiting.delete(data.id);
      if (data.error) w.bad(new Error(data.error)); else w.ok(data.done);
    };
    // The worker died (most likely out of memory): fail what was running and start a fresh one next time.
    worker.onerror = () => { worker?.terminate(); worker = null; for (const w of waiting.values()) w.bad(new Error("Your device ran out of room for this. Close other tabs and apps, then try again")); waiting.clear(); };
  }
  const id = ++seq, w = worker;
  return new Promise((ok, bad) => { waiting.set(id, { ok, bad, progress: opts.progress }); void up!.then(() => w.postMessage({ id, job }, opts.transfer ?? [])); });
}
export function stopJobs() { worker?.terminate(); worker = null; waiting.clear(); }
