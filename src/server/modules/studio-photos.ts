// Studio photo gallery: upload (re-encoded to WebP, resized, metadata stripped), order, caption, cover, delete.
// Photos are public marketing images, served from /api/v1/studio-photos/{id} with long-lived caching.
import fs from "node:fs";
import sharp from "sharp";
import { z } from "zod";
import { all, now, one, run, tx, uuid } from "../db.ts";
import { type Actor, requireStudio } from "../auth.ts";
import { badRequest, notFound } from "../errors.ts";
import { audit } from "../audit.ts";
import { keyPath, putObject, scan } from "../storage.ts";

export const MAX_PHOTOS = 12;
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const FULL_PX = 2000;
const THUMB_PX = 720;

export type StudioPhoto = { id: string; caption: string; width: number; height: number; url: string; thumbUrl: string };

const toPublic = (p: any): StudioPhoto => ({
  id: p.id, caption: p.caption, width: p.width, height: p.height,
  url: `/api/v1/studio-photos/${p.id}`, thumbUrl: `/api/v1/studio-photos/${p.id}?size=thumb`,
});

export function studioPhotos(studioId: string): StudioPhoto[] {
  return all("SELECT * FROM studio_photos WHERE studio_id=? ORDER BY position, created_at", studioId).map(toPublic);
}

export async function addStudioPhoto(actorIn: Actor | null, studioId: string, file: { name: string; type: string; data: Uint8Array }, caption = "") {
  const { actor } = requireStudio(actorIn, studioId, "manager");
  if (file.data.byteLength > MAX_PHOTO_BYTES) throw badRequest("Photos can be up to 15 MB");
  if (file.data.byteLength < 100) throw badRequest("That file is empty");
  if (scan(file.data) !== "clean") throw badRequest("That file doesn't look like a photo");
  const count = one<{ n: number }>("SELECT COUNT(*) n FROM studio_photos WHERE studio_id=?", studioId)!.n;
  if (count >= MAX_PHOTOS) throw badRequest(`You can show up to ${MAX_PHOTOS} photos — remove one first`);

  // Decoding with sharp is the real type check: anything that isn't a readable image is refused.
  let full: { data: Buffer; info: { width: number; height: number } }, thumb: Buffer;
  try {
    const src = sharp(Buffer.from(file.data), { failOn: "error", limitInputPixels: 80_000_000 }).rotate(); // honour EXIF orientation
    const meta = await src.metadata();
    if (!meta.width || !meta.height) throw new Error("no dimensions");
    if (Math.min(meta.width, meta.height) < 320) throw badRequest("That photo is too small — use one at least 320px on each side");
    full = await src.clone().resize(FULL_PX, FULL_PX, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    thumb = await src.clone().resize(THUMB_PX, THUMB_PX, { fit: "inside", withoutEnlargement: true }).webp({ quality: 74 }).toBuffer();
  } catch (e: any) {
    if (e?.status) throw e;
    throw badRequest("Couldn't read that image — upload a JPG, PNG, WebP or HEIC photo");
  }
  const base = `studio-${studioId.slice(0, 8)}`;
  const a = putObject({ ownerId: actor.id, kind: "studio_photo", filename: `${base}.webp`, mime: "image/webp", data: full.data });
  const t = putObject({ ownerId: actor.id, kind: "studio_photo", filename: `${base}-thumb.webp`, mime: "image/webp", data: thumb });
  const id = uuid();
  const pos = one<{ p: number }>("SELECT COALESCE(MAX(position), -1) + 1 p FROM studio_photos WHERE studio_id=?", studioId)!.p;
  run("INSERT INTO studio_photos (id, studio_id, asset_id, thumb_asset_id, width, height, caption, position, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
    id, studioId, a.id, t.id, full.info.width, full.info.height, caption.trim().slice(0, 120), pos, now());
  audit(actor.id, "studio.photo_add", "studio", studioId, { photoId: id });
  return toPublic(one("SELECT * FROM studio_photos WHERE id=?", id));
}

const editInput = z.object({ caption: z.string().max(120).optional(), move: z.enum(["cover", "left", "right"]).optional() });

export function updateStudioPhoto(actorIn: Actor | null, studioId: string, photoId: string, input: unknown) {
  const { actor } = requireStudio(actorIn, studioId, "manager");
  const d = editInput.parse(input);
  return tx(() => {
    const photo = one("SELECT * FROM studio_photos WHERE id=? AND studio_id=?", photoId, studioId);
    if (!photo) throw notFound("Photo not found");
    if (d.caption !== undefined) run("UPDATE studio_photos SET caption=? WHERE id=?", d.caption.trim(), photoId);
    if (d.move) {
      const ids = all("SELECT id FROM studio_photos WHERE studio_id=? ORDER BY position, created_at", studioId).map((r) => r.id as string);
      const i = ids.indexOf(photoId);
      ids.splice(i, 1);
      const to = d.move === "cover" ? 0 : d.move === "left" ? Math.max(0, i - 1) : Math.min(ids.length, i + 1);
      ids.splice(to, 0, photoId);
      ids.forEach((id, n) => run("UPDATE studio_photos SET position=? WHERE id=?", n, id));
    }
    audit(actor.id, "studio.photo_edit", "studio", studioId, { photoId, ...d });
    return studioPhotos(studioId);
  });
}

export function deleteStudioPhoto(actorIn: Actor | null, studioId: string, photoId: string) {
  const { actor } = requireStudio(actorIn, studioId, "manager");
  const photo = one("SELECT * FROM studio_photos WHERE id=? AND studio_id=?", photoId, studioId);
  if (!photo) throw notFound("Photo not found");
  tx(() => {
    run("DELETE FROM studio_photos WHERE id=?", photoId);
    all("SELECT id FROM studio_photos WHERE studio_id=? ORDER BY position, created_at", studioId).forEach((r, n) => run("UPDATE studio_photos SET position=? WHERE id=?", n, r.id));
  });
  for (const assetId of [photo.asset_id, photo.thumb_asset_id]) {
    const a = one("SELECT object_key FROM assets WHERE id=?", assetId);
    if (a) { try { fs.rmSync(keyPath(a.object_key), { force: true }); } catch { /* already gone */ } }
    run("DELETE FROM assets WHERE id=?", assetId);
  }
  audit(actor.id, "studio.photo_delete", "studio", studioId, { photoId });
  return studioPhotos(studioId);
}

/** Bytes for the public image route. Only images attached to a studio gallery are served. */
export function readStudioPhoto(photoId: string, size: "full" | "thumb") {
  if (!/^[0-9a-f-]{36}$/.test(photoId)) return null;
  const p = one(`SELECT a.object_key FROM studio_photos sp JOIN assets a ON a.id = ${size === "thumb" ? "sp.thumb_asset_id" : "sp.asset_id"} WHERE sp.id=?`, photoId);
  if (!p) return null;
  try { return fs.readFileSync(keyPath(p.object_key)); } catch { return null; }
}
