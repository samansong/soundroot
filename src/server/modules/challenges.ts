// Beat challenges: a producer opens a beat, artists download it and enter a song, listeners vote on blind pairs,
// and the producer picks the winner from the fans' top ten. The winner gets a normal licence at no charge.
import fs from "node:fs";
import crypto from "node:crypto";
import { z } from "zod";
import { all, insert, now, one, run, tx, uuid } from "../db.ts";
import { type Actor, avatarUrl, hasRole, requireActor, requireVerified } from "../auth.ts";
import { badRequest, conflict, forbidden, notFound } from "../errors.ts";
import { audit, notify } from "../audit.ts";
import { enqueue, registerJob, registerSweep } from "../queue.ts";
import { AUDIO_TYPES, keyPath, MAX_AUDIO_BYTES, putObject, signUrl, sniff } from "../storage.ts";
import { decodeWav, durationMs, encodeWav, makePreview, peaks } from "../audio/wav.ts";
import { decodeToWav, FfmpegInterrupted, hasFfmpeg, wavToMp3 } from "../audio/ffmpeg.ts";
import { coverUrls, type LicenseTerms, ownBeat } from "./catalog.ts";
import { encodeCover, removeAssets } from "./beat-covers.ts";
import { grantPrizeLicence } from "./billing.ts";
import { liveChallenge } from "./challenge-lock.ts";

const DAY = 86_400_000;
export const MIN_ENTRY_MS = 45_000;
export const MAX_ENTRY_MS = 10 * 60_000;
export const LISTEN_MS = 20_000; // how much of each song a listener must hear before voting
export const FINALISTS = 10;
export const JUDGE_DAYS = 7; // after this the fans' favourite wins, so a challenge always ends
const PROCESSING_GRACE_MS = 10 * 60_000; // entries sent just before the deadline still get processed

// ---------------- The challenge licence
export function challengeTerms(beatTitle: string, producer: string) {
  return {
    version: 1,
    title: `Challenge licence for “${beatTitle}”`,
    points: [
      `You may record one song on this beat and enter it in this challenge. Entry is free.`,
      `You keep the rights to your own lyrics and vocals. ${producer} keeps the rights to the beat.`,
      `SoundzRoot and ${producer} may play your entry on SoundzRoot and share it to promote the challenge.`,
      `You may share your entry on social media, not for money, with the credit “Prod. by ${producer}”.`,
      `You may not sell it, put it on streaming services, collect royalties or claim the beat with Content ID. To release it, license the beat.`,
      `Your lyrics and vocals must be your own work, with no samples you haven't cleared.`,
      `If you win, you and ${producer} will see each other's email address, so you can arrange the prize.`,
    ],
  };
}

// ---------------- Create and cancel
const createInput = z.object({
  beatId: z.string().uuid("Choose a beat"),
  title: z.string().trim().min(4, "Give the challenge a name").max(80),
  brief: z.string().trim().max(1000).default(""),
  extraPrize: z.string().trim().max(200).default(""),
  prizeLicenseVersionId: z.string().uuid("Choose the licence the winner gets"),
  entryDays: z.coerce.number().int().min(3).max(30).default(10),
  votingDays: z.coerce.number().int().min(2).max(14).default(5),
});

export function createChallenge(actorIn: Actor | null, input: unknown) {
  requireVerified(actorIn);
  const d = createInput.parse(input);
  const { actor, beat } = ownBeat(actorIn, d.beatId);
  if (beat.status !== "published") throw badRequest("Publish the beat before you start a challenge with it");
  if (beat.duration_ms && beat.duration_ms < MIN_ENTRY_MS) throw badRequest(`This beat is ${Math.round(beat.duration_ms / 1000)} seconds long. Entries need at least ${MIN_ENTRY_MS / 1000} seconds, so choose a longer beat`);
  return tx(() => {
    if (liveChallenge(beat.id)) throw conflict("This beat already has a challenge running");
    if (one("SELECT 1 FROM beats WHERE id=? AND exclusive_hold_until > ?", beat.id, now())) throw conflict("Someone is buying the exclusive right now. Try again in a few minutes");
    if (one("SELECT 1 FROM exclusive_offers WHERE beat_id=? AND status='accepted' AND expires_at > ?", beat.id, now())) throw conflict("You accepted an exclusive offer on this beat and the buyer hasn't paid yet. Wait for that to finish first");
    const lic = one("SELECT id, tier FROM license_versions WHERE id=? AND beat_id=? AND is_current=1", d.prizeLicenseVersionId, beat.id);
    if (!lic) throw badRequest("Choose one of this beat's current licences as the prize");
    if (lic.tier === "free") throw badRequest("The prize has to be a full licence, not the free promo");
    const id = uuid(), t = Date.now();
    const at = (days: number) => new Date(t + days * DAY).toISOString();
    insert("challenges", {
      id, beat_id: beat.id, host_user_id: actor.id, title: d.title, brief: d.brief, extra_prize: d.extraPrize, prize_license_version_id: lic.id,
      status: "open", entries_close_at: at(d.entryDays), voting_close_at: at(d.entryDays + d.votingDays), judge_by_at: at(d.entryDays + d.votingDays + JUDGE_DAYS), created_at: now(),
    });
    audit(actor.id, "challenge.create", "challenge", id, d);
    return { id };
  });
}

