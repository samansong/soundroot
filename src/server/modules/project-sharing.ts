// Getting mixes to the people who need to hear them:
//  • Client invites — studio clients without an account get an email invite to the project; anyone whose
//    *confirmed* email matches a studio client record is joined to that client's projects automatically.
//  • Share links — project members can create listen-only links to one mix version for people outside the
//    project (managers, featured artists). Links can collect guest feedback and can be revoked any time.
import crypto from "node:crypto";
import { z } from "zod";
import { addMinutes, all, insert, now, one, run, tx, uuid } from "../db.ts";
import { type Actor, membershipFor, requireActor, requireStudio } from "../auth.ts";
import { AppError, badRequest, conflict, forbidden, notFound } from "../errors.ts";
import { audit, notify } from "../audit.ts";
import { signUrl } from "../storage.ts";
import { queueProjectInviteEmail } from "../email/send.ts";

const sha = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
const INVITE_DAYS = 30;

/** Make `userId` the account behind a client record and add them to all of that client's projects. */
function joinClient(clientId: string, userId: string) {
  run("UPDATE clients SET user_id=? WHERE id=? AND user_id IS NULL", userId, clientId);
  const added: { id: string; title: string }[] = [];
  for (const p of all("SELECT id, title FROM projects WHERE client_id=?", clientId)) {
    const r = run("INSERT INTO project_members (project_id, user_id, role) VALUES (?,?,'artist') ON CONFLICT DO NOTHING", p.id, userId);
    if (Number(r.changes)) added.push(p);
  }
  return added;
}

/** Called once an email address is confirmed: link matching studio client records and their projects. */
export function claimClientRecords(userId: string) {
  const u = one("SELECT email, email_verified_at FROM users WHERE id=?", userId);
  if (!u?.email_verified_at) return 0; // never link on an unconfirmed address
  let n = 0;
  for (const c of all("SELECT id FROM clients WHERE lower(email)=lower(?) AND user_id IS NULL", u.email)) {
    for (const p of joinClient(c.id, userId)) { n++; notify(userId, "project", "You've been added to a project", p.title, `/projects/${p.id}`); }
  }
  if (n) audit(userId, "client.claim", "user", userId, { projects: n });
  return n;
}

/** After a project is created for a client without an account: link an existing confirmed account, or email an invite. */
export function inviteProjectClient(actor: Actor, projectId: string) {
  const p = one("SELECT p.*, s.name studio_name FROM projects p JOIN studios s ON s.id=p.studio_id WHERE p.id=?", projectId);
  if (!p?.client_id) return { status: "no_client" as const };
  const c = one("SELECT * FROM clients WHERE id=?", p.client_id)!;
  if (c.user_id) return { status: "member" as const };
  if (!c.email) return { status: "no_email" as const };
  const existing = one("SELECT id FROM users WHERE lower(email)=lower(?) AND email_verified_at IS NOT NULL", c.email);
  if (existing) {
    joinClient(c.id, existing.id);
    notify(existing.id, "project", "You've been added to a project", p.title, `/projects/${projectId}`);
    return { status: "member" as const };
  }
  const token = crypto.randomBytes(24).toString("base64url");
  insert("project_invites", { id: uuid(), project_id: projectId, client_id: c.id, email: c.email.toLowerCase(), token_hash: sha(token), invited_by: actor.id, expires_at: addMinutes(new Date(), INVITE_DAYS * 24 * 60), created_at: now() });
  queueProjectInviteEmail({ key: `pinvite-${sha(token).slice(0, 16)}`, to: c.email, clientName: c.name, studioName: p.studio_name, inviterName: actor.name, projectTitle: p.title, path: `/project-invite/${token}` });
  audit(actor.id, "project.invite", "project", projectId, { email: c.email });
  return { status: "invited" as const, email: c.email };
}

export function resendProjectInvite(actorIn: Actor | null, projectId: string) {
  const p = one("SELECT studio_id FROM projects WHERE id=?", projectId);
  if (!p) throw notFound("Project not found");
  const { actor } = requireStudio(actorIn, p.studio_id, "manager");
  const last = one("SELECT created_at FROM project_invites WHERE project_id=? ORDER BY created_at DESC LIMIT 1", projectId);
  if (last && Date.parse(last.created_at) > Date.now() - 60_000) throw new AppError(429, "rate_limited", "Invite just sent — wait a minute before resending");
  const r = inviteProjectClient(actor, projectId);
  if (r.status === "no_email") throw badRequest("Add the client's email address first (Studio → Clients)");
  return r;
}

