// FFmpeg bridge for formats the built-in WAV codec can't handle (MP3 masters) and for compressing previews.
// Set FFMPEG_PATH to override the binary. Without FFmpeg, WAV masters still work; MP3 masters are refused for preview.
import { spawn, spawnSync } from "node:child_process";

const bin = () => process.env.FFMPEG_PATH || "ffmpeg";
let available: boolean | null = null;

export function hasFfmpeg() {
  if (available === null) {
    try { available = spawnSync(/*turbopackIgnore: true*/ bin(), ["-hide_banner", "-version"], { timeout: 5000 }).status === 0; }
    catch { available = false; }
  }
  return available;
}

/** FFmpeg was stopped from outside (a deploy, a restart), which says nothing about the file: try again later. */
export class FfmpegInterrupted extends Error {}

function run(args: string[], input?: Uint8Array, timeoutMs = 120_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const p = spawn(/*turbopackIgnore: true*/ bin(), ["-hide_banner", "-loglevel", "error", ...args], { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    let err = "";
    const timer = setTimeout(() => { p.kill("SIGKILL"); reject(new Error("ffmpeg timed out")); }, timeoutMs);
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => { if (err.length < 2000) err += d; });
    p.on("error", (e) => { clearTimeout(timer); reject(e); });
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(out));
      // 255 is FFmpeg's own code for "asked to stop"; no code at all means it was killed.
      else if (code === 255 || code === null) reject(new FfmpegInterrupted("ffmpeg was interrupted"));
      else reject(new Error(`ffmpeg exited ${code}: ${err.trim().slice(0, 300)}`));
    });
    p.stdin.on("error", () => { /* ffmpeg may close stdin early on bad input; the exit code reports it */ });
    if (input) p.stdin.end(Buffer.from(input.buffer, input.byteOffset, input.byteLength));
    else p.stdin.end();
  });
}

/** Decode any audio file ffmpeg understands to 16-bit 44.1 kHz stereo WAV (max 15 minutes). */
export function decodeToWav(filePath: string) {
  return run(["-i", filePath, "-t", "900", "-vn", "-ac", "2", "-ar", "44100", "-c:a", "pcm_s16le", "-f", "wav", "pipe:1"]);
}

/** Compress a WAV preview to MP3 (small enough for mobile data, plays everywhere). */
export function wavToMp3(wav: Uint8Array, kbps = 128) {
  return run(["-f", "wav", "-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", `${kbps}k`, "-f", "mp3", "pipe:1"], wav);
}