const load = (id: string) => {
  const c = one("SELECT * FROM challenges WHERE id=?", id);
  if (!c) throw notFound("Challenge not found");
  return c;
};
const readyEntries = (challengeId: string) =>
  all("SELECT e.*, e.artist_name artist, u.avatar_asset_id FROM challenge_entries e JOIN users u ON u.id=e.user_id WHERE e.challenge_id=? AND e.stream_asset_id IS NOT NULL AND e.removed_at IS NULL ORDER BY e.created_at", challengeId);

function cancel(c: any, reason: string) {
  run("UPDATE challenges SET status='cancelled', cancel_reason=?, finished_at=? WHERE id=?", reason, now(), c.id);
  dropGuide(c);
  for (const p of all("SELECT user_id FROM challenge_participants WHERE challenge_id=?", c.id)) notify(p.user_id, "challenge", `“${c.title}” was cancelled`, reason, `/challenges/${c.id}`);
}

export function cancelChallenge(actorIn: Actor | null, id: string, reason: string) {
  const actor = requireActor(actorIn);
  const r = z.string().trim().min(5, "Say why, so the artists know").max(300).parse(reason);
  return tx(() => {
    const c = load(id);
    const admin = hasRole(actor, "admin");
    if (c.host_user_id !== actor.id && !admin) throw forbidden("Only the producer can cancel this challenge");
    if (!["open", "voting", "judging"].includes(c.status)) throw conflict("This challenge has already ended");
    // Once artists have put work in, the prize can't quietly disappear.
    if (!admin && one("SELECT 1 FROM challenge_entries WHERE challenge_id=? AND removed_at IS NULL", id)) throw conflict("Artists have already entered, so this challenge can't be cancelled. Contact support if something is wrong");
    cancel(c, r);
    if (c.host_user_id !== actor.id) notify(c.host_user_id, "challenge", `“${c.title}” was cancelled`, r, `/challenges/${id}`);
    audit(actor.id, "challenge.cancel", "challenge", id, { reason: r });
  });
}

// ---------------- Join and download
const isOpen = (c: any) => c.status === "open" && c.entries_close_at > now();
function assertOpen(c: any) {
  if (!isOpen(c)) throw conflict("Entries for this challenge are closed");
}
function assertJoined(c: any, userId: string) {
  if (!one("SELECT 1 FROM challenge_participants WHERE challenge_id=? AND user_id=?", c.id, userId)) throw forbidden("Join the challenge first");
}
const beatOf = (c: any) =>
  one(`SELECT b.id, b.title, b.genre, b.bpm, b.musical_key, b.hue, b.art_seed, b.cover_asset_id, b.waveform_json, b.status, b.preview_asset_id, b.master_asset_id, p.display_name producer, p.slug
       FROM beats b JOIN producer_profiles p ON p.id=b.producer_id WHERE b.id=?`, c.beat_id)!;

export function joinChallenge(actorIn: Actor | null, id: string, acceptTerms: unknown) {
  const actor = requireVerified(actorIn);
  if (acceptTerms !== true) throw badRequest("Accept the challenge licence to join");
  const c = load(id);
  if (c.host_user_id === actor.id) throw badRequest("You can't enter your own challenge");
  assertOpen(c);
  const b = beatOf(c);
  const r = run("INSERT INTO challenge_participants (challenge_id, user_id, terms_json, accepted_at) VALUES (?,?,?,?) ON CONFLICT DO NOTHING", id, actor.id, JSON.stringify(challengeTerms(b.title, b.producer)), now());
  if (Number(r.changes)) audit(actor.id, "challenge.join", "challenge", id);
}

/** The untagged beat, for artists who accepted the challenge licence, while entries are open. */
export function downloadChallengeBeat(actorIn: Actor | null, id: string) {
  const actor = requireVerified(actorIn);
  const c = load(id);
  assertJoined(c, actor.id);
  assertOpen(c);
  const a = one("SELECT id, scan_status FROM assets WHERE id=?", beatOf(c).master_asset_id);
  if (!a || a.scan_status !== "clean") throw notFound("The beat file isn't available");
  audit(actor.id, "asset.download", "asset", a.id, { challengeId: id });
  return { url: signUrl(a.id, 120, "attachment"), expiresIn: 120 };
}

const makingGuide = new Map<string, Promise<string>>(), makingTagged = new Map<string, Promise<string>>();

/**
 * The whole beat in preview quality with the chime on it, so anyone can try singing on it before joining.
 * No account needed. The untagged beat still needs a confirmed email and the challenge licence.
 */
export async function taggedGuide(id: string) {
  const c = load(id);
  assertOpen(c);
  const a = one("SELECT id, owner_user_id, mime, object_key, scan_status FROM assets WHERE id=?", beatOf(c).master_asset_id);
  if (!a || a.scan_status !== "clean") throw notFound("The beat file isn't available");
  let tagged = c.tagged_source_id === a.id ? (c.tagged_asset_id as string | null) : null;
  if (!tagged) {
    let job = makingTagged.get(id);
    if (!job) {
      job = (async () => {
        const bytes = a.mime === "audio/wav" ? await fs.promises.readFile(keyPath(a.object_key)) : await decodeToWav(keyPath(a.object_key));
        const wav = encodeWav(makePreview(decodeWav(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)), { maxSeconds: 900 }));
        const mp3 = hasFfmpeg();
        const g = putObject({ ownerId: a.owner_user_id, kind: "challenge", filename: mp3 ? "tagged.mp3" : "tagged.wav", mime: mp3 ? "audio/mpeg" : "audio/wav", data: mp3 ? new Uint8Array(await wavToMp3(wav)) : wav }).id;
        const old = one("SELECT tagged_asset_id t FROM challenges WHERE id=?", id)?.t;
        run("UPDATE challenges SET tagged_asset_id=?, tagged_source_id=? WHERE id=?", g, a.id, id);
        if (old) removeAssets(old);
        return g;
      })().finally(() => makingTagged.delete(id));
      makingTagged.set(id, job);
    }
    tagged = await job;
  }
  return { url: signUrl(tagged, 120, "attachment"), expiresIn: 120 };
}