/** Whether the project's client has joined, been invited, or can't be reached. Shown to the studio. */
export function clientAccess(projectId: string) {
  const p = one("SELECT client_id FROM projects WHERE id=?", projectId);
  if (!p?.client_id) return null;
  const c = one("SELECT name, email, user_id FROM clients WHERE id=?", p.client_id)!;
  if (c.user_id) return { status: "joined", email: c.email };
  const inv = one("SELECT created_at, expires_at FROM project_invites WHERE project_id=? AND accepted_at IS NULL ORDER BY created_at DESC LIMIT 1", projectId);
  if (!c.email) return { status: "no_email", email: null };
  return inv ? { status: inv.expires_at < now() ? "expired" : "invited", email: c.email, sentAt: inv.created_at } : { status: "not_invited", email: c.email };
}

export function projectInviteInfo(token: string) {
  const inv = /^[A-Za-z0-9_-]{20,64}$/.test(token) ? one(
    `SELECT i.*, p.title, s.name studio_name, c.user_id client_user FROM project_invites i JOIN projects p ON p.id=i.project_id
     JOIN studios s ON s.id=p.studio_id JOIN clients c ON c.id=i.client_id WHERE i.token_hash=?`, sha(token)) : null;
  if (!inv) throw notFound("This invite link isn't valid");
  if (inv.expires_at < now()) throw notFound("This invite has expired — ask the studio to resend it");
  const [user, domain] = inv.email.split("@");
  return { projectId: inv.project_id, projectTitle: inv.title, studioName: inv.studio_name, email: `${user.slice(0, 2)}•••@${domain}`, accepted: !!inv.accepted_at };
}

/** The invite link proves access to the client's inbox, so whoever opens it signed in becomes the client. */
export function acceptProjectInvite(actorIn: Actor | null, token: string) {
  const actor = requireActor(actorIn);
  return tx(() => {
    const inv = /^[A-Za-z0-9_-]{20,64}$/.test(token) ? one("SELECT * FROM project_invites WHERE token_hash=?", sha(token)) : null;
    if (!inv || inv.expires_at < now()) throw notFound("This invite link isn't valid or has expired");
    const c = one("SELECT user_id FROM clients WHERE id=?", inv.client_id)!;
    if (c.user_id && c.user_id !== actor.id) throw conflict("This invite was already accepted by another account");
    if (inv.accepted_at && inv.accepted_by !== actor.id) throw conflict("This invite was already used");
    joinClient(inv.client_id, actor.id);
    run("UPDATE project_invites SET accepted_at=COALESCE(accepted_at, ?), accepted_by=COALESCE(accepted_by, ?) WHERE id=?", now(), actor.id, inv.id);
    audit(actor.id, "project.invite_accept", "project", inv.project_id);
    return { projectId: inv.project_id as string };
  });
}

// ---------------------------------------------------------------- Share links

function versionForMember(actorIn: Actor | null, versionId: string) {
  const actor = requireActor(actorIn);
  const v = one("SELECT v.*, p.studio_id, p.title, p.status FROM audio_versions v JOIN projects p ON p.id=v.project_id WHERE v.id=?", versionId);
  if (!v) throw notFound("Version not found");
  const m = membershipFor(actor, v.studio_id);
  const member = one<{ role: string }>("SELECT role FROM project_members WHERE project_id=? AND user_id=?", v.project_id, actor.id);
  if (!(m && m.role !== "engineer") && !(member && (member.role === "artist" || m))) throw notFound("Version not found");
  return { actor, v };
}

const shareShape = (s: any) => ({ id: s.id, url: `/listen/${s.token}`, label: s.label, allowFeedback: !!s.allow_feedback, views: s.views, createdAt: s.created_at, createdBy: s.creator ?? null, versionId: s.version_id });

export function createShare(actorIn: Actor | null, versionId: string, input: unknown) {
  const { actor, v } = versionForMember(actorIn, versionId);
  if (v.status === "archived") throw conflict("This project is archived");
  const d = z.object({ label: z.string().trim().max(60).default(""), allowFeedback: z.boolean().default(true) }).parse(input ?? {});
  if (one<{ n: number }>("SELECT COUNT(*) n FROM version_shares WHERE version_id=? AND revoked_at IS NULL", versionId)!.n >= 20) throw badRequest("This version already has 20 active links — revoke some first");
  const id = uuid();
  insert("version_shares", { id, token: crypto.randomBytes(18).toString("base64url"), project_id: v.project_id, version_id: versionId, created_by: actor.id, label: d.label, allow_feedback: d.allowFeedback ? 1 : 0, created_at: now() });
  audit(actor.id, "project.share_create", "project", v.project_id, { versionId, shareId: id });
  return shareShape({ ...one("SELECT * FROM version_shares WHERE id=?", id), creator: actor.name });
}

