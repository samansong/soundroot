"use client";
// Record on the beat, mix, and enter the challenge, all in the browser.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { assignTake, type Clip, copyDelay, type Lane, makeClips, makeSections } from "../../lib/recorder/arrange.ts";
import { STYLES, type StyleId, toFloat, toInt16, VOICE_LUFS } from "../../lib/recorder/dsp.ts";
import { ShareButton } from "@/app/challenges/parts";
import { Artwork } from "@/components/Artwork";
import { EmailGate, type GateViewer } from "@/components/EmailGate";
import { IconArrow, IconCheck, IconDownload, IconMic, IconPause, IconPlay, IconTrash } from "@/components/icons";
import { player } from "@/components/player-store";
import { api, Modal, uploadWithProgress, useToast } from "@/components/ui";
import { fmtTime, Waveform } from "@/components/visuals";
import { runJob, stopJobs } from "./jobs";
import { Mic, micProblem } from "./mic";
import { playScene, practiceBeat, renderScene, type Scene } from "./mixer";
import { clearProject, deleteTake, dropDraft, type Draft, loadDraft, loadTakes, type Mix, saveDraft, saveTake, type Take } from "./store";

const MIN_SONG_S = 46;
const FRESH_MIX: Mix = { style: "clean", voice: 0, adlib: 0, fx: 1, nudge: 0, trim: false };
const LANES: { id: Lane; name: string; hint: string }[] = [
  { id: "lead", name: "Main voice", hint: "Your verses and hook." },
  { id: "adlib", name: "Ad-libs", hint: "Extra shouts, harmonies or doubles. You'll hear your main voice while you record." },
];

export type RecorderProps = {
  project: string; // where this device keeps the draft
  challengeId: string | null; // null = practice
  back: string;
  beat: { title: string; by: string; bpm: number; hue: number; artSeed: number; cover: string | null };
  artist: string;
  entered: boolean;
  /** Set until they have joined: they try it on the tagged beat, and join when they enter. */
  trial?: { viewer: GateViewer; terms: string[] } | null;
  /** Where takes made before joining were kept. They move over once the artist has joined. */
  trialProject?: string;
};
const draftOf = (challengeId: string | null, userId: string) => `${challengeId}:${userId}`;
/** One channel of a beat, for comparing two copies of it. */
const mono = (b: AudioBuffer) => { const x = b.getChannelData(0).slice(); for (let c = 1; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i]; } return x; };
type Phase = "idle" | "count" | "rec" | "saving" | "play";