/** The same untagged beat for recording in the browser, as a smaller MP3 (kind to mobile data). Made once per challenge. */
export async function challengeGuide(actorIn: Actor | null, id: string) {
  const actor = requireVerified(actorIn);
  const c = load(id);
  assertJoined(c, actor.id);
  assertOpen(c);
  const a = one("SELECT id, owner_user_id, mime, object_key, scan_status FROM assets WHERE id=?", beatOf(c).master_asset_id);
  if (!a || a.scan_status !== "clean") throw notFound("The beat file isn't available");
  let guide = a.id as string;
  if (a.mime === "audio/wav" && hasFfmpeg()) {
    if (c.guide_asset_id && c.guide_source_id === a.id) guide = c.guide_asset_id;
    else {
      let job = makingGuide.get(id);
      if (!job) {
        job = (async () => {
          const data = new Uint8Array(await wavToMp3(new Uint8Array(await fs.promises.readFile(keyPath(a.object_key))), 256));
          const g = putObject({ ownerId: a.owner_user_id, kind: "challenge", filename: "beat.mp3", mime: "audio/mpeg", data }).id;
          run("UPDATE challenges SET guide_asset_id=?, guide_source_id=? WHERE id=?", g, a.id, id);
          if (c.guide_asset_id) removeAssets(c.guide_asset_id);
          return g;
        })().finally(() => makingGuide.delete(id));
        makingGuide.set(id, job);
      }
      // If it can't be compressed, the original still works; it's just a bigger download.
      guide = await job.catch((e) => { console.error(`[challenge] guide for ${id} failed: ${e?.message ?? e}`); return a.id as string; });
    }
  }
  audit(actor.id, "asset.download", "asset", guide, { challengeId: id, recorder: true });
  return { url: signUrl(guide, 120, "attachment"), expiresIn: 120 };
}

function dropGuide(c: any) {
  const x = one("SELECT guide_asset_id g, tagged_asset_id t FROM challenges WHERE id=?", c.id);
  if (!x?.g && !x?.t) return;
  run("UPDATE challenges SET guide_asset_id=NULL, guide_source_id=NULL, tagged_asset_id=NULL, tagged_source_id=NULL WHERE id=?", c.id);
  for (const a of [x.g, x.t]) if (a) removeAssets(a);
}

// ---------------- Entries
export function submitEntry(actorIn: Actor | null, id: string, file: { name: string; type: string; data: Uint8Array }, titleIn: unknown, artistIn: unknown = null) {
  const actor = requireVerified(actorIn);
  const c = load(id);
  assertJoined(c, actor.id);
  assertOpen(c);
  const title = z.string().trim().min(2, "Give your song a title").max(80).parse(titleIn);
  const artist = z.string().trim().min(2, "Add your artist name").max(60).parse(artistIn ?? actor.name.slice(0, 60));
  const kind = sniff(file.data);
  if (!(file.type in AUDIO_TYPES) && !/\.(wav|mp3)$/i.test(file.name)) throw badRequest("Upload an MP3 or WAV file");
  if (kind !== "wav" && kind !== "mp3") throw badRequest("File contents are not valid MP3/WAV audio");
  if (file.data.byteLength > MAX_AUDIO_BYTES) throw badRequest("Audio exceeds the 120 MB limit");
  const before = one("SELECT * FROM challenge_entries WHERE challenge_id=? AND user_id=?", id, actor.id);
  if (before?.removed_at) throw forbidden("Your entry was removed from this challenge");
  const obj = putObject({ ownerId: actor.id, kind: "challenge", filename: file.name, mime: kind === "wav" ? "audio/wav" : "audio/mpeg", data: file.data });
  if (obj.scanStatus !== "clean") throw badRequest("File failed the security scan and was quarantined");
  const entryId = (before?.id as string) ?? uuid();
  // A replacement only takes over once it has been processed, so a bad upload never loses the song already entered.
  if (before) run("UPDATE challenge_entries SET title=?, artist_name=?, pending_asset_id=?, error=NULL WHERE id=?", title, artist, obj.id, entryId);
  else insert("challenge_entries", { id: entryId, challenge_id: id, user_id: actor.id, title, artist_name: artist, pending_asset_id: obj.id, hue: crypto.randomInt(360), art_seed: crypto.randomInt(1, 9999), created_at: now() });
  if (before?.pending_asset_id) removeAssets(before.pending_asset_id);
  enqueue("process_challenge_entry", { entryId, assetId: obj.id });
  audit(actor.id, "challenge.enter", "challenge", id, { entryId, assetId: obj.id, checksum: obj.checksum, replaced: !!before });
  return { entryId };
}