export function listShares(actorIn: Actor | null, versionId: string) {
  versionForMember(actorIn, versionId);
  return all("SELECT s.*, u.name creator FROM version_shares s JOIN users u ON u.id=s.created_by WHERE s.version_id=? AND s.revoked_at IS NULL ORDER BY s.created_at DESC", versionId).map(shareShape);
}

export function revokeShare(actorIn: Actor | null, shareId: string) {
  const s = one("SELECT * FROM version_shares WHERE id=?", shareId);
  if (!s) throw notFound("Link not found");
  const { actor } = versionForMember(actorIn, s.version_id);
  run("UPDATE version_shares SET revoked_at=? WHERE id=? AND revoked_at IS NULL", now(), shareId);
  audit(actor.id, "project.share_revoke", "project", s.project_id, { shareId });
}

function liveShare(token: string) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  const s = one(
    `SELECT s.*, v.label, v.version_number, v.duration_ms, v.waveform_json, v.asset_id, p.title, p.hue, p.status, st.name studio_name
     FROM version_shares s JOIN audio_versions v ON v.id=s.version_id JOIN projects p ON p.id=s.project_id JOIN studios st ON st.id=p.studio_id WHERE s.token=?`, token);
  if (!s || s.revoked_at || s.status === "archived") return null;
  return s;
}

/** What a guest sees: one version, streamable (short-lived signed URL), no download, no project data. */
export function openShare(token: string) {
  const s = liveShare(token);
  if (!s) throw notFound("This link isn't available — it may have been switched off");
  run("UPDATE version_shares SET views=views+1 WHERE id=?", s.id);
  return {
    projectTitle: s.title, studioName: s.studio_name, label: s.label || s.title, versionLabel: s.label ? s.title : null, versionNumber: s.version_number, hue: s.hue,
    durationMs: s.duration_ms, waveform: s.waveform_json ? JSON.parse(s.waveform_json) : null,
    streamUrl: signUrl(s.asset_id, 60 * 60, "inline"), allowFeedback: !!s.allow_feedback,
  };
}

export function addGuestFeedback(token: string, input: unknown) {
  const s = liveShare(token);
  if (!s) throw notFound("This link isn't available — it may have been switched off");
  if (!s.allow_feedback) throw forbidden("Feedback is turned off for this link");
  const d = z.object({ name: z.string().trim().min(1, "Add your name").max(60), body: z.string().trim().min(2).max(1000), timestampMs: z.coerce.number().int().min(0).max(4 * 3600_000).nullable().optional() }).parse(input);
  if (one<{ n: number }>("SELECT COUNT(*) n FROM share_feedback WHERE share_id=? AND created_at > ?", s.id, new Date(Date.now() - 3600_000).toISOString())!.n >= 30) throw badRequest("Lots of feedback on this link in the last hour — try again later");
  insert("share_feedback", { id: uuid(), share_id: s.id, version_id: s.version_id, guest_name: d.name, body: d.body, timestamp_ms: d.timestampMs ?? null, created_at: now() });
  const owner = one("SELECT st.owner_user_id FROM projects p JOIN studios st ON st.id=p.studio_id WHERE p.id=?", s.project_id)?.owner_user_id as string | undefined;
  const recipients = new Set<string>([s.created_by, ...(owner ? [owner] : []), ...all("SELECT user_id FROM project_members WHERE project_id=?", s.project_id).map((m) => m.user_id as string)]);
  for (const uid of recipients) notify(uid, "project", `Guest feedback on ${s.title}`, `${d.name}: ${d.body.slice(0, 120)}`, `/projects/${s.project_id}`);
  return { ok: true };
}

export function guestFeedbackFor(versionId: string) {
  return all("SELECT f.id, f.guest_name, f.body, f.timestamp_ms, f.created_at, s.label link_label FROM share_feedback f JOIN version_shares s ON s.id=f.share_id WHERE f.version_id=? ORDER BY COALESCE(f.timestamp_ms, 1e12), f.created_at", versionId);
}
