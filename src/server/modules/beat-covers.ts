// Beat cover art: producers upload an image; it's cropped square, re-encoded to WebP (metadata stripped),
// and its dominant colour becomes the beat's accent hue so the player glow and waveforms match the art.
import fs from "node:fs";
import sharp from "sharp";
import { one, run } from "../db.ts";
import type { Actor } from "../auth.ts";
import { badRequest, conflict } from "../errors.ts";
import { audit } from "../audit.ts";
import { keyPath, putObject, scan } from "../storage.ts";
import { coverUrls, ownBeat } from "./catalog.ts";

export const MAX_COVER_BYTES = 15 * 1024 * 1024;
const FULL_PX = 1400;
const THUMB_PX = 400;
const MIN_PX = 500;

export function removeAssets(...ids: (string | null)[]) {
  for (const id of ids) {
    if (!id) continue;
    const a = one("SELECT object_key FROM assets WHERE id=?", id);
    if (a) { try { fs.rmSync(keyPath(a.object_key), { force: true }); } catch { /* already gone */ } }
    run("DELETE FROM assets WHERE id=?", id);
  }
}

/** RGB → hue (0–359), or null for near-grey colours that make a poor accent. */
function hueOf({ r, g, b }: { r: number; g: number; b: number }) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (s < 0.18 || l < 0.08 || l > 0.94) return null;
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}

/** Validate an uploaded image and return it as square WebP (full and thumb) plus its accent hue. */
export async function encodeCover(file: { data: Uint8Array }) {
  if (file.data.byteLength > MAX_COVER_BYTES) throw badRequest("Cover art can be up to 15 MB");
  if (file.data.byteLength < 100 || scan(file.data) !== "clean") throw badRequest("That file doesn't look like an image");
  try {
    const src = sharp(Buffer.from(file.data), { failOn: "error", limitInputPixels: 80_000_000 }).rotate();
    const meta = await src.metadata();
    if (!meta.width || !meta.height) throw new Error("no dimensions");
    if (Math.min(meta.width, meta.height) < MIN_PX) throw badRequest(`Cover art must be at least ${MIN_PX}×${MIN_PX}px (square works best)`);
    // Square crop, keeping the most interesting part of non-square images.
    const full = await src.clone().resize(FULL_PX, FULL_PX, { fit: "cover", position: sharp.strategy.attention, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
    const thumb = await sharp(full).resize(THUMB_PX, THUMB_PX).webp({ quality: 76 }).toBuffer();
    return { full, thumb, hue: hueOf((await sharp(thumb).stats()).dominant) };
  } catch (e: any) {
    if (e?.status) throw e;
    throw badRequest("Couldn't read that image — upload a JPG, PNG, WebP or HEIC file");
  }
}

export async function setBeatCover(actorIn: Actor | null, beatId: string, file: { name: string; type: string; data: Uint8Array }) {
  const { actor, beat } = ownBeat(actorIn, beatId);
  if (["exclusive_sold", "taken_down"].includes(beat.status)) throw conflict("This listing is locked");
  const { full, thumb, hue } = await encodeCover(file);
  const a = putObject({ ownerId: actor.id, kind: "cover", filename: `cover-${beatId.slice(0, 8)}.webp`, mime: "image/webp", data: full });
  const t = putObject({ ownerId: actor.id, kind: "cover", filename: `cover-${beatId.slice(0, 8)}-thumb.webp`, mime: "image/webp", data: thumb });
  run("UPDATE beats SET cover_asset_id=?, cover_thumb_asset_id=?, hue=COALESCE(?, hue) WHERE id=?", a.id, t.id, hue, beatId);
  removeAssets(beat.cover_asset_id, beat.cover_thumb_asset_id);
  audit(actor.id, "beat.cover_set", "beat", beatId);
  return { ...coverUrls(beatId, a.id), hue: hue ?? beat.hue };
}

export function removeBeatCover(actorIn: Actor | null, beatId: string) {
  const { actor, beat } = ownBeat(actorIn, beatId);
  if (["exclusive_sold", "taken_down"].includes(beat.status)) throw conflict("This listing is locked");
  run("UPDATE beats SET cover_asset_id=NULL, cover_thumb_asset_id=NULL WHERE id=?", beatId);
  removeAssets(beat.cover_asset_id, beat.cover_thumb_asset_id);
  audit(actor.id, "beat.cover_remove", "beat", beatId);
  return coverUrls(beatId, null);
}

/** Cover bytes for public display: any beat that is or was on sale (drafts only to their producer). */
export function readBeatCover(beatId: string, size: "full" | "thumb", viewerId: string | null) {
  if (!/^[0-9a-f-]{36}$/.test(beatId)) return null;
  const b = one(
    `SELECT b.status, p.user_id, a.object_key FROM beats b JOIN producer_profiles p ON p.id=b.producer_id
     JOIN assets a ON a.id = ${size === "thumb" ? "b.cover_thumb_asset_id" : "b.cover_asset_id"} WHERE b.id=?`, beatId);
  if (!b) return null;
  const isPublic = ["published", "unpublished", "exclusive_sold"].includes(b.status);
  if (!isPublic && b.user_id !== viewerId) return null;
  try { return { bytes: fs.readFileSync(keyPath(b.object_key)), isPublic }; } catch { return null; }
}