registerJob("process_challenge_entry", async ({ entryId, assetId }: { entryId: string; assetId: string }) => {
  const asset = one("SELECT * FROM assets WHERE id=?", assetId);
  const entry = one("SELECT e.*, c.title challenge, c.host_user_id FROM challenge_entries e JOIN challenges c ON c.id=e.challenge_id WHERE e.id=?", entryId);
  if (!asset || entry?.pending_asset_id !== assetId) return; // withdrawn or replaced meanwhile
  const fail = (msg: string) => {
    const r = run("UPDATE challenge_entries SET pending_asset_id=NULL, error=? WHERE id=? AND pending_asset_id=?", msg, entryId, assetId);
    if (!Number(r.changes)) return;
    removeAssets(assetId);
    notify(entry.user_id, "challenge", "We couldn't use your challenge entry", msg, `/challenges/${entry.challenge_id}`);
  };
  const path = keyPath(asset.object_key);
  let pcm, wavBytes: Uint8Array;
  try {
    let bytes: Buffer;
    if (asset.mime === "audio/wav") bytes = fs.readFileSync(path);
    else {
      if (!hasFfmpeg()) throw new Error("MP3 decoding needs FFmpeg on the server");
      bytes = await decodeToWav(path);
    }
    wavBytes = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    pcm = decodeWav(wavBytes);
  } catch (e: any) {
    if (e instanceof FfmpegInterrupted) throw e; // the queue retries
    console.error(`[challenge] entry ${entryId}: could not decode — ${e?.message ?? e}`);
    return fail("We couldn't read that audio file. Export it again as a WAV or MP3 and upload it.");
  }
  const ms = durationMs(pcm);
  if (ms < MIN_ENTRY_MS) return fail(`Your song is ${Math.round(ms / 1000)} seconds long. Entries need at least ${MIN_ENTRY_MS / 1000} seconds.`);
  if (ms > MAX_ENTRY_MS) return fail(`Entries can be up to ${MAX_ENTRY_MS / 60_000} minutes long.`);
  const wf = JSON.stringify(peaks(pcm));
  // Stream a compressed copy (kind to mobile data); without FFmpeg the uploaded WAV is streamed as it is.
  let streamId = assetId;
  if (hasFfmpeg()) {
    try { streamId = putObject({ ownerId: asset.owner_user_id, kind: "challenge", filename: "entry.mp3", mime: "audio/mpeg", data: new Uint8Array(await wavToMp3(wavBytes, 160)) }).id; }
    catch (e: any) { if (e instanceof FfmpegInterrupted) throw e; console.error(`[challenge] entry ${entryId}: MP3 encode failed, keeping the upload — ${e?.message ?? e}`); }
  }
  const r = run("UPDATE challenge_entries SET stream_asset_id=?, pending_asset_id=NULL, error=NULL, waveform_json=?, duration_ms=? WHERE id=? AND pending_asset_id=?", streamId, wf, ms, entryId, assetId);
  if (!Number(r.changes)) { if (streamId !== assetId) removeAssets(streamId); return; }
  if (streamId !== assetId) removeAssets(assetId);
  removeAssets(entry.stream_asset_id);
  if (!entry.stream_asset_id) {
    const link = `/challenges/${entry.challenge_id}/entries/${entryId}`;
    notify(entry.user_id, "challenge", "Your entry is in 🎤", `“${entry.title}” is live in ${entry.challenge}. Share it with your people.`, link);
    notify(entry.host_user_id, "challenge", "New challenge entry", `“${entry.title}” was entered in ${entry.challenge}`, link);
  }
});

function ownEntry(actorIn: Actor | null, entryId: string) {
  const actor = requireActor(actorIn);
  const e = one("SELECT * FROM challenge_entries WHERE id=?", entryId);
  if (!e || e.removed_at) throw notFound("Entry not found");
  if (e.user_id !== actor.id) throw forbidden("You can only change your own entry");
  assertOpen(load(e.challenge_id));
  return { actor, e };
}

const entryCovers = (id: string, asset: string | null) => ({
  coverUrl: asset ? `/api/v1/challenge-entries/${id}/cover?v=${asset.slice(0, 8)}` : null,
  coverThumbUrl: asset ? `/api/v1/challenge-entries/${id}/cover?size=thumb&v=${asset.slice(0, 8)}` : null,
});

export async function setEntryCover(actorIn: Actor | null, entryId: string, file: { name: string; type: string; data: Uint8Array }) {
  ownEntry(actorIn, entryId);
  const { full, thumb, hue } = await encodeCover(file);
  const { actor, e } = ownEntry(actorIn, entryId); // encoding takes a moment: read the current covers again
  const a = putObject({ ownerId: actor.id, kind: "cover", filename: `entry-${entryId.slice(0, 8)}.webp`, mime: "image/webp", data: full });
  const t = putObject({ ownerId: actor.id, kind: "cover", filename: `entry-${entryId.slice(0, 8)}-thumb.webp`, mime: "image/webp", data: thumb });
  run("UPDATE challenge_entries SET cover_asset_id=?, cover_thumb_asset_id=?, hue=COALESCE(?, hue) WHERE id=?", a.id, t.id, hue, entryId);
  removeAssets(e.cover_asset_id, e.cover_thumb_asset_id);
  return entryCovers(entryId, a.id);
}

export function readEntryCover(entryId: string, size: "full" | "thumb") {
  const a = one(`SELECT a.object_key FROM challenge_entries e JOIN assets a ON a.id = ${size === "thumb" ? "e.cover_thumb_asset_id" : "e.cover_asset_id"} WHERE e.id=? AND e.removed_at IS NULL`, entryId);
  if (!a) return null;
  try { return fs.readFileSync(keyPath(a.object_key)); } catch { return null; }
}