export function Recorder({ project, challengeId, back, beat: info, artist: artistName, entered: enteredAtStart, trial = null, trialProject }: RecorderProps) {
  const toast = useToast(), router = useRouter();
  const [step, setStep] = useState<"setup" | "record" | "mix">("setup");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [mic, setMic] = useState<Mic | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [timing, setTiming] = useState<"none" | "checking" | "ok" | "failed" | "skipped">("none");
  const [delay, setDelay] = useState<number | null>(null);
  const [beat, setBeat] = useState<AudioBuffer | null>(null);
  const [beatLufs, setBeatLufs] = useState(-14);
  const [takes, setTakes] = useState<Take[]>([]);
  const [chosen, setChosen] = useState<Draft["chosen"]>({ lead: [], adlib: [] });
  const [mix, setMix] = useState<Mix>(FRESH_MIX);
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState(artistName);
  const [lane, setLane] = useState<Lane>("lead");
  const [sel, setSel] = useState(0);
  const [oneAt, setOneAt] = useState(true);
  const [phase, setPhase] = useState<Phase>("idle");
  const [pos, setPos] = useState(0);
  const [auditioning, setAuditioning] = useState<string | null>(null);
  const [before, setBefore] = useState(false);
  const [progress, setProgress] = useState<{ text: string; p: number } | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [tagged, setTagged] = useState(!!trial);
  const [entered, setEntered] = useState(enteredAtStart);
  const [gate, setGate] = useState(false);
  const [sendNow, setSendNow] = useState(false);
  const joinedAs = useRef<string | null>(null);
  const home = useRef(project); // where drafts are saved; changes when a trial turns into an entry
  const takesNow = useRef(takes);
  takesNow.current = takes;

  const voices = useRef(new Map<string, AudioBuffer>());
  const playCtx = useRef<AudioContext | null>(null);
  const micRef = useRef<Mic | null>(null);
  const live = useRef<{ ctrl: ReturnType<typeof playScene>; ctx: AudioContext; t0: number; from: number; nodes: AudioNode[] } | null>(null);
  const rec = useRef<{ capture: number; t0: number; from: number; target: number; planned: number; lane: Lane; done: boolean } | null>(null);
  const wake = useRef<{ release(): Promise<void> } | null>(null);
  const meter = useRef<HTMLElement>(null);
  const finished = useRef<{ key: string; blob: Blob } | null>(null);
  const alive = useRef(true);

  const bpm = info.bpm || 100, spb = 60 / bpm;
  const sections = useMemo(() => (beat ? makeSections(beat.duration, bpm) : []), [beat, bpm]);
  const byId = useMemo(() => new Map(takes.map((t) => [t.id, t])), [takes]);
  const clips = useMemo(() => {
    const level = (id: string, time: number) => {
      const t = byId.get(id)!, a = Math.round((time - t.start) * t.rate), n = Math.round(t.rate * 0.02);
      let s = 0, c = 0;
      for (let i = Math.max(0, a - (n >> 1)); i < Math.min(t.pcm.length, a + (n >> 1)); i += 4) { s += (t.pcm[i] / 32768) ** 2; c++; }
      return c ? Math.sqrt(s / c) : 0;
    };
    return (["lead", "adlib"] as Lane[]).flatMap((l) => makeClips(l, sections, chosen[l], byId, spb, level));
  }, [sections, chosen, byId, spb]);
  const peaks = useMemo(() => {
    if (!beat) return null;
    const d = beat.getChannelData(0), n = 160, size = Math.floor(d.length / n);
    return Array.from({ length: n }, (_, i) => { let s = 0; for (let j = i * size; j < (i + 1) * size; j += 16) s += d[j] * d[j]; return Math.sqrt(s / (size / 16)); });
  }, [beat]);
  const sung = clips.some((c) => c.lane === "lead");
  const lastWord = clips.reduce((m, c) => Math.max(m, c.to), 0);
  const lengthOf = (m: Mix) => (beat ? (m.trim && lastWord ? Math.min(beat.duration, Math.max(MIN_SONG_S, lastWord + spb * 8)) : beat.duration) : 0);
  const songLength = lengthOf(mix);

  // ---------------- Drafts
  useEffect(() => {
    alive.current = true;
    player.pause();
    setProblem(micProblem());
    (async () => {
      try {
        home.current = project;
        let [d, t] = await Promise.all([loadDraft(project), loadTakes(project)]);
        const tried = trialProject && trialProject !== project ? await loadTakes(trialProject) : [];
        if (tried.length) {
          const td = await loadDraft(trialProject!), from = t.reduce((m, x) => Math.max(m, x.n), 0);
          const moved = tried.map((x) => ({ ...x, project, n: x.n + from }));
          for (const x of moved) await saveTake(x);
          await dropDraft(trialProject!);
          const fill = (a: (string | null)[] = [], b: (string | null)[] = []) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => a[i] ?? b[i] ?? null);
          if (td) d = d && t.length ? { ...d, chosen: { lead: fill(d.chosen.lead, td.chosen.lead), adlib: fill(d.chosen.adlib, td.chosen.adlib) } } : { ...td, key: project };
          t = [...t, ...moved];
        }
        if (!alive.current) return;
        setTakes(t.sort((a, b) => a.n - b.n));
        if (d) { setChosen(d.chosen); setMix({ ...FRESH_MIX, ...d.mix }); setTitle(d.title); setArtist(d.artist || artistName); }
      } catch { setUnsaved(true); }
      setLoaded(true);
    })();
    return () => {
      alive.current = false;
      live.current?.ctrl.stop(); live.current = null;
      micRef.current?.close(); micRef.current = null;
      void playCtx.current?.close(); playCtx.current = null;
      void wake.current?.release().catch(() => {});
      stopJobs();
    };
  }, [project]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => void saveDraft({ key: home.current, chosen, mix, title, artist, count: takes.length }).catch(() => setUnsaved(true)), 400);
    return () => clearTimeout(t);
  }, [loaded, project, chosen, mix, title, artist, takes.length]);
  useEffect(() => {
    if (!(["count", "rec", "saving"].includes(phase) || progress || (unsaved && takes.length))) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase, progress, unsaved, takes.length]);

  // ---------------- Getting ready
  const fetchBeat = useCallback(async (ctx: AudioContext, action: "guide" | "tagged") => {
    const { url } = await api<{ url: string }>(`/api/v1/challenges/${challengeId}`, { method: "POST", json: { action } });
    const r = await fetch(url);
    if (!r.ok) throw new Error("We couldn't get the beat. Check your connection and try again.");
    return ctx.decodeAudioData(await r.arrayBuffer());
  }, [challengeId]);
  /** Moves takes sung over the tagged beat to the same spot on the clean one, and keeps them under `to`. */
  const realign = useCallback(async (clean: AudioBuffer, old: AudioBuffer, to: string) => {
    const late = copyDelay(mono(clean), clean.sampleRate, mono(old), old.sampleRate);
    const next = takesNow.current.map((t) => (t.tagged ? { ...t, project: to, tagged: false, start: t.start - late, end: t.end - late } : t));
    for (const t of next) await saveTake(t).catch(() => setUnsaved(true));
    setTakes(next);
  }, []);
  const prepare = useCallback(async (b: AudioBuffer) => {
    const mid = Math.max(0, Math.floor(b.length / 2 - b.sampleRate * 45));
    const part = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c).slice(mid, mid + b.sampleRate * 90));
    setBeatLufs(await runJob<number>({ kind: "loudness", channels: part, rate: b.sampleRate }, { transfer: part.map((p) => p.buffer) }));
    setBeat(b);
  }, []);
  const loadBeat = useCallback(async (ctx: AudioContext) => {
    if (beat) return;
    if (!challengeId) return prepare(practiceBeat(ctx));
    const b = await fetchBeat(ctx, tagged ? "tagged" : "guide");
    if (!tagged && takesNow.current.some((t) => t.tagged)) await realign(b, await fetchBeat(ctx, "tagged"), home.current);
    await prepare(b);
  }, [beat, challengeId, tagged, fetchBeat, realign, prepare]);

  const openMic = async (deviceId?: string) => {
    stopPlay();
    setBusy("Starting your microphone…");
    try {
      micRef.current?.close(); micRef.current = null; setMic(null);
      const m = await Mic.open(deviceId);
      if (!alive.current) return m.close();
      // Same headphones and microphone as before: the measured delay still applies.
      if (delay !== null && !deviceId) m.latency = delay;
      else if (deviceId) { setTiming("none"); setDelay(null); }
      micRef.current = m; setMic(m);
      // Only fills the "Microphone" list, and some browsers are slow to answer, so nothing waits for it.
      void navigator.mediaDevices.enumerateDevices().then((l) => setDevices(l.filter((d) => d.kind === "audioinput" && d.deviceId)), () => {});
      setBusy("Getting the beat…");
      await loadBeat(m.ctx);
      return m;
    } catch (e: any) { toast(e.message, "bad"); }
    finally { setBusy(null); }
  };
  const checkTiming = async () => {
    if (!mic) return;
    setTiming("checking");
    const d = await mic.checkTiming().catch(() => null);
    if (d !== null) setDelay(d);
    setTiming(d === null ? "failed" : "ok");
  };

  /** Once recording is over the microphone is released: phones play music far better without it. */
  const quietCtx = async () => {
    micRef.current?.close(); micRef.current = null; setMic(null);
    const session = (navigator as any).audioSession;
    if (session) try { session.type = "playback"; } catch { /* older Safari */ }
    playCtx.current ??= new AudioContext();
    await playCtx.current.resume();
    return playCtx.current;
  };
  const goMix = async () => {
    stopPlay();
    const ctx = await quietCtx();
    setStep("mix"); setPos(0);
    setBusy("Mixing your voice…");
    try { await loadBeat(ctx); await ready(takes, clips, mix.style, false); } catch (e: any) { toast(e.message, "bad"); }
    setBusy(null);
  };
  const goRecord = async () => { stopPlay(); if (micRef.current || (await openMic())) { setStep("record"); setPos(sections[sel]?.start ?? 0); } };

  // ---------------- Voices
  const keyOf = (id: string, style: StyleId, raw: boolean) => (raw ? `raw:${id}` : `${style}:${id}`);
  /** Makes sure every take in use has been cleaned in the chosen style, and returns them. */
  const ready = async (all: Take[], used: Pick<Clip, "takeId">[], style: StyleId, raw: boolean) => {
    const cache = voices.current, out = new Map<string, AudioBuffer>();
    for (const k of cache.keys()) if (!raw && !k.startsWith("raw:") && !k.startsWith(`${style}:`)) cache.delete(k); // phones are short of memory
    for (const id of new Set(used.map((c) => c.takeId))) {
      const t = all.find((x) => x.id === id);
      if (!t) continue;
      let b = cache.get(keyOf(id, style, raw));
      if (!b) {
        let x: Float32Array;
        if (raw) {
          x = toFloat(t.pcm);
          const l = await runJob<number>({ kind: "loudness", channels: [x], rate: t.rate });
          const g = isFinite(l) ? 10 ** (Math.min(36, VOICE_LUFS - l) / 20) : 1;
          x = x.map((v) => v * g);
        } else x = await runJob<Float32Array>({ kind: "voice", pcm: t.pcm, rate: t.rate, style });
        b = new AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: t.rate });
        b.copyToChannel(x as Float32Array<ArrayBuffer>, 0);
        cache.set(keyOf(id, style, raw), b);
      }
      out.set(id, b);
    }
    return out;
  };

  // ---------------- Playback
  const stopPlay = () => {
    const l = live.current;
    if (!l) return;
    live.current = null;
    l.ctrl.stop(); l.nodes.forEach((n) => n.disconnect());
    setAuditioning(null);
    setPhase((p) => (p === "play" ? "idle" : p));
  };
  const start = (ctx: AudioContext, scene: Scene, t0: number, from: number, loud = true) => {
    // Roughly the loudness of the finished song, with a safety limiter.
    const boost = ctx.createGain(), lim = ctx.createDynamicsCompressor();
    boost.gain.value = loud ? 10 ** (Math.min(6, -13 - (scene.beatLufs + (scene.clips.length ? 2.5 : 0))) / 20) : 0.8;
    lim.threshold.value = -3; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = 0.002; lim.release.value = 0.1;
    // Limiters hold sound back a few milliseconds. The timing check doesn't go through one, so recording mustn't either.
    if (loud) boost.connect(lim).connect(ctx.destination); else boost.connect(ctx.destination);
    const ctrl = playScene(ctx, boost, scene, t0, from);
    live.current = { ctrl, ctx, t0, from, nodes: [boost, lim] };
    return ctrl;
  };
  const play = async (from: number, o: { clips?: Clip[]; mix?: Mix; raw?: boolean; audition?: string; until?: number } = {}) => {
    if (!beat || ["count", "rec", "saving"].includes(phase)) return;
    stopPlay();
    const use = o.clips ?? clips, m = o.mix ?? mix, raw = o.raw ?? (step === "mix" && before), length = o.until ?? lengthOf(m);
    setBusy("Mixing your voice…");
    try {
      const v = await ready(takes, use, m.style, raw);
      const ctx = micRef.current?.ctx ?? (playCtx.current ??= new AudioContext());
      await ctx.resume();
      if (!alive.current) return;
      const at = from >= length - 0.5 ? 0 : from;
      const c = start(ctx, { beat, beatLufs, bpm, length, fade: !o.until, clips: use, takes: byId, voices: v, mix: m, raw }, ctx.currentTime + 0.08, at);
      c.ended.onended = () => { stopPlay(); setPos(o.until ? from : 0); };
      setPos(at); setPhase("play"); setAuditioning(o.audition ?? null);
    } catch (e: any) { toast(e.message, "bad"); }
    finally { setBusy(null); }
  };
  const change = (p: Partial<Mix>) => {
    const m = { ...mix, ...p };
    setMix(m);
    if (!live.current) return;
    if (p.style !== undefined || p.nudge !== undefined || p.trim !== undefined) void play(pos, { mix: m }); else live.current.ctrl.set(m);
  };

  // ---------------- Recording
  const record = async () => {
    const m = micRef.current, s = sections[sel];
    if (!m || !beat || !s || (phase !== "idle" && phase !== "play")) return;
    stopPlay();
    const bar = spb * 4, ctx = m.ctx;
    await ctx.resume();
    try { wake.current = await (navigator as any).wakeLock?.request("screen"); } catch { /* not supported */ }
    // Lead into the part with one bar: of the song itself, or clicks at the very start.
    const clicks = s.start < bar - 0.01, from = clicks ? 0 : s.start - bar;
    const now = ctx.currentTime + 0.15, t0 = now + (clicks ? bar : 0);
    if (clicks) for (let i = 0; i < 4; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), at = now + i * spb;
      o.frequency.value = i ? 900 : 1300;
      g.gain.setValueAtTime(0.25, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.06);
      o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.07);
    }
    // While recording ad-libs you hear the whole main voice; otherwise only what comes before this part.
    const hear = clips.flatMap((c) => (lane === "adlib" && c.lane === "lead" ? [c] : c.from < s.start - 0.1 ? [{ ...c, to: Math.min(c.to, s.start) }] : []));
    const cached = new Map<string, AudioBuffer>();
    for (const c of hear) { const b = voices.current.get(keyOf(c.takeId, mix.style, false)); if (b) cached.set(c.takeId, b); }
    const planned = oneAt ? Math.min(beat.duration, s.end + spb * 2) : beat.duration;
    m.arm();
    start(ctx, { beat, beatLufs, bpm, length: planned, clips: hear, takes: byId, voices: cached, mix }, t0, from, false);
    rec.current = { capture: now, t0, from, target: s.start, planned, lane, done: false };
    setPos(from); setPhase("count");
  };

  const finishTake = async (lost = false) => {
    const r = rec.current, m = micRef.current;
    if (!m || (r?.done ?? !lost)) return;
    const GONE = "The microphone stopped. Turn it on again to carry on";
    const letGo = () => { m.close(); micRef.current = null; setMic(null); setStep((x) => (x === "record" ? "setup" : x)); };
    if (!r) { stopPlay(); letGo(); toast(GONE, "bad"); return; }
    r.done = true;
    const lat = m.latency, rate = m.ctx.sampleRate;
    const until = Math.min(m.ctx.currentTime, r.t0 + (r.planned - r.from) + lat);
    setPhase("saving");
    stopPlay();
    const heard = await m.collect(r.capture, until);
    rec.current = null;
    void wake.current?.release().catch(() => {}); wake.current = null;
    if (!alive.current) return;
    if (lost) letGo();
    // A sample captured now belongs where the beat was when the artist heard it, not where the beat is now.
    const at = r.from + (r.capture - r.t0) - lat, end = at + heard.length / rate;
    let top = 0; for (const v of heard) { const a = Math.abs(v); if (a > top) top = a; }
    if (end < r.target + 1 || top < 0.004) {
      setPhase("idle"); setPos(r.target);
      toast(lost ? GONE : top < 0.004 ? "We didn't hear anything. Check your microphone" : "That take was too short, so it wasn't kept", "bad");
      return;
    }
    const t: Take = { id: crypto.randomUUID(), project: home.current, tagged, lane: r.lane, start: at, from: r.target, end, rate, pcm: toInt16(heard), n: (takes.at(-1)?.n ?? 0) + 1, createdAt: Date.now() };
    try { await saveTake(t); } catch { setUnsaved(true); toast("This device is out of space, so the take is only kept while this page is open", "bad"); }
    if (!alive.current) return;
    const all = [...takes, t], next = assignTake(sections, chosen[r.lane], t);
    setTakes(all);
    setChosen((c) => ({ ...c, [r.lane]: next }));
    setPhase("idle"); setPos(r.target);
    if (lost) toast("The microphone stopped, but we kept your take. Turn it on again to carry on", "bad");
    else if (top > 0.985) toast("Take saved, but it was too loud in places. Move back a little and try again", "bad");
    else toast("Take saved", "ok");
    void ready(all, [{ takeId: t.id }], mix.style, false).catch(() => {}); // clean it now, so it's there when they listen
  };

  const covers = (t: Take, i: number) => { const s = sections[i]; return !!s && (Math.min(s.end, t.end) - Math.max(s.start, t.from)) / (s.end - s.start) > 0.1; };
  const drop = async (t: Take) => {
    if (!confirm("Delete this take? You can't get it back.")) return;
    stopPlay();
    await deleteTake(t.id).catch(() => {});
    const left = takes.filter((x) => x.id !== t.id);
    setTakes(left);
    setChosen((c) => ({ ...c, [t.lane]: c[t.lane].map((id, i) => (id === t.id ? left.filter((x) => x.lane === t.lane && covers(x, i)).at(-1)?.id ?? null : id)) }));
  };
  const restart = async () => {
    if (!confirm("Delete every take and start over? You can't get them back.")) return;
    stopPlay(); voices.current.clear(); finished.current = null;
    await clearProject(home.current).catch(() => {});
    setTakes([]); setChosen({ lead: [], adlib: [] }); setMix(FRESH_MIX); setSel(0); setPos(0); setLane("lead");
  };

  // ---------------- The clock: song position, count-in, meter, stopping on time
  const tick = useRef(() => {});
  tick.current = () => {
    const m = micRef.current;
    if (m && meter.current) {
      const d = 20 * Math.log10(Math.max(1e-5, m.takeLevel()));
      meter.current.style.setProperty("--lv", String(Math.max(0, Math.min(1, (d + 54) / 54))));
      meter.current.dataset.zone = d > -1 ? "hot" : d > -26 ? "good" : "low";
    }
    const l = live.current, r = rec.current;
    if (!l) return;
    const at = l.from + l.ctx.currentTime - l.t0;
    if (r && !r.done) {
      setPos(Math.min(at, r.planned));
      if (phase === "count" && at >= r.target) setPhase("rec");
      if (at >= r.planned + (m?.latency ?? 0)) void finishTake();
    } else setPos(Math.max(0, Math.min(at, beat?.duration ?? 0)));
  };
  useEffect(() => { const t = setInterval(() => tick.current(), 60); return () => clearInterval(t); }, []);
  const finishRef = useRef(finishTake);
  finishRef.current = finishTake;
  useEffect(() => { if (mic) mic.onlost = () => void finishRef.current(true); }, [mic]);
  useEffect(() => {
    const hide = () => { if (document.hidden && rec.current) void finishRef.current(); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);

  // ---------------- The finished song
  const make = async () => {
    const k = JSON.stringify([clips, mix, songLength]);
    if (finished.current?.key === k) return finished.current.blob;
    stopPlay();
    setProgress({ text: "Mixing your song", p: 0 });
    const v = await ready(takes, clips, mix.style, false);
    const { left, right, rate } = await renderScene({ beat: beat!, beatLufs, bpm, length: songLength, fade: true, clips, takes: byId, voices: v, mix });
    const blob = await runJob<Blob>({ kind: "finish", left, right, rate }, { transfer: [left.buffer, right.buffer], progress: (p) => setProgress({ text: "Finishing your song", p }) });
    finished.current = { key: k, blob };
    return blob;
  };
  /** They've confirmed their email and accepted the licence: swap the tagged beat for the clean one, then send the song. */
  const unlock = async (userId: string | null) => {
    if (!joinedAs.current) {
      await api(`/api/v1/challenges/${challengeId}`, { method: "POST", json: { action: "join", acceptTerms: true } });
      const { viewer } = await api<{ viewer: { entry: { removed: string | null; live: boolean; processing: boolean } | null } }>(`/api/v1/challenges/${challengeId}`);
      if (viewer.entry?.removed) throw new Error("Your entry was removed from this challenge, so you can't enter again.");
      if (viewer.entry?.live || viewer.entry?.processing) setEntered(true);
      joinedAs.current = userId ?? "me";
    }
    setGate(false); stopPlay();
    setProgress({ text: "Getting the clean beat", p: 0 });
    try {
      const clean = await fetchBeat(await quietCtx(), "guide"), old = home.current;
      const to = userId ? draftOf(challengeId, userId) : old;
      await realign(clean, beat!, to);
      home.current = to;
      if (to !== old) await dropDraft(old).catch(() => {});
      finished.current = null;
      await prepare(clean);
      setTagged(false); setSendNow(true);
    } catch (e: any) { toast(e.message || "We couldn't get the beat. Try again", "bad"); }
    setProgress(null);
  };
  const save = async () => {
    try {
      const blob = await make(), a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(title.trim() || info.title).replace(/[^\p{L}\p{N} _-]/gu, "")}.mp3`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    } catch (e: any) { toast(e.message || "We couldn't finish the song. Try again", "bad"); }
    setProgress(null);
  };
  const enter = async () => {
    if (entered && !confirm("This replaces the song you already entered. Carry on?")) return;
    try {
      const f = new FormData();
      f.set("file", new File([await make()], "song.mp3", { type: "audio/mpeg" })); f.set("title", title); f.set("artist", artist);
      setProgress({ text: "Sending your song", p: 0 });
      await uploadWithProgress(`/api/v1/challenges/${challengeId}/entry`, f, (p) => setProgress({ text: "Sending your song", p }));
      toast("Your song is in. We're getting it ready to play", "ok");
      router.push(back); router.refresh();
    } catch (e: any) { toast(e.message || "We couldn't finish the song. Try again", "bad"); setProgress(null); }
  };

  const enterRef = useRef(enter);
  enterRef.current = enter;
  useEffect(() => { if (sendNow && !tagged) { setSendNow(false); void enterRef.current(); } }, [sendNow, tagged]);

  // ---------------- Screens
  const recording = phase === "count" || phase === "rec", locked = recording || phase === "saving", s = sections[sel];
  const steps = [["setup", "Set up"], ["record", "Record"], ["mix", challengeId ? "Mix and enter" : "Mix"]] as const;
  const here = steps.findIndex(([id]) => id === step);
  const laneTakes = takes.filter((t) => t.lane === lane && covers(t, sel));
  const lined = timing === "ok" || timing === "skipped";
  const count = s && rec.current ? Math.max(1, Math.min(4, Math.ceil((rec.current.target - pos) / spb))) : 0;
  const pick = (i: number) => { stopPlay(); setSel(i); setPos(sections[i].start); };

  return (
    <div className={`rec page stack lg ${locked || progress ? "rec-live" : ""}`}>
      <header className="rec-head">
        <Artwork seed={info.artSeed} hue={info.hue} size={56} src={info.cover} alt="" />
        <div style={{ minWidth: 0 }}>
          <h1 className="truncate">{info.title}</h1>
          <div className="muted small truncate">{info.by} · {bpm} BPM</div>
        </div>
        {locked || progress ? <span /> : <Link href={back} className="btn btn-sm btn-ghost">Close</Link>}
      </header>
      <ol className="rec-steps">{steps.map(([id, name], i) => <li key={id} className={i < here ? "done" : i === here ? "now" : ""}><span>{i < here ? <IconCheck width={13} /> : i + 1}</span>{name}</li>)}</ol>
      {tagged && <div className="notice info small">You're trying this out, so the beat has a chime on it. It goes away when you enter.</div>}
      {unsaved && <div className="notice warn small">This browser won't let us save drafts. Keep this page open until you finish.</div>}

      {step === "setup" && (
        <div className="card stack lg rec-setup">
          {problem ? (
            <>
              <h2>Open this page in another browser</h2>
              <p className="text-2">{problem}</p>
              <div><ShareButton path={challengeId ? `/challenges/${challengeId}/record` : "/record"} title={info.title} text="Record on SoundzRoot" /></div>
            </>
          ) : (
            <>
              {takes.length > 0 && (
                <div className="notice ok rec-resume">
                  <span>{takes.length === 1 ? "Your take is" : `Your ${takes.length} takes are`} saved on this device.</span>
                  <span className="row wrap" style={{ gap: 8 }}><button className="btn btn-sm" disabled={!!busy} onClick={goMix}>Go to the mix</button><button className="btn btn-sm btn-ghost" disabled={!!busy} onClick={restart}>Start over</button></span>
                </div>
              )}
              <div className="ch-step"><span>{mic ? <IconCheck width={14} /> : 1}</span>
                <div className="stack" style={{ gap: 10, minWidth: 0 }}>
                  <div><b>Plug in headphones and find a quiet room</b><div className="muted small">Without headphones the beat leaks into your voice. Wired ones are best.</div></div>
                  {!mic && <button className="btn btn-primary" style={{ justifySelf: "start" }} disabled={!!busy || !loaded} onClick={() => openMic()}><IconMic />{busy ?? "Turn on my microphone"}</button>}
                  {mic && devices.length > 1 && <label className="label">Microphone<select className="select" value={mic.deviceId()} disabled={!!busy || timing === "checking"} onChange={(e) => openMic(e.target.value)}>{devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>)}</select></label>}
                </div>
              </div>
              <div className={`ch-step ${mic ? "" : "rec-off"}`}><span>{timing === "ok" ? <IconCheck width={14} /> : 2}</span>
                <div className="stack" style={{ gap: 10, minWidth: 0 }}>
                  <div><b>Line up your voice with the beat</b><div className="muted small">Turn the volume halfway up. Hold one earphone right against your phone's or computer's microphone, then tap the button. You'll hear six short beeps.</div></div>
                  {timing === "ok" && <div className="notice ok small">Lined up. We'll correct a delay of {Math.round((delay ?? 0) * 1000)} ms.{(delay ?? 0) > 0.15 ? " That's typical for Bluetooth. Wired headphones will feel tighter." : ""}</div>}
                  {timing === "failed" && <div className="notice warn small">We couldn't hear the beeps clearly. Turn the volume up, hold the earphone closer and try again. You can also skip this and line it up by ear later.</div>}
                  {mic && (
                    <div className="row wrap" style={{ gap: 8 }}>
                      <button className={`btn btn-sm ${timing === "ok" ? "" : "btn-teal"}`} disabled={!!busy || timing === "checking"} onClick={checkTiming}>{timing === "checking" ? "Listening for the beeps…" : timing === "none" || timing === "skipped" ? "Play the beeps" : "Try again"}</button>
                      {(timing === "none" || timing === "failed") && <button className="btn btn-sm btn-ghost" onClick={() => setTiming("skipped")}>Skip this</button>}
                    </div>
                  )}
                </div>
              </div>
              <div className={`ch-step ${mic && lined ? "" : "rec-off"}`}><span>3</span>
                <div className="stack" style={{ gap: 10, minWidth: 0 }}>
                  <div><b>Headphones back on. Sing your loudest line</b><div className="muted small">Stay about a hand's length from the microphone. Aim for green. If it turns red, move back.</div></div>
                  {mic && lined && (
                    <>
                      <i ref={meter} className="rec-meter" />
                      <button className="btn btn-primary" style={{ justifySelf: "start" }} disabled={!beat || !!busy} onClick={goRecord}>{busy ?? "Start recording"}<IconArrow /></button>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {step === "record" && beat && s && (
        <div className="card stack lg">
          <div className="stack" style={{ gap: 8 }}>
            <div className="rec-lanes">{LANES.map((l) => <button key={l.id} aria-pressed={lane === l.id} className={`chip ${lane === l.id ? "on" : ""}`} disabled={locked || (l.id === "adlib" && !sung)} onClick={() => { stopPlay(); setLane(l.id); }}>{l.name}</button>)}</div>
            <span className="muted small">{!sung ? "Record your main voice first, then add ad-libs." : LANES.find((l) => l.id === lane)!.hint}</span>
          </div>
          <div>
            <Waveform peaks={peaks} progress={Math.max(0, pos) / beat.duration} duration={beat.duration} height={70} hue={info.hue} label="Choose a part" onSeek={(f) => { const i = sections.findIndex((x) => f * beat.duration < x.end); if (i >= 0 && !locked) pick(i); }} />
            <div className="rec-parts">
              {sections.map((x, i) => (
                <button key={i} style={{ flexGrow: x.end - x.start }} className={`${i === sel ? "on" : ""} ${chosen[lane][i] ? "has" : ""}`} disabled={locked} aria-pressed={i === sel} aria-label={`Part ${i + 1}, ${fmtTime(x.start)} to ${fmtTime(x.end)}${chosen[lane][i] ? ", recorded" : ""}`} onClick={() => pick(i)}>{i + 1}</button>
              ))}
            </div>
          </div>
          <div className="rec-desk">
            <div className="rec-clock">
              <b className={phase === "count" ? "rec-count" : ""}>{phase === "count" ? count : fmtTime(Math.max(0, pos))}</b>
              <span className="muted small" aria-live="polite">{phase === "count" ? "Get ready" : phase === "rec" ? "Recording" : phase === "saving" ? "Saving your take…" : `Part ${sel + 1} · ${fmtTime(s.start)} to ${fmtTime(s.end)}`}</span>
            </div>
            <button className={`rec-btn ${recording ? "on" : ""}`} disabled={phase === "saving" || !mic || !!busy} onClick={() => (recording ? finishTake() : record())} aria-label={recording ? "Stop recording" : `Record part ${sel + 1}`}><i /></button>
            <button className="btn" disabled={locked || !!busy} onClick={() => (phase === "play" ? stopPlay() : play(s.start))}>{phase === "play" ? <><IconPause />Stop</> : <><IconPlay />Listen</>}</button>
          </div>
          <i ref={meter} className="rec-meter" />
          <label className="check"><input type="checkbox" checked={oneAt} disabled={locked} onChange={(e) => setOneAt(e.target.checked)} />Stop at the end of this part. Untick it to keep going through the song.</label>
          {laneTakes.length > 0 && (
            <div className="stack" style={{ gap: 8 }}>
              <b className="small">Takes for part {sel + 1}</b>
              {laneTakes.map((t) => {
                const on = chosen[lane][sel] === t.id, a = Math.max(s.start, t.from), b = Math.min(t.end, s.end + spb * 2);
                return (
                  <div key={t.id} className={`entry-row ${on ? "rec-on" : ""}`}>
                    <button className="play-disc" style={{ width: 34, height: 34, border: "none", cursor: "pointer" }} disabled={locked || !!busy} aria-label={auditioning === t.id ? "Stop" : `Play take ${t.n}`} onClick={() => (auditioning === t.id ? stopPlay() : play(a, { clips: [{ takeId: t.id, lane, from: a, to: b }], audition: t.id, until: b }))}>{auditioning === t.id ? <IconPause /> : <IconPlay />}</button>
                    <div className="entry-text"><b>Take {t.n}</b><div className="muted xs">{fmtTime(t.from)} to {fmtTime(t.end)}</div></div>
                    <div className="row" style={{ gap: 6 }}>
                      {on ? <span className="badge ok">In the song</span> : <button className="btn btn-sm" disabled={locked} onClick={() => { stopPlay(); setChosen((c) => ({ ...c, [lane]: sections.map((_, i) => (i === sel ? t.id : c[lane][i] ?? null)) })); }}>Use this</button>}
                      <button className="btn btn-sm btn-icon btn-ghost" disabled={locked} aria-label={`Delete take ${t.n}`} onClick={() => drop(t)}><IconTrash /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="row wrap between" style={{ gap: 10 }}>
            <button className="btn btn-ghost btn-sm" disabled={locked} onClick={() => { stopPlay(); setStep("setup"); }}>Back to set up</button>
            <button className="btn btn-primary" disabled={!sung || locked || !!busy} onClick={goMix}>Mix my song<IconArrow /></button>
          </div>
        </div>
      )}

      {step === "mix" && (
        <div className="rec-mix">
          <div className="card stack lg">
            <div className="rec-styles" role="radiogroup" aria-label="Sound">
              {(Object.keys(STYLES) as StyleId[]).map((id) => <button key={id} role="radio" aria-checked={mix.style === id} className={mix.style === id ? "on" : ""} disabled={!!busy || !!progress} onClick={() => change({ style: id })}><b>{STYLES[id].name}</b><span>{STYLES[id].blurb}</span></button>)}
            </div>
            {beat && (
              <div className="row" style={{ gap: 14 }}>
                <button className="play-disc" style={{ width: 54, height: 54, border: "none", cursor: "pointer", flex: "none" }} disabled={!!busy || !!progress} aria-label={phase === "play" ? "Pause" : "Play my song"} onClick={() => (phase === "play" ? stopPlay() : play(pos))}>{phase === "play" ? <IconPause /> : <IconPlay />}</button>
                <div className="grow" style={{ minWidth: 0 }}>
                  <Waveform peaks={peaks} progress={pos / beat.duration} duration={beat.duration} height={54} hue={info.hue} label="Song position" onSeek={(f) => { const t = Math.max(0, Math.min(f * beat.duration, songLength - 1)); if (phase === "play") void play(t); else setPos(t); }} />
                  <div className="row between muted xs"><span>{fmtTime(pos)}</span><span>{busy ?? fmtTime(songLength)}</span></div>
                </div>
              </div>
            )}
            <div className="rec-lanes">
              {[false, true].map((raw) => <button key={String(raw)} aria-pressed={before === raw} className={`chip ${before === raw ? "on" : ""}`} disabled={!!busy || !!progress} onClick={() => { setBefore(raw); if (phase === "play") void play(pos, { raw }); }}>{raw ? "Before" : "Mixed"}</button>)}
            </div>
            <div className="rec-sliders">
              <Slide label="Voice" value={mix.voice} min={-8} max={8} step={0.5} show={db} onChange={(voice) => change({ voice })} disabled={!!progress} />
              {clips.some((c) => c.lane === "adlib") && <Slide label="Ad-libs" value={mix.adlib} min={-10} max={8} step={0.5} show={db} onChange={(adlib) => change({ adlib })} disabled={!!progress} />}
              <Slide label="Echo and reverb" value={mix.fx} min={0} max={2.5} step={0.1} show={(v) => `${Math.round(v * 100)}%`} onChange={(fx) => change({ fx })} disabled={!!progress} />
              <Slide label="Voice timing" value={mix.nudge} min={-250} max={250} step={5} lazy show={(v) => (v ? `${Math.abs(v)} ms ${v > 0 ? "later" : "earlier"}` : "In time")} onChange={(nudge) => change({ nudge })} disabled={!!progress} />
            </div>
            <p className="muted small">If your voice sounds behind the beat, move the timing earlier.</p>
            <label className="check"><input type="checkbox" checked={mix.trim} disabled={!!progress} onChange={(e) => change({ trim: e.target.checked })} />Fade out soon after my last words, instead of playing the whole beat.</label>
            <div><button className="btn btn-ghost btn-sm" disabled={!!progress || !!busy} onClick={goRecord}>Back to recording</button></div>
          </div>
          <div className="card stack">
            <h3>{challengeId ? "Enter the challenge" : "Happy with it?"}</h3>
            <label className="label">Song title<input className="input" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            {challengeId && <label className="label">Artist name<input className="input" maxLength={60} value={artist} onChange={(e) => setArtist(e.target.value)} /></label>}
            {progress ? (
              <div className="stack" style={{ gap: 8 }} role="status">
                <span className="small">{progress.text}… {progress.p ? `${Math.round(progress.p * 100)}%` : ""}</span>
                <div className="heard"><i style={{ width: `${Math.round(progress.p * 100)}%` }} /></div>
                <span className="muted xs">Keep this page open.</span>
              </div>
            ) : (
              <>
                {challengeId && <button className="btn btn-primary" disabled={!sung || !beat || !!busy || title.trim().length < 2 || artist.trim().length < 2} onClick={() => (!tagged ? enter() : joinedAs.current ? unlock(joinedAs.current === "me" ? null : joinedAs.current) : setGate(true))}>{entered ? "Replace my song" : "Enter the challenge"}</button>}
                {tagged ? <p className="muted small">When you enter, we mix your voice again on the clean beat, without the chimes. Then you can save a copy.</p> : <button className={`btn ${challengeId ? "btn-sm" : "btn-primary"}`} disabled={!sung || !beat || !!busy} onClick={save}><IconDownload />Save a copy</button>}
              </>
            )}
            <p className="muted small">Want it mixed by a person? <Link className="teal" href="/studios">Book a studio</Link></p>
          </div>
        </div>
      )}
      {trial && (
        <Modal open={gate} onClose={() => setGate(false)} title="Enter the challenge" width={480}>
          <EmailGate viewer={trial.viewer} name={artist} terms={trial.terms} cta="Enter my song" onDone={unlock} />
        </Modal>
      )}
    </div>
  );
}

const db = (v: number) => (v ? `${v > 0 ? "+" : ""}${v} dB` : "Balanced");

function Slide({ label, value, min, max, step, show, onChange, disabled, lazy }: { label: string; value: number; min: number; max: number; step: number; show: (v: number) => string; onChange: (v: number) => void; disabled?: boolean; lazy?: boolean }) {
  const [v, setV] = useState(value);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined), latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => setV(value), [value]);
  useEffect(() => () => clearTimeout(t.current), []);
  // "Lazy" sliders restart playback, so they wait until the finger rests.
  const move = (x: number) => { setV(x); if (!lazy) return onChange(x); clearTimeout(t.current); t.current = setTimeout(() => latest.current(x), 250); };
  return (
    <label className="rec-slide">
      <span>{label}<b>{show(v)}</b></span>
      <input type="range" min={min} max={max} step={step} value={v} disabled={disabled} onChange={(e) => move(Number(e.target.value))} aria-valuetext={show(v)} />
    </label>
  );
}
