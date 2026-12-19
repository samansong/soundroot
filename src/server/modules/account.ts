// Account settings: name, phone, profile photo, email change (re-verified) and password change.
import fs from "node:fs";
import sharp from "sharp";
import { z } from "zod";
import { one, run } from "../db.ts";
import { type Actor, avatarUrl, destroyOtherSessions, hashPassword, NO_PASSWORD, requireActor, verifyPassword } from "../auth.ts";
import { badRequest, conflict, unauthorized } from "../errors.ts";
import { audit, notify } from "../audit.ts";
import { keyPath, putObject, scan } from "../storage.ts";
import { queueSecurityNotice, queueVerificationEmail } from "../email/send.ts";

export function getAccount(actorIn: Actor | null) {
  const a = requireActor(actorIn);
  const p = one("SELECT display_name, slug, bio, city FROM producer_profiles WHERE user_id=?", a.id);
  return {
    name: a.name, email: a.email, phone: a.phone ?? "", emailVerified: a.emailVerified, avatarUrl: a.avatarUrl, roles: a.roles,
    hasPassword: one("SELECT password_hash h FROM users WHERE id=?", a.id)!.h !== NO_PASSWORD,
    producer: p ? { displayName: p.display_name, slug: p.slug, bio: p.bio, city: p.city } : null,
  };
}

export function updateAccount(actorIn: Actor | null, input: unknown) {
  const a = requireActor(actorIn);
  const d = z.object({ name: z.string().trim().min(2, "Name needs at least 2 characters").max(60), phone: z.string().trim().max(30).regex(/^[+\d\s()-]*$/, "Use digits, spaces, + ( ) or -").default("") }).parse(input);
  run("UPDATE users SET name=?, phone=? WHERE id=?", d.name, d.phone || null, a.id);
  audit(a.id, "account.update", "user", a.id, { name: d.name, phone: !!d.phone });
  return { ok: true };
}

export function changeEmail(actorIn: Actor | null, input: unknown) {
  const a = requireActor(actorIn);
  const d = z.object({ email: z.string().trim().toLowerCase().email().max(120), password: z.string().min(1).max(200) }).parse(input);
  const u = one("SELECT password_hash, email FROM users WHERE id=?", a.id)!;
  if (u.password_hash === NO_PASSWORD) throw badRequest("Choose a password first, then you can change your email");
  if (!verifyPassword(d.password, u.password_hash)) throw unauthorized("Your current password is incorrect");
  if (d.email === u.email) throw badRequest("That's already your email address");
  if (one("SELECT 1 FROM users WHERE email=?", d.email)) throw conflict("Another account already uses that email");
  run("UPDATE users SET email=?, email_verified_at=NULL WHERE id=?", d.email, a.id);
  audit(a.id, "account.email_change", "user", a.id, { from: u.email, to: d.email });
  queueVerificationEmail(a.id); // to the new address
  queueSecurityNotice(u.email, a.name, "Your SoundzRoot email was changed", `The email on your account was changed to ${d.email}. If you didn't do this, reply to this email or contact support straight away.`);
  notify(a.id, "security", "Email changed — please confirm it", `We sent a confirmation link to ${d.email}.`, "/settings/account");
  return { email: d.email, emailVerified: false };
}

export function changePassword(actorIn: Actor | null, input: unknown, currentSessionToken?: string) {
  const a = requireActor(actorIn);
  const d = z.object({ current: z.string().max(200).default(""), next: z.string().min(10, "Use at least 10 characters").max(200) }).parse(input);
  const u = one("SELECT password_hash FROM users WHERE id=?", a.id)!;
  const first = u.password_hash === NO_PASSWORD; // joined with an email code
  if (!first && !verifyPassword(d.current, u.password_hash)) throw unauthorized("Your current password is incorrect");
  if (d.current === d.next) throw badRequest("Choose a different password from your current one");
  run("UPDATE users SET password_hash=? WHERE id=?", hashPassword(d.next), a.id);
  destroyOtherSessions(a.id, currentSessionToken);
  audit(a.id, "account.password_change", "user", a.id);
  queueSecurityNotice(a.email, a.name, first ? "A password was added to your SoundzRoot account" : "Your SoundzRoot password was changed", first ? "A password was just set and other devices were signed out. If you didn't do this, contact support straight away." : "Your password was just changed and other devices were signed out. If you didn't do this, reset your password and contact support straight away.");
  return { ok: true };
}

// ---- Profile photo
export async function setAvatar(actorIn: Actor | null, file: { name: string; type: string; data: Uint8Array }) {
  const a = requireActor(actorIn);
  if (file.data.byteLength > 10 * 1024 * 1024) throw badRequest("Photos can be up to 10 MB");
  if (file.data.byteLength < 100 || scan(file.data) !== "clean") throw badRequest("That file doesn't look like an image");
  let out: Buffer;
  try {
    const src = sharp(Buffer.from(file.data), { failOn: "error", limitInputPixels: 60_000_000 }).rotate();
    const m = await src.metadata();
    if (!m.width || !m.height) throw new Error("no size");
    if (Math.min(m.width, m.height) < 120) throw badRequest("Use a photo at least 120×120px");
    out = await src.resize(512, 512, { fit: "cover", position: sharp.strategy.attention }).webp({ quality: 82 }).toBuffer();
  } catch (e: any) {
    if (e?.status) throw e;
    throw badRequest("Couldn't read that image — upload a JPG, PNG, WebP or HEIC photo");
  }
  const old = one("SELECT avatar_asset_id FROM users WHERE id=?", a.id)?.avatar_asset_id;
  const asset = putObject({ ownerId: a.id, kind: "avatar", filename: `avatar-${a.id.slice(0, 8)}.webp`, mime: "image/webp", data: out });
  run("UPDATE users SET avatar_asset_id=? WHERE id=?", asset.id, a.id);
  removeAsset(old);
  audit(a.id, "account.avatar_set", "user", a.id);
  return { avatarUrl: avatarUrl(a.id, asset.id) };
}

export function removeAvatar(actorIn: Actor | null) {
  const a = requireActor(actorIn);
  const old = one("SELECT avatar_asset_id FROM users WHERE id=?", a.id)?.avatar_asset_id;
  run("UPDATE users SET avatar_asset_id=NULL WHERE id=?", a.id);
  removeAsset(old);
  return { avatarUrl: null };
}

function removeAsset(id: string | null | undefined) {
  if (!id) return;
  const x = one("SELECT object_key FROM assets WHERE id=?", id);
  if (x) { try { fs.rmSync(keyPath(x.object_key), { force: true }); } catch { /* gone */ } }
  run("DELETE FROM assets WHERE id=?", id);
}

/** Profile photos are public (shown on producer pages, team lists). */
export function readAvatar(userId: string) {
  if (!/^[0-9a-f-]{36}$/.test(userId)) return null;
  const x = one("SELECT a.object_key FROM users u JOIN assets a ON a.id=u.avatar_asset_id WHERE u.id=?", userId);
  if (!x) return null;
  try { return fs.readFileSync(keyPath(x.object_key)); } catch { return null; }
}