export function entryAudioUrl(entryId: string) {
  const e = one("SELECT stream_asset_id FROM challenge_entries WHERE id=? AND removed_at IS NULL", entryId);
  if (!e?.stream_asset_id) throw notFound("This entry isn't available");
  return signUrl(e.stream_asset_id, 1800);
}

/** An artist takes their own entry out, before voting starts. */
export function withdrawEntry(actorIn: Actor | null, entryId: string) {
  const { actor, e } = ownEntry(actorIn, entryId);
  run("DELETE FROM challenge_entries WHERE id=?", entryId);
  removeAssets(e.stream_asset_id, e.pending_asset_id, e.cover_asset_id, e.cover_thumb_asset_id);
  audit(actor.id, "challenge.withdraw", "challenge", e.challenge_id, { entryId });
}

/** The producer or an admin removes an entry that breaks the rules. The artist is told why. */
export function removeEntry(actorIn: Actor | null, entryId: string, reasonIn: unknown) {
  const actor = requireActor(actorIn);
  const reason = z.string().trim().min(10, "Give a reason (10+ characters). The artist will see it").max(300).parse(reasonIn);
  return tx(() => {
    const e = one("SELECT e.*, c.host_user_id, c.status, c.title challenge FROM challenge_entries e JOIN challenges c ON c.id=e.challenge_id WHERE e.id=?", entryId);
    if (!e || e.removed_at) throw notFound("Entry not found");
    const admin = hasRole(actor, "admin");
    if (e.host_user_id !== actor.id && !admin) throw forbidden("Only the producer can remove entries");
    if (!admin && !["open", "voting", "judging"].includes(e.status)) throw conflict("This challenge has ended");
    run("UPDATE challenge_entries SET removed_at=?, removed_reason=? WHERE id=?", now(), reason, entryId);
    notify(e.user_id, "moderation", `Your entry “${e.title}” was removed`, `${e.challenge}: ${reason}`, `/challenges/${e.challenge_id}`);
    audit(actor.id, "challenge.entry_remove", "challenge", e.challenge_id, { entryId, reason });
  });
}

export function reportEntry(actorIn: Actor | null, entryId: string, reasonIn: unknown) {
  const actor = requireActor(actorIn);
  const reason = z.string().trim().min(10, "Describe the issue (10+ characters)").max(1000).parse(reasonIn);
  const e = one("SELECT id, title, challenge_id FROM challenge_entries WHERE id=? AND removed_at IS NULL", entryId);
  if (!e) throw notFound("Entry not found");
  for (const admin of all("SELECT user_id FROM user_roles WHERE role='admin'")) notify(admin.user_id, "moderation", `Challenge entry reported: “${e.title}”`, reason.slice(0, 300), `/challenges/${e.challenge_id}/entries/${entryId}`);
  audit(actor.id, "challenge.entry_report", "challenge", e.challenge_id, { entryId, reason });
}

// ---------------- Voting
const myVotes = (id: string, userId: string) => one<{ n: number }>("SELECT COUNT(*) n FROM challenge_matchups WHERE challenge_id=? AND voter_id=? AND voted_at IS NOT NULL", id, userId)!.n;

function assertCanVote(c: any, actor: Actor) {
  if (c.status !== "voting" || c.voting_close_at <= now()) throw conflict(c.status === "open" ? "Voting hasn't started yet" : "Voting has closed");
  if (c.host_user_id === actor.id) throw forbidden("You choose the winner, so you don't vote");
}

/** The inbox behind an address: "+tags" (and dots, at Gmail) all reach the same person. */
export function inboxOf(email: string) {
  const [name, domain] = email.toLowerCase().split("@"), box = name.split("+")[0];
  return /^(gmail|googlemail)\.com$/.test(domain) ? `${box.replaceAll(".", "")}@gmail.com` : `${box}@${domain}`;
}
/** One person, one ballot: someone else voting from the same inbox stops this account's first vote. */
function assertOneBallot(id: string, actor: Actor) {
  if (myVotes(id, actor.id)) return;
  const inbox = inboxOf(actor.email);
  const others = all("SELECT DISTINCT u.email FROM challenge_matchups m JOIN users u ON u.id=m.voter_id WHERE m.challenge_id=? AND m.voted_at IS NOT NULL AND m.voter_id!=?", id, actor.id);
  if (others.some((o) => inboxOf(o.email) === inbox)) throw forbidden("You've already voted here with another version of this email address");
}

/** Blind on purpose: no names, titles or entry ids until the vote is in. */
function pairView(m: any, byId: Map<string, any>, userId: string) {
  const side = (id: string) => {
    const e = byId.get(id)!;
    return { src: signUrl(e.stream_asset_id, 3600), waveform: e.waveform_json ? (JSON.parse(e.waveform_json) as number[]) : null, durationMs: e.duration_ms as number };
  };
  return { done: false as const, id: m.id as string, a: side(m.entry_a), b: side(m.entry_b), votes: myVotes(m.challenge_id, userId) };
}

/** Next pair for this listener: entries voted on least often come first, so every song gets a fair number of listens. */
export function nextPair(actorIn: Actor | null, id: string) {
  const actor = requireVerified(actorIn);
  return tx(() => {
    const c = load(id);
    assertCanVote(c, actor);
    assertOneBallot(id, actor);
    const entries = readyEntries(id).filter((e) => e.user_id !== actor.id);
    const byId = new Map(entries.map((e) => [e.id as string, e]));
    const open = one("SELECT * FROM challenge_matchups WHERE challenge_id=? AND voter_id=? AND voted_at IS NULL AND skipped_at IS NULL", id, actor.id);
    if (open) {
      if (byId.has(open.entry_a) && byId.has(open.entry_b)) return pairView(open, byId, actor.id);
      run("UPDATE challenge_matchups SET skipped_at=? WHERE id=?", now(), open.id); // one of the two was removed
    }
    const seen = new Set(all("SELECT pair_key FROM challenge_matchups WHERE challenge_id=? AND voter_id=?", id, actor.id).map((m) => m.pair_key as string));
    const heard = new Map<string, number>();
    for (const m of all("SELECT entry_a, entry_b FROM challenge_matchups WHERE challenge_id=? AND voted_at IS NOT NULL", id))
      for (const e of [m.entry_a, m.entry_b]) heard.set(e, (heard.get(e) ?? 0) + 1);
    let best: { key: string; a: string; b: string; heard: number; r: number } | null = null;
    for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
      const [a, b] = [entries[i].id as string, entries[j].id as string].sort();
      const key = `${a}:${b}`;
      if (seen.has(key)) continue;
      const n = (heard.get(a) ?? 0) + (heard.get(b) ?? 0), r = Math.random();
      if (!best || n < best.heard || (n === best.heard && r < best.r)) best = { key, a, b, heard: n, r };
    }
    if (!best) return { done: true as const, votes: myVotes(id, actor.id) };
    const flip = crypto.randomInt(2) === 1;
    const m = { id: uuid(), challenge_id: id, voter_id: actor.id, pair_key: best.key, entry_a: flip ? best.b : best.a, entry_b: flip ? best.a : best.b, served_at: now() };
    insert("challenge_matchups", m);
    return pairView(m, byId, actor.id);
  });
}

const voteInput = z.union([
  z.object({ skip: z.literal(true) }),
  z.object({ choice: z.enum(["a", "b"]), heardA: z.number().min(0), heardB: z.number().min(0) }),
]);

export function voteOnPair(actorIn: Actor | null, matchupId: string, input: unknown) {
  const actor = requireVerified(actorIn);
  const d = voteInput.parse(input);
  const m = one("SELECT * FROM challenge_matchups WHERE id=? AND voter_id=?", matchupId, actor.id);
  if (!m) throw notFound("That pair wasn't given to you");
  assertCanVote(load(m.challenge_id), actor);
  assertOneBallot(m.challenge_id, actor);
  if (m.voted_at || m.skipped_at) throw conflict("You've already dealt with this pair");
  const skip = () => run("UPDATE challenge_matchups SET skipped_at=? WHERE id=?", now(), m.id);
  if ("skip" in d) { skip(); return { skipped: true as const }; }
  // The browser reports listening time; the server checks that this much time has really passed since it served the pair.
  const elapsed = Date.now() - Date.parse(m.served_at);
  if (d.heardA < LISTEN_MS || d.heardB < LISTEN_MS || d.heardA + d.heardB > elapsed + 2000) throw badRequest(`Listen to at least ${LISTEN_MS / 1000} seconds of both songs first`, "listen_first");
  const names = (id: string) => one("SELECT e.id, e.title, e.removed_at, e.artist_name artist FROM challenge_entries e WHERE e.id=?", id)!;
  const a = names(m.entry_a), b = names(m.entry_b);
  if (a.removed_at || b.removed_at) { skip(); throw conflict("One of these songs was removed, so this pair doesn't count", "pair_gone"); }
  run("UPDATE challenge_matchups SET winner_entry_id=?, voted_at=? WHERE id=?", d.choice === "a" ? m.entry_a : m.entry_b, now(), m.id);
  const show = (e: any) => ({ entryId: e.id as string, title: e.title as string, artist: e.artist as string });
  return { skipped: false as const, a: show(a), b: show(b), votes: myVotes(m.challenge_id, actor.id) };
}

/** Ranked by share of pairs won, pulled towards 50% when an entry has few votes so one lucky vote can't top the list. */
export function rank(challengeId: string) {
  const entries = readyEntries(challengeId);
  const tally = new Map(entries.map((e) => [e.id as string, { wins: 0, shown: 0 }]));
  for (const m of all("SELECT entry_a, entry_b, winner_entry_id FROM challenge_matchups WHERE challenge_id=? AND voted_at IS NOT NULL", challengeId)) {
    const a = tally.get(m.entry_a), b = tally.get(m.entry_b);
    if (!a || !b) continue; // pairs with a removed entry don't count for either side
    a.shown++; b.shown++;
    tally.get(m.winner_entry_id)!.wins++;
  }
  return entries
    .map((e) => { const t = tally.get(e.id)!; return { entry: e, ...t, score: (t.wins + 2) / (t.shown + 4) }; })
    .sort((x, y) => y.score - x.score || y.wins - x.wins || (x.entry.created_at < y.entry.created_at ? -1 : 1));
}

// ---------------- Winner
export function pickWinner(actorIn: Actor | null, id: string, entryId: string) {
  const actor = requireActor(actorIn);
  return tx(() => {
    const c = load(id);
    if (c.host_user_id !== actor.id) throw forbidden("Only the producer picks the winner");
    if (c.status !== "judging") throw conflict(c.status === "finished" ? "The winner has already been chosen" : "You can pick the winner once voting has closed");
    if (!rank(id).slice(0, FINALISTS).some((r) => r.entry.id === entryId)) throw badRequest(`Choose one of the fans' top ${FINALISTS}`);
    return finish(c, entryId, "host");
  });
}

function finish(c: any, entryId: string, by: "host" | "fans") {
  const e = one("SELECT * FROM challenge_entries WHERE id=?", entryId)!;
  const { orderId } = grantPrizeLicence(e.user_id, c.prize_license_version_id, c.title);
  run("UPDATE challenges SET status='finished', winner_entry_id=?, winner_order_id=?, decided_by=?, finished_at=? WHERE id=?", entryId, orderId, by, now(), c.id);
  dropGuide(c);
  audit(by === "host" ? c.host_user_id : null, "challenge.winner", "challenge", c.id, { entryId, orderId, by });
  const link = `/challenges/${c.id}`;
  notify(e.user_id, "challenge", `You won “${c.title}” 🏆`, `Your licence is ready in your library.${c.extra_prize ? ` You also won: ${c.extra_prize}.` : ""}`, `/orders/${orderId}`);
  notify(c.host_user_id, "challenge", `“${c.title}” has a winner`, by === "fans" ? `Time to choose ran out, so the fans' favourite, “${e.title}”, won.${c.extra_prize ? ` Remember to deliver: ${c.extra_prize}` : ""}` : `You picked “${e.title}”.${c.extra_prize ? ` Remember to deliver: ${c.extra_prize}` : ""}`, link);
  for (const p of all("SELECT user_id FROM challenge_entries WHERE challenge_id=? AND id!=? AND removed_at IS NULL", c.id, entryId)) notify(p.user_id, "challenge", `The results of “${c.title}” are out`, "See who won and how the fans voted.", link);
  return { orderId };
}

// ---------------- Phases move on by the clock
registerSweep(() => {
  const t = now();
  for (const { id } of all(
    `SELECT c.id FROM challenges c JOIN beats b ON b.id=c.beat_id
     WHERE (c.status='open' AND c.entries_close_at<=?) OR (c.status='voting' AND c.voting_close_at<=?) OR (c.status='judging' AND c.judge_by_at<=?)
        OR (c.status IN ('open','voting','judging') AND b.status='taken_down')`, t, t, t)) {
    try { tx(() => advance(id)); } catch (e) { console.error(`[challenge] ${id}`, e); }
  }
});

function advance(id: string) {
  const c = load(id);
  const link = `/challenges/${id}`;
  if (beatOf(c).status === "taken_down") {
    notify(c.host_user_id, "challenge", `“${c.title}” was cancelled`, "The beat was taken down.", link);
    return cancel(c, "The beat was taken down.");
  }
  if (c.status === "open") {
    const stillProcessing = one("SELECT 1 FROM challenge_entries WHERE challenge_id=? AND pending_asset_id IS NOT NULL AND removed_at IS NULL", id);
    if (stillProcessing && Date.now() - Date.parse(c.entries_close_at) < PROCESSING_GRACE_MS) return;
  }
  const entries = readyEntries(id);
  if (entries.length === 0) {
    notify(c.host_user_id, "challenge", `“${c.title}” ended without entries`, "You can start a new challenge whenever you like.", link);
    return cancel(c, "It ended without any entries.");
  }
  if (c.status === "open" && entries.length > 1) {
    run("UPDATE challenges SET status='voting' WHERE id=?", id);
    for (const e of entries) notify(e.user_id, "challenge", `Voting is open in “${c.title}”`, "Share the challenge so people come and listen. They hear songs in random pairs, without names.", link);
    notify(c.host_user_id, "challenge", `Voting is open in “${c.title}”`, `${entries.length} songs are in. Share the link to bring in listeners.`, link);
  } else if (c.status !== "judging") {
    // Voting has closed, or there was a single entry and so nothing to vote on.
    run("UPDATE challenges SET status='judging', judge_by_at=? WHERE id=?", new Date(Date.now() + JUDGE_DAYS * DAY).toISOString(), id);
    notify(c.host_user_id, "challenge", `Pick the winner of “${c.title}”`, `Choose from the fans' top songs within ${JUDGE_DAYS} days, or the fans' favourite wins.`, link);
  } else finish(c, rank(id)[0].entry.id, "fans");
}

// ---------------- Views
const publicEntry = (e: any) => ({
  id: e.id as string, challengeId: e.challenge_id as string, title: e.title as string, artist: e.artist as string, artistAvatar: avatarUrl(e.user_id, e.avatar_asset_id) as string | null,
  hue: e.hue as number, artSeed: e.art_seed as number, ...entryCovers(e.id, e.cover_asset_id),
  waveform: e.waveform_json ? (JSON.parse(e.waveform_json) as number[]) : null, durationMs: e.duration_ms as number | null,
});

function summary(c: any) {
  const b = beatOf(c);
  const lic = one("SELECT tier, name, terms_json, price_minor, price_mode FROM license_versions WHERE id=?", c.prize_license_version_id)!;
  const terms = JSON.parse(lic.terms_json) as LicenseTerms;
  const n = (sql: string) => one<{ n: number }>(sql, c.id)!.n;
  const listed = ["published", "exclusive_sold"].includes(b.status);
  return {
    id: c.id as string, title: c.title as string, brief: c.brief as string, extraPrize: c.extra_prize as string, status: c.status as "open" | "voting" | "judging" | "finished" | "cancelled",
    entriesCloseAt: c.entries_close_at as string, votingCloseAt: c.voting_close_at as string, judgeByAt: c.judge_by_at as string, cancelReason: c.cancel_reason as string | null,
    beat: {
      id: b.id as string, title: b.title as string, genre: b.genre as string, bpm: b.bpm as number, key: b.musical_key as string, hue: b.hue as number, artSeed: b.art_seed as number, ...coverUrls(b.id, b.cover_asset_id),
      waveform: b.waveform_json ? (JSON.parse(b.waveform_json) as number[]) : null,
      listed, previewUrl: listed && b.preview_asset_id ? `/api/v1/beats/${b.id}/preview` : null,
    },
    host: { name: b.producer as string, slug: b.slug as string },
    prize: { tier: lic.tier as string, name: lic.name as string, valueMinor: lic.price_mode === "offer" ? null : (lic.price_minor as number), summary: terms.summary, files: terms.includedFiles },
    counts: {
      joined: n("SELECT COUNT(*) n FROM challenge_participants WHERE challenge_id=?"),
      entries: n("SELECT COUNT(*) n FROM challenge_entries WHERE challenge_id=? AND stream_asset_id IS NOT NULL AND removed_at IS NULL"),
      votes: n("SELECT COUNT(*) n FROM challenge_matchups WHERE challenge_id=? AND voted_at IS NOT NULL"),
    },
  };
}
export type ChallengeSummary = ReturnType<typeof summary>;

export function listChallenges() {
  return all(
    `SELECT * FROM challenges WHERE status!='cancelled'
     ORDER BY CASE status WHEN 'voting' THEN 0 WHEN 'open' THEN 1 WHEN 'judging' THEN 2 ELSE 3 END, CASE WHEN status='finished' THEN finished_at END DESC, entries_close_at LIMIT 60`,
  ).map((c) => {
    const w = c.winner_entry_id ? one("SELECT e.title, e.artist_name artist FROM challenge_entries e WHERE e.id=?", c.winner_entry_id) : null;
    return { ...summary(c), winner: w ? { title: w.title as string, artist: w.artist as string } : null };
  });
}

export function myChallenges(actorIn: Actor | null) {
  const actor = requireActor(actorIn);
  return all("SELECT * FROM challenges WHERE host_user_id=? ORDER BY created_at DESC LIMIT 100", actor.id).map(summary);
}

export function getChallenge(actor: Actor | null, id: string) {
  const c = load(id);
  const s = summary(c);
  // Scores stay hidden, from everyone, until voting has closed.
  const entries = ["judging", "finished"].includes(c.status)
    ? rank(id).map((r, i) => ({ ...publicEntry(r.entry), rank: i + 1, wins: r.wins, shown: r.shown }))
    : readyEntries(id).reverse().map((e) => ({ ...publicEntry(e), rank: 0, wins: 0, shown: 0 }));
  const winnerUser = c.winner_entry_id ? (one("SELECT user_id FROM challenge_entries WHERE id=?", c.winner_entry_id)!.user_id as string) : null;
  // Only the producer and the winner see each other's address (the challenge licence says so).
  const contactId = !actor || !winnerUser ? null : actor.id === c.host_user_id ? winnerUser : actor.id === winnerUser ? c.host_user_id : null;
  const mine = actor ? one("SELECT * FROM challenge_entries WHERE challenge_id=? AND user_id=?", id, actor.id) : null;
  return {
    ...s, entries,
    winnerEntryId: c.winner_entry_id as string | null, decidedBy: c.decided_by as "host" | "fans" | null,
    terms: challengeTerms(s.beat.title, s.host.name),
    viewer: {
      signedIn: !!actor, name: actor?.name ?? "", email: actor?.email ?? "", verified: !!actor?.emailVerified, isHost: actor?.id === c.host_user_id, isAdmin: !!actor && hasRole(actor, "admin"),
      joined: !!actor && !!one("SELECT 1 FROM challenge_participants WHERE challenge_id=? AND user_id=?", id, actor.id),
      entry: mine ? {
        id: mine.id as string, title: mine.title as string, artist: mine.artist_name as string, live: !!mine.stream_asset_id && !mine.removed_at, processing: !!mine.pending_asset_id,
        error: mine.error as string | null, removed: mine.removed_at ? (mine.removed_reason as string) : null, ...entryCovers(mine.id, mine.cover_asset_id),
      } : null,
      contactEmail: contactId ? (one("SELECT email FROM users WHERE id=?", contactId)!.email as string) : null,
      winnerOrderId: mine && mine.id === c.winner_entry_id ? (c.winner_order_id as string) : null,
    },
  };
}
export type ChallengeView = ReturnType<typeof getChallenge>;

export function getEntry(actor: Actor | null, challengeId: string, entryId: string) {
  const e = one("SELECT e.*, e.artist_name artist, u.avatar_asset_id FROM challenge_entries e JOIN users u ON u.id=e.user_id WHERE e.id=? AND e.challenge_id=? AND e.stream_asset_id IS NOT NULL AND e.removed_at IS NULL", entryId, challengeId);
  if (!e) throw notFound("Entry not found");
  const c = load(challengeId);
  return {
    entry: publicEntry(e), challenge: summary(c), isWinner: c.winner_entry_id === entryId, signedIn: !!actor, isMine: actor?.id === e.user_id,
    canRemove: !!actor && (hasRole(actor, "admin") || (actor.id === c.host_user_id && ["open", "voting", "judging"].includes(c.status))),
  };
}
