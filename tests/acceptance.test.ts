// Acceptance scenarios from spec §15, run against an isolated temp database.
// Run: npm test
import { test, before } from "node:test";
import { hasFfmpeg } from "../src/server/audio/ffmpeg.ts";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

// Tests run without FFmpeg so results are the same on every machine (MP3 previews are checked on the server).
process.env.FFMPEG_PATH = "ffmpeg-not-installed-for-tests";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "soundroot-test-"));
process.env.DATABASE_PATH = path.join(tmp, "test.db");
process.env.STORAGE_DIR = path.join(tmp, "storage");
(process.env as Record<string, string>).NODE_ENV = "test";

const { one, all, run } = await import("../src/server/db.ts");
const { newUser, loadActor } = await import("../src/server/auth.ts");
const { encodeWav } = await import("../src/server/audio/wav.ts");
const catalog = await import("../src/server/modules/catalog.ts");
const billing = await import("../src/server/modules/billing.ts");
const studio = await import("../src/server/modules/studio.ts");
const projects = await import("../src/server/modules/projects.ts");
const { tick, recoverJobs } = await import("../src/server/queue.ts");
const { AppError } = await import("../src/server/errors.ts");

const pw = "test-password-123";
const mk = (email: string, roles: any[]) => loadActor(newUser({ email, name: email.split("@")[0], password: pw, roles }))!;
const fresh = (a: { id: string }) => loadActor(a.id)!;
const wav = () => {
  const n = 22050 * 3;
  const ch = new Float32Array(n).map((_, i) => 0.4 * Math.sin((2 * Math.PI * 220 * i) / 22050) * (1 - i / n));
  return encodeWav({ sampleRate: 22050, channels: [ch, ch] });
};
const zip = () => new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new Array(40).fill(0)]);
async function drain() { while (one("SELECT 1 FROM jobs WHERE status='queued'")) await tick(); }
const rejects = (fn: () => unknown, status: number) => assert.throws(fn, (e: any) => e instanceof AppError && e.status === status, `expected HTTP ${status}`);

function pay(orderId: string, buyer: any) {
  const { providerRef } = billing.startCheckout(buyer, { orderId, idempotencyKey: crypto.randomUUID() });
  const p = one("SELECT amount_minor, currency FROM payments WHERE provider_ref=?", providerRef);
  const body = JSON.stringify({ id: `evt_${crypto.randomUUID()}`, type: "charge.succeeded", data: { reference: providerRef, amount: p.amount_minor, currency: p.currency, fee: 10 } });
  return { body, sig: billing.signPayload(body), result: billing.handlePaymentWebhook(body, billing.signPayload(body)) };
}

let producer: any, buyerA: any, buyerB: any, beatId: string;
before(async () => {
  producer = mk("prod@test.dev", ["beatmaker"]);
  catalog.ensureProducerProfile(producer);
  producer = fresh(producer);
  buyerA = mk("a@test.dev", ["artist"]);
  buyerB = mk("b@test.dev", ["artist"]);
  beatId = catalog.createBeat(producer, { title: "Test Beat", genre: "Afrobeats", bpm: 100, key: "A minor" }).id;
  catalog.attachBeatAudio(producer, beatId, "master", { name: "t.wav", type: "audio/wav", data: wav() });
  catalog.attachBeatAudio(producer, beatId, "stems", { name: "s.zip", type: "application/zip", data: zip() });
  catalog.setLicenses(producer, beatId, [{ tier: "basic", enabled: true, price: 100 }, { tier: "exclusive", enabled: true, price: 2000 }]);
  await drain();
  catalog.setBeatStatus(producer, beatId, "publish", true);
});

const lic = (tier: string) => one("SELECT id FROM license_versions WHERE beat_id=? AND tier=? AND is_current=1", beatId, tier).id as string;

test("Beat purchase: verified payment issues immutable license and authorized download", () => {
  const { orderId } = billing.createBeatOrder(buyerA, { licenseVersionId: lic("basic"), acceptTerms: true });
  // Before payment: no download, no license PDF.
  rejects(() => billing.licenseDocument(buyerA, orderId), 403);
  pay(orderId, buyerA);
  const o = billing.getOrder(buyerA, orderId);
  assert.equal(o.status, "paid");
  const asset = o.items[0].entitlement!.assets[0] as any;
  assert.ok(billing.downloadBeatAsset(buyerA, asset.id).url.includes("sig="));
  rejects(() => billing.downloadBeatAsset(buyerB, asset.id), 403);
  // License snapshot is immutable: changing the price later creates a new version, old order keeps v1.
  catalog.setLicenses(producer, beatId, [{ tier: "basic", enabled: true, price: 150 }]);
  assert.equal(billing.getOrder(buyerA, orderId).items[0].license.version, 1);
  assert.ok(billing.licenseDocument(buyerA, orderId).pdf.byteLength > 500);
  // Another user can't even see the order.
  rejects(() => billing.getOrder(buyerB, orderId), 404);
});

test("Server computes totals and rejects stale license versions", () => {
  const stale = one("SELECT id FROM license_versions WHERE beat_id=? AND tier='basic' AND is_current=0", beatId).id;
  rejects(() => billing.createBeatOrder(buyerA, { licenseVersionId: stale, acceptTerms: true }), 409);
  assert.throws(() => billing.createBeatOrder(buyerA, { licenseVersionId: lic("basic"), acceptTerms: false }));
});

test("Webhook replay: duplicate event produces no duplicate entitlement or ledger entry; forged/mismatched events rejected", () => {
  const { orderId } = billing.createBeatOrder(buyerB, { licenseVersionId: lic("basic"), acceptTerms: true });
  const { body, sig } = pay(orderId, buyerB);
  const ledgerBefore = all("SELECT id FROM ledger_entries WHERE order_id=?", orderId).length;
  assert.deepEqual(billing.handlePaymentWebhook(body, sig), { duplicate: true });
  assert.equal(all("SELECT id FROM ledger_entries WHERE order_id=?", orderId).length, ledgerBefore);
  assert.equal(all("SELECT e.id FROM entitlements e JOIN order_items oi ON oi.id=e.order_item_id WHERE oi.order_id=?", orderId).length, 1);
  rejects(() => billing.handlePaymentWebhook(body, "0".repeat(64)), 401);
  // Amount tampering is refused even with a valid signature.
  const o2 = billing.createBeatOrder(buyerB, { licenseVersionId: lic("basic"), acceptTerms: true }).orderId;
  const { providerRef } = billing.startCheckout(buyerB, { orderId: o2, idempotencyKey: crypto.randomUUID() });
  const evil = JSON.stringify({ id: "evt_evil", type: "charge.succeeded", data: { reference: providerRef, amount: 1, currency: "GHS" } });
  rejects(() => billing.handlePaymentWebhook(evil, billing.signPayload(evil)), 400);
  assert.notEqual(billing.getOrder(buyerB, o2).status, "paid");
});

test("Checkout idempotency key returns the same provider session", () => {
  const { orderId } = billing.createBeatOrder(buyerA, { licenseVersionId: lic("basic"), acceptTerms: true });
  const a = billing.startCheckout(buyerA, { orderId, idempotencyKey: "same-key-123" });
  const b = billing.startCheckout(buyerA, { orderId, idempotencyKey: "same-key-123" });
  assert.equal(a.providerRef, b.providerRef);
});

test("Exclusive concurrency: two simultaneous buyers cannot both obtain the exclusive license", () => {
  const first = billing.createBeatOrder(buyerA, { licenseVersionId: lic("exclusive"), acceptTerms: true });
  rejects(() => billing.createBeatOrder(buyerB, { licenseVersionId: lic("exclusive"), acceptTerms: true }), 409);
  pay(first.orderId, buyerA);
  const b = one("SELECT status FROM beats WHERE id=?", beatId);
  assert.equal(b.status, "exclusive_sold");
  rejects(() => billing.createBeatOrder(buyerB, { licenseVersionId: lic("basic"), acceptTerms: true }), 409);
  // Existing non-exclusive licenses remain valid; the listing can't be republished.
  assert.ok(all("SELECT id FROM entitlements WHERE beat_id=? AND revoked_at IS NULL", beatId).length >= 3);
  rejects(() => catalog.setBeatStatus(producer, beatId, "publish"), 409);
});

// ---------------- Studio
let owner: any, ownerB: any, eng: any, engB: any, studioId: string, studioB: string, roomId: string, serviceId: string, artist: any;
test("Studio fixtures", () => {
  owner = mk("owner@test.dev", ["studio_owner"]);
  ownerB = mk("ownerb@test.dev", ["studio_owner"]);
  eng = mk("eng@test.dev", ["engineer"]);
  engB = mk("engb@test.dev", ["engineer"]);
  artist = mk("artist@test.dev", ["artist"]);
  const now = new Date().toISOString();
  const mkStudio = (o: any, name: string) => {
    const id = crypto.randomUUID();
    run("INSERT INTO studios (id, owner_user_id, name, slug, timezone, open_hour, close_hour, deposit_pct, created_at) VALUES (?,?,?,?, 'Africa/Accra', 0, 24, 30, ?)", id, o.id, name, name.toLowerCase(), now);
    run("INSERT INTO memberships (id, studio_id, user_id, role, can_view_finance, created_at) VALUES (?,?,?,'owner',1,?)", crypto.randomUUID(), id, o.id, now);
    return id;
  };
  studioId = mkStudio(owner, "A");
  studioB = mkStudio(ownerB, "B");
  roomId = crypto.randomUUID();
  run("INSERT INTO rooms (id, studio_id, name) VALUES (?,?, 'Room 1')", roomId, studioId);
  run("INSERT INTO rooms (id, studio_id, name) VALUES (?,?, 'Room 2')", crypto.randomUUID(), studioId);
  serviceId = crypto.randomUUID();
  run("INSERT INTO services (id, studio_id, name, duration_min, rate_minor) VALUES (?,?, 'Session', 120, 40000)", serviceId, studioId);
  run("INSERT INTO memberships (id, studio_id, user_id, role, created_at) VALUES (?,?,?,'engineer',?)", crypto.randomUUID(), studioId, eng.id, now);
  run("INSERT INTO memberships (id, studio_id, user_id, role, created_at) VALUES (?,?,?,'engineer',?)", crypto.randomUUID(), studioB, engB.id, now);
  owner = fresh(owner); ownerB = fresh(ownerB); eng = fresh(eng); engB = fresh(engB);
});

test("Booking collision: overlapping room/engineer holds or reservations cannot both succeed", () => {
  const start = new Date(Date.now() + 3 * 86400_000);
  start.setUTCHours(10, 0, 0, 0);
  const hold = studio.createBookingHold(artist, { studioId, serviceId, roomId, startsAt: start.toISOString(), engineerId: eng.id });
  assert.ok(hold.orderId);
  assert.equal(hold.depositMinor, 12000);
  const overlap = new Date(start.getTime() + 60 * 60000).toISOString();
  rejects(() => studio.createBookingHold(buyerA, { studioId, serviceId, roomId, startsAt: overlap }), 409);
  // Same engineer in a different room at the same time is also a collision.
  const room2 = one("SELECT id FROM rooms WHERE studio_id=? AND id != ?", studioId, roomId).id;
  rejects(() => studio.createBookingHold(buyerA, { studioId, serviceId, roomId: room2, startsAt: start.toISOString(), engineerId: eng.id }), 409);
  // Back-to-back is fine.
  assert.ok(studio.createBookingHold(buyerA, { studioId, serviceId, roomId, startsAt: new Date(start.getTime() + 120 * 60000).toISOString() }).orderId);
  // Availability no longer offers the held slot.
  const slots = studio.availability(studioId, { date: start.toISOString().slice(0, 10), serviceId, roomId }).slots.map((s) => s.startsAt);
  assert.ok(!slots.includes(start.toISOString()));
  // Paying the deposit confirms the booking.
  pay(hold.orderId, artist);
  assert.equal(one("SELECT status FROM bookings WHERE id=?", hold.bookingId).status, "confirmed");
});

test("Tenant isolation: staff cannot access another studio's clients, files or revenue", () => {
  rejects(() => studio.listClients(engB, studioId), 403);
  rejects(() => studio.studioReport(ownerB, studioId, { from: "2020-01-01", to: "2030-01-01" }), 403);
  rejects(() => studio.studioReport(eng, studioId, { from: "2020-01-01", to: "2030-01-01" }), 403); // engineer without finance grant
  rejects(() => studio.calendar(ownerB, studioId, { from: "2026-01-01" }), 403);
  const b = one("SELECT id FROM bookings WHERE studio_id=? LIMIT 1", studioId).id;
  rejects(() => studio.patchBooking(ownerB, b, { action: "cancel" }), 404);
});

let projectId: string, versionId: string;
test("Project review: comments bind to version and timestamp; approval is auditable; delivery gated on payment", () => {
  const clientId = studio.upsertClient(owner, studioId, { name: "Artist" }).id;
  run("UPDATE clients SET user_id=? WHERE id=?", artist.id, clientId);
  projectId = projects.createProject(owner, { studioId, title: "Song", clientId, engineerId: eng.id, priceMajor: 500 }).id;
  rejects(() => projects.getProject(engB, projectId), 404);
  rejects(() => projects.addVersion(artist, projectId, { name: "x.wav", type: "audio/wav", data: wav() }, {}), 403);
  versionId = projects.addVersion(eng, projectId, { name: "mix.wav", type: "audio/wav", data: wav() }, { label: "Mix v1" }).id;
  projects.addComment(artist, versionId, { body: "Vocals up here", timestampMs: 1500 });
  const c = one("SELECT version_id, timestamp_ms FROM comments WHERE body='Vocals up here'");
  assert.deepEqual([c.version_id, c.timestamp_ms], [versionId, 1500]);
  rejects(() => projects.addComment(artist, versionId, { body: "past the end", timestampMs: 999_000 }), 400);
  rejects(() => projects.approveVersion(eng, versionId), 403);
  rejects(() => projects.finalize(eng, projectId, versionId), 409); // not yet approved
  projects.approveVersion(artist, versionId);
  assert.ok(one("SELECT 1 FROM audit_events WHERE action='project.approve' AND resource_id=?", versionId));
  projects.finalize(eng, projectId, versionId);
  const assetId = one("SELECT asset_id FROM audio_versions WHERE id=?", versionId).asset_id;
  // Final delivery: unpaid → forbidden; outsider → not found; after verified payment → signed URL.
  rejects(() => projects.downloadDeliverable(artist, projectId, assetId), 403);
  rejects(() => projects.downloadDeliverable(buyerB, projectId, assetId), 404);
  const { orderId } = billing.createProjectOrder(artist, projectId);
  pay(orderId, artist);
  assert.ok(projects.downloadDeliverable(artist, projectId, assetId).url.includes("attachment"));
  assert.equal(one("SELECT status FROM projects WHERE id=?", projectId).status, "delivered");
});

test("Staff revocation is immediate", () => {
  const m = one("SELECT id FROM memberships WHERE studio_id=? AND user_id=?", studioId, eng.id).id;
  studio.updateMember(owner, studioId, m, { action: "revoke" });
  rejects(() => projects.getProject(fresh(eng), projectId), 404);
  rejects(() => studio.calendar(fresh(eng), studioId, { from: "2026-01-01" }), 403);
});

test("Refund and dispute: correct status, ledger adjustments and access revoked", () => {
  const admin = mk("admin@test.dev", ["admin"]);
  const order = one("SELECT o.id FROM orders o JOIN order_items oi ON oi.order_id=o.id WHERE o.buyer_id=? AND o.status='paid' AND oi.beat_id IS NOT NULL LIMIT 1", buyerB.id).id;
  billing.openDispute(buyerB, order, "The files were corrupted on download");
  assert.equal(billing.getOrder(buyerB, order).status, "disputed");
  const d = one("SELECT id FROM disputes WHERE order_id=?", order).id;
  billing.resolveDispute(admin, d, "refund", "Refunded");
  const o = billing.getOrder(buyerB, order);
  assert.equal(o.status, "refunded");
  assert.equal(o.items[0].entitlement, null);
  const net = one("SELECT SUM(amount_minor) v FROM ledger_entries WHERE order_id=? AND entry_type IN ('collected','collected_refund')", order).v;
  assert.equal(net, 0);
});

test("Email verification: sign-ups must confirm their email before money actions", async () => {
  const identity = await import("../src/server/modules/identity.ts");
  const { issueVerificationToken } = await import("../src/server/email/verification-token.ts");
  const { userId } = identity.signup({ email: "newbie@soundroot.test", name: "New Bie", password: pw, roles: ["artist", "beatmaker"] });
  let a = loadActor(userId)!;
  assert.equal(a.emailVerified, false);
  // Welcome email (with the link) is queued; the worker mints the token at send time.
  assert.ok(one("SELECT 1 FROM jobs WHERE type='send_email' AND payload LIKE ?", `%"welcome"%${userId}%`));
  await drain();
  assert.equal(one("SELECT COUNT(*) n FROM email_verifications WHERE user_id=?", userId).n, 1);
  // Money actions are refused until verified.
  assert.throws(() => billing.createBeatOrder(a, {}), (e: any) => e instanceof AppError && e.code === "email_unverified");
  assert.throws(() => studio.createBookingHold(a, {}), (e: any) => e instanceof AppError && e.code === "email_unverified");
  assert.throws(() => billing.requestPayout(a), (e: any) => e instanceof AppError && e.code === "email_unverified");
  // Resend is rate limited (a link was just sent).
  rejects(() => identity.resendVerification(a), 429);
  // Bad and expired links do nothing.
  assert.equal(identity.verifyEmail("not-a-real-token-but-long-enough").status, "invalid");
  const old = issueVerificationToken(userId);
  run("UPDATE email_verifications SET expires_at=? WHERE token_hash=(SELECT token_hash FROM email_verifications WHERE user_id=? ORDER BY created_at DESC LIMIT 1)", "2000-01-01T00:00:00.000Z", userId);
  assert.equal(identity.verifyEmail(old.path.split("/").pop()!).status, "expired");
  // A valid link verifies once; reuse reports "already".
  const link = issueVerificationToken(userId);
  const token = link.path.split("/").pop()!;
  assert.equal(identity.verifyEmail(token).status, "verified");
  assert.equal(identity.verifyEmail(token).status, "already");
  a = loadActor(userId)!;
  assert.equal(a.emailVerified, true);
  assert.ok(one("SELECT 1 FROM audit_events WHERE action='user.email_verified' AND resource_id=?", userId));
  assert.deepEqual(identity.resendVerification(a), { alreadyVerified: true });
});

test("Email preferences: categories can be switched off; account and safety emails always go out", async () => {
  const prefs = await import("../src/server/email/prefs.ts");
  const u = mk("prefs@soundroot.test", ["artist", "beatmaker"]);
  // Everything on by default.
  assert.deepEqual(prefs.getEmailPrefs(u.id), { all: true, sales: true, orders: true, bookings: true, projects: true, offers: true, challenges: true });
  assert.equal(prefs.notificationEmailAllowed(u.id, "sale"), true);
  // Turn one category off.
  prefs.setEmailPrefs(u.id, { sales: false });
  assert.equal(prefs.notificationEmailAllowed(u.id, "sale"), false);
  assert.equal(prefs.notificationEmailAllowed(u.id, "payout"), false);
  assert.equal(prefs.notificationEmailAllowed(u.id, "order"), true);
  // Master switch off silences every optional category, but not disputes or moderation.
  prefs.setEmailPrefs(u.id, { all: false });
  for (const k of ["order", "payment", "booking", "project", "message"]) assert.equal(prefs.notificationEmailAllowed(u.id, k), false, k);
  for (const k of ["dispute", "moderation", "finance"]) assert.equal(prefs.notificationEmailAllowed(u.id, k), true, k);
  // Back on restores the per-category choices.
  prefs.setEmailPrefs(u.id, { all: true });
  assert.equal(prefs.notificationEmailAllowed(u.id, "booking"), true);
  assert.equal(prefs.notificationEmailAllowed(u.id, "sale"), false);
  // Unknown keys are rejected.
  assert.throws(() => prefs.setEmailPrefs(u.id, { marketing: false }));
  // Signed email links identify the user; tampered ones don't.
  const t = prefs.prefsToken(u.id);
  assert.equal(prefs.userFromPrefsToken(t)?.id, u.id);
  assert.equal(prefs.userFromPrefsToken(t.slice(0, -1) + (t.endsWith("A") ? "B" : "A")), null);
  assert.equal(prefs.userFromPrefsToken(`${mk("other@soundroot.test", ["artist"]).id}.${t.split(".")[1]}`), null);
  assert.equal(prefs.userFromPrefsToken("garbage"), null);
});

test("Studio profile: managers edit details, rooms and services; engineers can't; hidden rooms aren't bookable", () => {
  const s = studio.updateStudioSettings(owner, studioId, { name: "A Sound House", city: "Kumasi", address: "12 Adum Rd", hue: 42, description: "Warm analog room." });
  assert.equal(s.name, "A Sound House");
  assert.equal(s.city, "Kumasi");
  assert.equal(s.hue, 42);
  rejects(() => studio.updateStudioSettings(eng, studioId, { name: "Hijack" }), 403);
  rejects(() => studio.updateStudioSettings(ownerB, studioId, { name: "Hijack" }), 403);
  assert.throws(() => studio.updateStudioSettings(owner, studioId, { openHour: 20, closeHour: 10 }));
  studio.updateStudioSettings(owner, studioId, { openHour: 0, closeHour: 24 });

  // Services: add, re-price, deactivate (but never the last one).
  const svc = studio.upsertService(owner, studioId, { name: "Mixing (per song)", durationMin: 180, rate: 600 }).id;
  studio.upsertService(owner, studioId, { id: svc, name: "Mixing (per song)", durationMin: 180, rate: 650, description: "Two revisions" });
  assert.equal(one("SELECT rate_minor FROM services WHERE id=?", svc).rate_minor, 65000);
  assert.throws(() => studio.upsertService(owner, studioId, { name: "Odd", durationMin: 50, rate: 10 }));
  rejects(() => studio.upsertService(eng, studioId, { name: "Nope", durationMin: 60, rate: 10 }), 403);
  studio.upsertService(owner, studioId, { id: svc, name: "Mixing (per song)", durationMin: 180, rate: 650, active: false });
  assert.ok(!studio.getStudioPublic(studioId).services.some((x: any) => x.id === svc));

  // Rooms: add and rename; a room with upcoming sessions can't be hidden; a hidden room can't be booked.
  const booth = studio.upsertRoom(owner, studioId, { name: "Booth C", capacity: 2, description: "Vocal booth" }).id;
  studio.upsertRoom(owner, studioId, { id: booth, name: "Booth C — Vocals", capacity: 2 });
  assert.equal(one("SELECT name FROM rooms WHERE id=?", booth).name, "Booth C — Vocals");
  rejects(() => studio.upsertRoom(owner, studioId, { id: roomId, name: "Room 1", active: false }), 409);
  studio.upsertRoom(owner, studioId, { id: booth, name: "Booth C — Vocals", capacity: 2, active: false });
  assert.ok(!studio.getStudioPublic(studioId).rooms.some((r: any) => r.id === booth));
  const start = new Date(Date.now() + 9 * 86400_000); start.setUTCHours(9, 0, 0, 0);
  rejects(() => studio.createBookingHold(artist, { studioId, serviceId, roomId: booth, startsAt: start.toISOString() }), 404);
  // Managers still see hidden rooms and services so they can bring them back.
  const cat = studio.studioCatalog(owner, studioId);
  assert.ok(cat.rooms.some((r: any) => r.id === booth && !r.active));
  assert.ok(cat.services.some((x: any) => x.id === svc && !x.active));
});

test("License editing: producer defaults pre-fill new beats; price/terms edits make new versions; buyers keep theirs", async () => {
  const terms = { summary: "Basic lease — MP3 + WAV", permittedUses: ["Streaming", "Live"], distributionLimit: 5000, streamLimit: 250000, musicVideos: 2, commercial: true, creditRequired: "Prod. by Tester", term: "3 years", territory: "Ghana", includedFiles: ["wav", "mp3"] };
  const tpl = catalog.setLicenseTemplates(producer, [
    { tier: "basic", enabled: true, price: 180, terms },
    { tier: "free", enabled: true, price: 99, terms: { ...terms, summary: "Free promo", commercial: true, distributionLimit: 999 } },
  ]);
  const basic = tpl.find((t: any) => t.tier === "basic")!;
  assert.equal(basic.priceMinor, 18000);
  assert.deepEqual(basic.terms.includedFiles, ["mp3", "wav"]);
  const free = tpl.find((t: any) => t.tier === "free")!;
  assert.equal(free.priceMinor, 0);
  assert.equal(free.terms.commercial, false); // free is always non-commercial
  assert.equal(free.terms.distributionLimit, 0);
  // A new beat's licenses use the producer's template terms.
  const b2 = catalog.createBeat(producer, { title: "Second", genre: "Highlife", bpm: 96, key: "C major" }).id;
  catalog.setLicenses(producer, b2, [{ tier: "basic", enabled: true, price: 180 }, { tier: "exclusive", enabled: true, price: 5000 }]);
  const v1 = one("SELECT * FROM license_versions WHERE beat_id=? AND tier='basic' AND is_current=1", b2);
  assert.equal(JSON.parse(v1.terms_json).territory, "Ghana");
  assert.equal(JSON.parse(one("SELECT terms_json FROM license_versions WHERE beat_id=? AND tier='exclusive' AND is_current=1", b2).terms_json).exclusive, true);
  // Saving identical values is a no-op; changing terms creates version 2.
  assert.equal(catalog.setLicenses(producer, b2, [{ tier: "basic", enabled: true, price: 180 }]).changed, 0);
  catalog.setLicenses(producer, b2, [{ tier: "basic", enabled: true, price: 180, terms: { ...terms, streamLimit: null } }]);
  const v2 = one("SELECT * FROM license_versions WHERE beat_id=? AND tier='basic' AND is_current=1", b2);
  assert.equal(v2.version, 2);
  assert.equal(JSON.parse(v2.terms_json).streamLimit, null);
  // Live beat: an existing buyer keeps the version they bought after "apply to all".
  catalog.attachBeatAudio(producer, b2, "master", { name: "t.wav", type: "audio/wav", data: wav() });
  await drain();
  // The exclusive tier's terms include stems, so publishing needs them.
  assert.throws(() => catalog.setBeatStatus(producer, b2, "publish", true), /stems/);
  catalog.attachBeatAudio(producer, b2, "stems", { name: "s.zip", type: "application/zip", data: zip() });
  await drain();
  catalog.setBeatStatus(producer, b2, "publish", true);
  const cur = one("SELECT id FROM license_versions WHERE beat_id=? AND tier='basic' AND is_current=1", b2).id;
  const { orderId } = billing.createBeatOrder(buyerB, { licenseVersionId: cur, acceptTerms: true });
  pay(orderId, buyerB);
  const bought = billing.getOrder(buyerB, orderId).items[0].license;
  assert.equal(bought.version, 2);
  const r = catalog.applyTemplatesToCatalog(producer);
  assert.ok(r.updated >= 1);
  const now3 = one("SELECT * FROM license_versions WHERE beat_id=? AND tier='basic' AND is_current=1", b2);
  assert.equal(now3.version, 3); // template has a stream cap again
  assert.equal(JSON.parse(now3.terms_json).streamLimit, 250000);
  assert.equal(billing.getOrder(buyerB, orderId).items[0].license.version, 2);
  // Other producers can't touch this catalog; bad terms are rejected.
  rejects(() => catalog.setLicenses(mk("other-prod@test.dev", ["beatmaker"]), b2, [{ tier: "basic", enabled: true, price: 1 }]), 403);
  assert.throws(() => catalog.setLicenses(producer, b2, [{ tier: "basic", enabled: true, price: 180, terms: { ...terms, includedFiles: [] } }]));
});

test("Studio photos: managers upload (re-encoded, resized, metadata stripped), reorder, caption, delete; others can't", async () => {
  const sharp = (await import("sharp")).default;
  const photos = await import("../src/server/modules/studio-photos.ts");
  // A large JPEG carrying EXIF (incl. GPS-style metadata) and a rotation flag.
  const big = new Uint8Array(await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 200, g: 120, b: 40 } } })
    .jpeg().withExifMerge({ IFD0: { Make: "TestCam", Model: "X" } }).toBuffer());
  const p1 = await photos.addStudioPhoto(owner, studioId, { name: "live-room.jpg", type: "image/jpeg", data: big }, "Live room");
  assert.equal(p1.width, 2000); // resized to fit 2000px
  assert.equal(p1.height, 1333);
  const stored = photos.readStudioPhoto(p1.id, "full")!;
  const meta = await sharp(stored).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.exif, undefined); // metadata stripped
  assert.ok((await sharp(photos.readStudioPhoto(p1.id, "thumb")!).metadata()).width! <= 720);
  const png = new Uint8Array(await sharp({ create: { width: 800, height: 600, channels: 3, background: "#123456" } }).png().toBuffer());
  const p2 = await photos.addStudioPhoto(owner, studioId, { name: "booth.png", type: "image/png", data: png });
  // Not images, too small, or not a manager → refused.
  await assert.rejects(photos.addStudioPhoto(owner, studioId, { name: "x.jpg", type: "image/jpeg", data: new TextEncoder().encode("<?php echo 1; ?>".repeat(20)) }), (e: any) => e.status === 400);
  const tiny = new Uint8Array(await sharp({ create: { width: 100, height: 100, channels: 3, background: "#000" } }).jpeg().toBuffer());
  await assert.rejects(photos.addStudioPhoto(owner, studioId, { name: "t.jpg", type: "image/jpeg", data: tiny }), (e: any) => e.status === 400);
  await assert.rejects(photos.addStudioPhoto(eng, studioId, { name: "b.png", type: "image/png", data: png }), (e: any) => e.status === 403);
  await assert.rejects(photos.addStudioPhoto(ownerB, studioId, { name: "b.png", type: "image/png", data: png }), (e: any) => e.status === 403);
  // Public studio data lists them in order; make the second the cover; caption it.
  assert.deepEqual(studio.getStudioPublic(studioId).photos.map((p: any) => p.id), [p1.id, p2.id]);
  photos.updateStudioPhoto(owner, studioId, p2.id, { move: "cover", caption: "Vocal booth" });
  const after = studio.getStudioPublic(studioId).photos;
  assert.deepEqual(after.map((p: any) => p.id), [p2.id, p1.id]);
  assert.equal(after[0].caption, "Vocal booth");
  assert.equal(studio.listStudios().find((s: any) => s.id === studioId)!.cover_photo_id, p2.id);
  rejects(() => photos.updateStudioPhoto(ownerB, studioId, p2.id, { move: "left" }), 403);
  // Delete removes the record and its files; the gallery re-packs.
  const key = one("SELECT a.object_key FROM studio_photos sp JOIN assets a ON a.id=sp.asset_id WHERE sp.id=?", p2.id).object_key;
  photos.deleteStudioPhoto(owner, studioId, p2.id);
  assert.equal(photos.readStudioPhoto(p2.id, "full"), null);
  assert.equal(one("SELECT 1 x FROM assets WHERE object_key=?", key), undefined);
  assert.deepEqual(studio.getStudioPublic(studioId).photos.map((p: any) => p.id), [p1.id]);
  assert.equal(photos.readStudioPhoto("../../etc/passwd", "full"), null);
});

test("Beat cover art: square WebP, accent hue from the art, draft covers private, replace/remove clean up", async () => {
  const sharp = (await import("sharp")).default;
  const covers = await import("../src/server/modules/beat-covers.ts");
  const draft = catalog.createBeat(producer, { title: "Cover Test", genre: "Afrobeats", bpm: 100, key: "A minor" }).id;
  // A wide, mostly teal image with EXIF → square 1400px WebP, no metadata, hue taken from the art.
  const wide = new Uint8Array(await sharp({ create: { width: 2400, height: 1600, channels: 3, background: { r: 20, g: 190, b: 170 } } })
    .jpeg().withExifMerge({ IFD0: { Make: "TestCam" } }).toBuffer());
  const r = await covers.setBeatCover(producer, draft, { name: "cover.jpg", type: "image/jpeg", data: wide });
  assert.ok(r.coverUrl && r.coverThumbUrl);
  assert.ok(r.hue > 160 && r.hue < 185, `teal hue, got ${r.hue}`);
  const full = covers.readBeatCover(draft, "full", producer.id)!;
  const meta = await sharp(full.bytes).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height, meta.exif], ["webp", 1400, 1400, undefined]);
  assert.equal((await sharp(covers.readBeatCover(draft, "thumb", producer.id)!.bytes).metadata()).width, 400);
  // Draft covers are only visible to their producer.
  assert.equal(covers.readBeatCover(draft, "full", buyerA.id), null);
  assert.equal(covers.readBeatCover(draft, "full", null), null);
  // Public beat data carries the cover; published beats serve it to anyone.
  catalog.setLicenses(producer, draft, [{ tier: "basic", enabled: true, price: 100 }]);
  catalog.attachBeatAudio(producer, draft, "master", { name: "t.wav", type: "audio/wav", data: wav() });
  await drain();
  catalog.setBeatStatus(producer, draft, "publish", true);
  assert.equal(catalog.getBeat(draft, null).coverUrl, r.coverUrl);
  assert.ok(covers.readBeatCover(draft, "thumb", null)?.isPublic);
  // Replacing deletes the old files; a grey image keeps the existing hue; removing falls back to generative art.
  const oldKey = one("SELECT a.object_key FROM beats b JOIN assets a ON a.id=b.cover_asset_id WHERE b.id=?", draft).object_key;
  const grey = new Uint8Array(await sharp({ create: { width: 800, height: 800, channels: 3, background: "#808080" } }).png().toBuffer());
  const r2 = await covers.setBeatCover(producer, draft, { name: "grey.png", type: "image/png", data: grey });
  assert.equal(r2.hue, r.hue);
  assert.notEqual(r2.coverUrl, r.coverUrl);
  assert.equal(one("SELECT 1 x FROM assets WHERE object_key=?", oldKey), undefined);
  covers.removeBeatCover(producer, draft);
  assert.equal(catalog.getBeat(draft, null).coverUrl, null);
  assert.equal(covers.readBeatCover(draft, "full", producer.id), null);
  // Refused: too small, not an image, someone else's beat.
  const small = new Uint8Array(await sharp({ create: { width: 300, height: 300, channels: 3, background: "#f00" } }).jpeg().toBuffer());
  await assert.rejects(covers.setBeatCover(producer, draft, { name: "s.jpg", type: "image/jpeg", data: small }), (e: any) => e.status === 400);
  await assert.rejects(covers.setBeatCover(producer, draft, { name: "x.png", type: "image/png", data: new TextEncoder().encode("nope".repeat(50)) }), (e: any) => e.status === 400);
  await assert.rejects(covers.setBeatCover(buyerA, draft, { name: "g.png", type: "image/png", data: grey }), (e: any) => e.status === 403);
});

test("Negotiable exclusive: offers instead of a price; accepted price is what the buyer pays; others close on sale", async () => {
  const offers = await import("../src/server/modules/offers.ts");
  const b = catalog.createBeat(producer, { title: "Offer Me", genre: "Afrobeats", bpm: 104, key: "D minor" }).id;
  // Only the exclusive can be open to offers; it needs no price.
  assert.throws(() => catalog.setLicenses(producer, b, [{ tier: "basic", enabled: true, priceMode: "offer" }]), /Only the Exclusive/);
  catalog.setLicenses(producer, b, [{ tier: "basic", enabled: true, price: 150 }, { tier: "exclusive", enabled: true, priceMode: "offer", terms: { ...catalog.defaultTerms("exclusive", "Tester"), includedFiles: ["mp3", "wav"] } }]);
  catalog.attachBeatAudio(producer, b, "master", { name: "t.wav", type: "audio/wav", data: wav() });
  await drain();
  catalog.setBeatStatus(producer, b, "publish", true);
  const pub = catalog.getBeat(b, buyerA);
  const excl = pub.licenses.find((l: any) => l.tier === "exclusive")!;
  assert.equal(excl.priceMode, "offer");
  assert.equal(pub.fromMinor, 15000); // "from" price ignores the open-to-offers exclusive
  assert.equal(pub.hasOffer, true);
  // You can't buy it outright, or with someone else's / a pending offer.
  rejects(() => billing.createBeatOrder(buyerA, { licenseVersionId: excl.id, acceptTerms: true }), 400);
  // Offers: need an amount or a message; one open offer per buyer; not on your own beat.
  rejects(() => offers.makeOffer(buyerA, b, {}), 400);
  const oA = offers.makeOffer(buyerA, b, { amount: 2500, message: "Love this, for my debut single" });
  rejects(() => offers.makeOffer(buyerA, b, { amount: 3000 }), 409);
  rejects(() => offers.makeOffer(producer, b, { amount: 3000 }), 400);
  const oB = offers.makeOffer(buyerB, b, { message: "What's your best price for exclusive?" });
  assert.ok(one("SELECT 1 FROM notifications WHERE user_id=? AND kind='offer'", producer.id));
  assert.equal(offers.sellerOffers(producer).filter((o: any) => o.beatId === b).length, 2);
  rejects(() => billing.createBeatOrder(buyerA, { licenseVersionId: excl.id, acceptTerms: true, offerId: oA.id }), 409); // still pending
  // Only the seller responds; accepting needs a price when the buyer didn't give one.
  rejects(() => offers.respondOffer(mk("p2@test.dev", ["beatmaker"]), oA.id, { action: "accept" }), 403);
  rejects(() => offers.respondOffer(producer, oB.id, { action: "accept" }), 400);
  offers.respondOffer(producer, oA.id, { action: "accept", amount: 2800, note: "Meet you at 2,800" });
  assert.equal(catalog.getBeat(b, buyerA).myOffer!.acceptedMinor, 280000);
  // Buyer B can't use A's offer; A pays exactly the agreed price.
  rejects(() => billing.createBeatOrder(buyerB, { licenseVersionId: excl.id, acceptTerms: true, offerId: oA.id }), 404);
  const { orderId } = billing.createBeatOrder(buyerA, { licenseVersionId: excl.id, acceptTerms: true, offerId: oA.id });
  assert.equal(billing.getOrder(buyerA, orderId).totalMinor, 280000);
  pay(orderId, buyerA);
  assert.equal(one("SELECT status FROM beats WHERE id=?", b).status, "exclusive_sold");
  assert.equal(one("SELECT status FROM exclusive_offers WHERE id=?", oA.id).status, "purchased");
  assert.equal(one("SELECT status FROM exclusive_offers WHERE id=?", oB.id).status, "closed");
  assert.ok(one("SELECT 1 FROM notifications WHERE user_id=? AND title LIKE '%has been sold%'", buyerB.id));
  // Declines, withdrawals and expiry on a second beat.
  const b2 = catalog.createBeat(producer, { title: "Offer Me Too", genre: "Afrobeats", bpm: 100, key: "A minor" }).id;
  catalog.setLicenses(producer, b2, [{ tier: "exclusive", enabled: true, priceMode: "offer", terms: { ...catalog.defaultTerms("exclusive", "Tester"), includedFiles: ["mp3", "wav"] } }]);
  catalog.attachBeatAudio(producer, b2, "master", { name: "t.wav", type: "audio/wav", data: wav() });
  await drain();
  catalog.setBeatStatus(producer, b2, "publish", true);
  const d1 = offers.makeOffer(buyerA, b2, { amount: 100 });
  offers.respondOffer(producer, d1.id, { action: "decline", note: "Too low" });
  rejects(() => offers.respondOffer(producer, d1.id, { action: "accept", amount: 200 }), 409);
  const w1 = offers.makeOffer(buyerA, b2, { amount: 900 }); // allowed again after a decline
  offers.withdrawOffer(buyerA, w1.id);
  const e1 = offers.makeOffer(buyerA, b2, { amount: 1000 });
  offers.respondOffer(producer, e1.id, { action: "accept" });
  run("UPDATE exclusive_offers SET expires_at=? WHERE id=?", "2000-01-01T00:00:00.000Z", e1.id);
  const excl2 = catalog.getBeat(b2, buyerA).licenses[0];
  rejects(() => billing.createBeatOrder(buyerA, { licenseVersionId: excl2.id, acceptTerms: true, offerId: e1.id }), 409);
  await tick();
  assert.equal(one("SELECT status FROM exclusive_offers WHERE id=?", e1.id).status, "expired");
});

test("Previews: an MP3 master is never served as the preview; undecodable audio fails closed", async () => {
  const b = catalog.createBeat(producer, { title: "MP3 Upload", genre: "Afrobeats", bpm: 99, key: "A minor" }).id;
  catalog.setLicenses(producer, b, [{ tier: "basic", enabled: true, price: 100 }]);
  // An "MP3" (ID3 header) with no FFmpeg available to decode it.
  const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0, 0, 0, 0, 0, 0, ...new Array(4000).fill(0xff)]);
  catalog.attachBeatAudio(producer, b, "master", { name: "beat.mp3", type: "audio/mpeg", data: mp3 });
  await drain();
  const row = one("SELECT processing_status, preview_asset_id, master_asset_id FROM beats WHERE id=?", b);
  assert.equal(row.processing_status, "failed");
  assert.equal(row.preview_asset_id, null);
  assert.throws(() => catalog.setBeatStatus(producer, b, "publish", true), /couldn't read this audio/);
  // Safety net for older data: a preview that *is* the master is refused even on a published beat.
  run("UPDATE beats SET status='published', preview_asset_id=master_asset_id, processing_status='ready' WHERE id=?", b);
  rejects(() => catalog.previewUrl(b), 404);
  // WAV masters still get a real, short, tagged preview (a separate, smaller file).
  const w = catalog.createBeat(producer, { title: "WAV Upload", genre: "Afrobeats", bpm: 99, key: "A minor" }).id;
  catalog.attachBeatAudio(producer, w, "master", { name: "beat.wav", type: "audio/wav", data: wav() });
  await drain();
  const wr = one("SELECT b.processing_status, b.preview_asset_id, b.master_asset_id, b.duration_ms, p.size psize, m.size msize FROM beats b JOIN assets p ON p.id=b.preview_asset_id JOIN assets m ON m.id=b.master_asset_id WHERE b.id=?", w);
  assert.equal(wr.processing_status, "ready");
  assert.notEqual(wr.preview_asset_id, wr.master_asset_id);
  assert.ok(wr.psize < wr.msize);
  assert.equal(wr.duration_ms, 3000);
});

test("Live beat details can be edited; sold licenses keep their snapshot", async () => {
  const b = catalog.createBeat(producer, { title: "Before Edit", genre: "Afrobeats", bpm: 100, key: "A minor" }).id;
  catalog.setLicenses(producer, b, [{ tier: "basic", enabled: true, price: 100 }]);
  catalog.attachBeatAudio(producer, b, "master", { name: "t.wav", type: "audio/wav", data: wav() });
  await drain();
  catalog.setBeatStatus(producer, b, "publish", true);
  const lic = catalog.getBeat(b, buyerA).licenses[0];
  const { orderId } = billing.createBeatOrder(buyerA, { licenseVersionId: lic.id, acceptTerms: true });
  pay(orderId, buyerA);
  const longTitle = "BROKEN | Lasmid Type Beat - Emotional Afrobeat 2026 (Prod. by Tester) — Extended";
  catalog.updateBeat(producer, b, { title: longTitle, genre: "Highlife", mood: "Emotional", bpm: 99, key: "C minor", description: "New description" });
  const after = catalog.getBeat(b, null);
  assert.deepEqual([after.title, after.genre, after.mood, after.bpm, after.key, after.status], [longTitle, "Highlife", "Emotional", 99, "C minor", "published"]);
  assert.match(billing.getOrder(buyerA, orderId).items[0].description, /^Before Edit/);
  rejects(() => catalog.updateBeat(mk("not-owner@test.dev", ["beatmaker"]), b, { title: "Hijack" }), 403);
  assert.throws(() => catalog.updateBeat(producer, b, { bpm: 400 }));
});

test("Account settings: details, photo, email change (re-verify + notice), password change (other sessions out)", async () => {
  const sharp = (await import("sharp")).default;
  const account = await import("../src/server/modules/account.ts");
  const { createSession, actorFromToken } = await import("../src/server/auth.ts");
  const u = mk("acct@test.dev", ["artist", "beatmaker"]);
  account.updateAccount(u, { name: "Kwame Mensah", phone: "+233 24 000 0000" });
  assert.equal(fresh(u).name, "Kwame Mensah");
  assert.equal(fresh(u).phone, "+233 24 000 0000");
  assert.throws(() => account.updateAccount(u, { name: "K", phone: "" }));
  assert.throws(() => account.updateAccount(u, { name: "Kwame", phone: "<script>" }));
  // Photo: square 512 WebP, metadata stripped, public URL; removing it cleans up.
  const jpg = new Uint8Array(await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#a33" } }).jpeg().withExifMerge({ IFD0: { Make: "Cam" } }).toBuffer());
  const { avatarUrl } = await account.setAvatar(fresh(u), { name: "me.jpg", type: "image/jpeg", data: jpg });
  assert.ok(avatarUrl && fresh(u).avatarUrl === avatarUrl);
  const meta = await sharp(account.readAvatar(u.id)!).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height, meta.exif], ["webp", 512, 512, undefined]);
  account.removeAvatar(fresh(u));
  assert.equal(account.readAvatar(u.id), null);
  assert.equal(fresh(u).avatarUrl, null);
  // Email change needs the password, an unused address, and re-verification; the old address gets a notice.
  rejects(() => account.changeEmail(fresh(u), { email: "new@test.dev", password: "wrong-password" }), 401);
  rejects(() => account.changeEmail(fresh(u), { email: "a@test.dev", password: pw }), 409);
  account.changeEmail(fresh(u), { email: "New@Test.dev", password: pw });
  assert.equal(fresh(u).email, "new@test.dev");
  assert.equal(fresh(u).emailVerified, false);
  assert.ok(one("SELECT 1 FROM jobs WHERE type='send_email' AND payload LIKE '%\"notice\"%acct@test.dev%'"));
  assert.throws(() => billing.createBeatOrder(fresh(u), {}), (e: any) => e.code === "email_unverified");
  // Password change: needs the current password; other sessions are signed out, this one stays.
  const mine = createSession(u.id).token, other = createSession(u.id).token;
  rejects(() => account.changePassword(fresh(u), { current: "nope-nope-nope", next: "another-password-1" }, mine), 401);
  assert.throws(() => account.changePassword(fresh(u), { current: pw, next: "short" }, mine));
  account.changePassword(fresh(u), { current: pw, next: "brand-new-password-2" }, mine);
  assert.ok(actorFromToken(mine));
  assert.equal(actorFromToken(other), null);
  const identity = await import("../src/server/modules/identity.ts");
  rejects(() => identity.login({ email: "new@test.dev", password: pw }, "1.2.3.4"), 401);
  assert.ok(identity.login({ email: "new@test.dev", password: "brand-new-password-2" }, "1.2.3.4").userId);
});

test("Client invites: clients without an account are emailed; confirmed matching emails auto-join; invite links work once", async () => {
  const sharing = await import("../src/server/modules/project-sharing.ts");
  const identity = await import("../src/server/modules/identity.ts");
  const { issueVerificationToken } = await import("../src/server/email/verification-token.ts");
  // 1) Client added by hand with an email, no account yet → invite email queued, not a member.
  const c1 = studio.upsertClient(owner, studioId, { name: "Walk-in Abena", email: "abena.walkin@test.dev" }).id;
  const p1 = projects.createProject(owner, { studioId, title: "Walk-in Song", clientId: c1, priceMajor: 100 });
  assert.equal(p1.clientAccess, "invited");
  assert.ok(one("SELECT 1 FROM jobs WHERE type='send_email' AND payload LIKE '%project_invite%abena.walkin@test.dev%'"));
  assert.equal(projects.getProject(owner, p1.id).clientAccess!.status, "invited");
  // Signing up with that email does nothing until the address is confirmed…
  const { userId } = identity.signup({ email: "abena.walkin@test.dev", name: "Abena", password: pw, roles: ["artist"] });
  assert.equal(one("SELECT COUNT(*) n FROM project_members WHERE project_id=? AND user_id=?", p1.id, userId).n, 0);
  // …then confirming it joins every project of that client.
  identity.verifyEmail(issueVerificationToken(userId).path.split("/").pop()!);
  assert.equal(projects.getProject(loadActor(userId), p1.id).viewer.role, "artist");
  assert.equal(projects.getProject(owner, p1.id).clientAccess!.status, "joined");
  // 2) Client whose email already belongs to a confirmed account → joined immediately, no invite.
  const c2 = studio.upsertClient(owner, studioId, { name: "Buyer A", email: "a@test.dev" }).id;
  assert.equal(projects.createProject(owner, { studioId, title: "Known Client Song", clientId: c2, priceMajor: 100 }).clientAccess, "member");
  // 3) Invite link: accepted by whoever opens it signed in (it went to the client's inbox), once.
  const c3 = studio.upsertClient(owner, studioId, { name: "Kojo", email: "kojo.other@test.dev" }).id;
  const p3 = projects.createProject(owner, { studioId, title: "Kojo Song", clientId: c3, priceMajor: 100 });
  const raw = JSON.parse(one("SELECT payload FROM jobs WHERE type='send_email' AND payload LIKE '%kojo.other@test.dev%' ORDER BY created_at DESC LIMIT 1").payload);
  const token = raw.path.split("/").pop();
  assert.equal(sharing.projectInviteInfo(token).projectTitle, "Kojo Song");
  assert.match(sharing.projectInviteInfo(token).email, /^ko•••@test\.dev$/);
  const kojo = mk("kojo.real@test.dev", ["artist"]);
  sharing.acceptProjectInvite(kojo, token);
  assert.equal(projects.getProject(kojo, p3.id).viewer.role, "artist");
  rejects(() => sharing.acceptProjectInvite(buyerB, token), 409);
  rejects(() => sharing.acceptProjectInvite(kojo, "x".repeat(32)), 404);
  // No email on file → resend explains; only managers can resend.
  const c4 = studio.upsertClient(owner, studioId, { name: "No Email" }).id;
  const p4 = projects.createProject(owner, { studioId, title: "No Email Song", clientId: c4, priceMajor: 100 });
  assert.equal(p4.clientAccess, "no_email");
  rejects(() => sharing.resendProjectInvite(owner, p4.id), 400);
  rejects(() => sharing.resendProjectInvite(eng, p1.id), 403);
});

test("Share links: members share one version, guests listen and leave feedback, links can be revoked", async () => {
  const sharing = await import("../src/server/modules/project-sharing.ts");
  const vId = one("SELECT id FROM audio_versions WHERE project_id=? ORDER BY version_number DESC LIMIT 1", projectId).id;
  // The artist and the studio can share; outsiders can't.
  const link = sharing.createShare(artist, vId, { label: "For my manager", allowFeedback: true });
  assert.match(link.url, /^\/listen\/[A-Za-z0-9_-]{20,}$/);
  rejects(() => sharing.createShare(buyerB, vId, {}), 404);
  rejects(() => sharing.createShare(ownerB, vId, {}), 404);
  const token = link.url.split("/").pop()!;
  // Guests get one version, a short-lived stream URL and nothing else about the project.
  const g = sharing.openShare(token);
  assert.ok(g.streamUrl.includes("sig=") && g.streamUrl.includes("d=inline"));
  assert.equal((g as any).package, undefined);
  assert.equal((g as any).messages, undefined);
  sharing.addGuestFeedback(token, { name: "Manager Kwame", body: "Hook hits hard — vocal a touch quiet at the drop", timestampMs: 42000 });
  assert.throws(() => sharing.addGuestFeedback(token, { name: "", body: "hi there" }));
  const seen = projects.getProject(artist, projectId).versions.find((x: any) => x.id === vId)!.guestFeedback;
  assert.equal(seen[0].guest_name, "Manager Kwame");
  assert.equal(seen[0].link_label, "For my manager");
  assert.ok(one("SELECT 1 FROM notifications WHERE user_id=? AND title LIKE 'Guest feedback%'", owner.id));
  // Feedback can be switched off per link; revoking kills the link for everyone.
  const quiet = sharing.createShare(owner, vId, { allowFeedback: false });
  rejects(() => sharing.addGuestFeedback(quiet.url.split("/").pop()!, { name: "X", body: "hello there" }), 403);
  assert.equal(sharing.listShares(artist, vId).length, 2);
  sharing.revokeShare(artist, link.id);
  rejects(() => sharing.openShare(token), 404);
  assert.equal(sharing.listShares(artist, vId).length, 1);
});

test("License certificates: unique per sale, publicly verifiable, signed, revoked on refund and chargeback", async () => {
  const certs = await import("../src/server/modules/certificates.ts");
  const id = catalog.createBeat(producer, { title: "Cert Beat", genre: "Afrobeats", bpm: 96, key: "C minor" }).id;
  catalog.attachBeatAudio(producer, id, "master", { name: "c.wav", type: "audio/wav", data: wav() });
  catalog.setLicenses(producer, id, [{ tier: "basic", enabled: true, price: 100 }]);
  await drain();
  catalog.setBeatStatus(producer, id, "publish", true);
  const basic = one("SELECT id FROM license_versions WHERE beat_id=? AND tier='basic' AND is_current=1", id).id;
  const buyerC = mk("c@test.dev", ["artist"]);

  // Two buyers of the same license version get different certificate numbers.
  const o1 = billing.createBeatOrder(buyerA, { licenseVersionId: basic, acceptTerms: true }).orderId;
  assert.equal(billing.getOrder(buyerA, o1).items[0].certificate, null, "no certificate before payment");
  pay(o1, buyerA);
  const o2 = billing.createBeatOrder(buyerC, { licenseVersionId: basic, acceptTerms: true }).orderId;
  pay(o2, buyerC);
  const c1 = billing.getOrder(buyerA, o1).items[0].certificate!;
  const c2 = billing.getOrder(buyerC, o2).items[0].certificate!;
  assert.match(c1.number, /^SRL-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.notEqual(c1.number, c2.number);

  // Public check: valid, signed, shows the holder's name but never their email. Typing variants are accepted.
  const v = certs.verifyCertificate(c1.number.toLowerCase().replace(/-/g, " "));
  assert.ok(v.found);
  assert.equal(v.status, "valid");
  assert.equal(v.signature.valid, true);
  assert.equal(v.beat.title, "Cert Beat");
  assert.equal(v.licensee.name, buyerA.name);
  assert.ok(!JSON.stringify(v).includes("a@test.dev"));
  assert.equal(certs.verifyCertificate("SRL-0000-0000-0000").found, false);
  assert.equal(certs.verifyCertificate("not a number").found, false);

  // The signed record checks out offline against the published public key.
  const rec = certs.certificateRecord(c1.number)!;
  const key = certs.publicSigningKeys().find((k) => k.kid === rec.keyId)!;
  assert.ok(crypto.verify(null, Buffer.from(rec.payload), crypto.createPublicKey(key.publicKeyPem), Buffer.from(rec.signature, "base64url")));

  // The PDF carries the certificate number, a QR code, and no buyer email.
  const doc = billing.licenseDocument(buyerA, o1);
  const pdf = Buffer.from(doc.pdf).toString("latin1");
  assert.ok(pdf.includes(c1.number) && pdf.includes(`/verify/${c1.number}`));
  assert.ok(!pdf.includes("a@test.dev"));
  assert.ok(doc.filename.includes(c1.number));
  // Issuing again is idempotent.
  assert.equal(certs.issueCertificate(one("SELECT id FROM order_items WHERE order_id=?", o1).id).number, c1.number);

  // Editing the stored terms breaks the signature.
  const orig = one("SELECT payload_json FROM license_certificates WHERE number=?", c2.number).payload_json;
  run("UPDATE license_certificates SET payload_json=? WHERE number=?", orig.replace('"Cert Beat"', '"Other Beat"'), c2.number);
  assert.equal(certs.verifyCertificate(c2.number).status, "tampered");
  run("UPDATE license_certificates SET payload_json=? WHERE number=?", orig, c2.number);
  assert.equal(certs.verifyCertificate(c2.number).status, "valid");

  // Provider chargeback: under review, then refunded at the provider: revoked.
  const ref = one("SELECT provider_ref, amount_minor, currency FROM payments WHERE order_id=? AND status='paid'", o2);
  const send = (type: string) => {
    const body = JSON.stringify({ id: `evt_${crypto.randomUUID()}`, type, data: { reference: ref.provider_ref, amount: ref.amount_minor, currency: ref.currency } });
    return billing.handlePaymentWebhook(body, billing.signPayload(body));
  };
  send("charge.disputed");
  assert.equal(certs.verifyCertificate(c2.number).status, "under_review");
  assert.ok(one("SELECT 1 FROM disputes WHERE order_id=? AND status='open'", o2));
  send("charge.refunded");
  const r2 = certs.verifyCertificate(c2.number);
  assert.equal(r2.status, "revoked");
  assert.ok(r2.found && r2.changedAt);
  assert.equal(billing.getOrder(buyerC, o2).items[0].entitlement, null);

  // Admin refund also revokes.
  const admin = loadActor(one("SELECT user_id FROM user_roles WHERE role='admin' LIMIT 1")?.user_id) ?? mk("admin2@test.dev", ["admin"]);
  billing.refundOrder(admin, o1);
  assert.equal(certs.verifyCertificate(c1.number).status, "revoked");
});

test("Production without a real provider: every money path is closed; free licenses still work", async () => {
  const id = catalog.createBeat(producer, { title: "Locked Beat", genre: "Afrobeats", bpm: 90, key: "D minor" }).id;
  catalog.attachBeatAudio(producer, id, "master", { name: "l.wav", type: "audio/wav", data: wav() });
  catalog.setLicenses(producer, id, [{ tier: "free", enabled: true, price: 0 }, { tier: "basic", enabled: true, price: 100 }]);
  await drain();
  catalog.setBeatStatus(producer, id, "publish", true);
  const tier = (t: string) => one("SELECT id FROM license_versions WHERE beat_id=? AND tier=? AND is_current=1", id, t).id;
  // A checkout started before the lock can't be completed afterwards.
  const pending = billing.createBeatOrder(buyerB, { licenseVersionId: tier("basic"), acceptTerms: true }).orderId;
  const { providerRef } = billing.startCheckout(buyerB, { orderId: pending, idempotencyKey: crypto.randomUUID() });

  const env = process.env as Record<string, string | undefined>;
  env.NODE_ENV = "production";
  try {
    assert.equal(billing.paymentsOpen(), false);
    const closed = (fn: () => unknown) => assert.throws(fn, (e: any) => e instanceof AppError && e.status === 503 && e.code === "payments_unavailable");
    const before = one("SELECT count(*) n FROM orders").n;
    closed(() => billing.createBeatOrder(buyerB, { licenseVersionId: tier("basic"), acceptTerms: true }));
    assert.equal(one("SELECT count(*) n FROM orders").n, before, "no order or hold is left behind");
    closed(() => billing.startCheckout(buyerB, { orderId: pending, idempotencyKey: crypto.randomUUID() }));
    closed(() => billing.sandboxAuthorize(providerRef, "succeed", "http://localhost"));
    closed(() => billing.requestPayout(producer));
    closed(() => billing.verifyPayoutIdentity(producer));
    // Free licenses don't involve money and keep working.
    const free = billing.createBeatOrder(buyerB, { licenseVersionId: tier("free"), acceptTerms: true });
    assert.equal(free.free, true);
    // A staging/demo server can opt back in.
    env.SANDBOX_PAYMENTS = "1";
    assert.equal(billing.paymentsOpen(), true);
  } finally {
    env.NODE_ENV = "test";
    delete env.SANDBOX_PAYMENTS;
  }
});

test("Paystack: seller payout account, split checkout, confirmation counted once, signed webhooks, refunds", async () => {
  const env = process.env as Record<string, string | undefined>;
  const secret = "sk_test_fake_for_tests_only";
  env.PAYSTACK_SECRET_KEY = secret;
  const realFetch = globalThis.fetch;
  const txns = new Map<string, { id: number; status: string; amount: number }>();
  const refunds: { id: number; amount: number; status: string; currency: string; ref: string }[] = [];
  let initBody: any = null;
  let nextId = 1000;
  let subCount = 0;
  const subUpdates: string[] = [];
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = new URL(String(input));
    assert.equal(url.host, "api.paystack.co");
    assert.equal(init?.headers?.authorization, `Bearer ${secret}`);
    const body = init?.body ? JSON.parse(init.body) : undefined;
    const ok = (data: unknown) => new Response(JSON.stringify({ status: true, message: "ok", data }), { status: 200 });
    const p = url.pathname;
    if (p === "/bank") return ok([{ code: "MTN", name: "MTN", type: "mobile_money" }, { code: "040100", name: "GCB Bank Limited", type: "ghipss" }]);
    if (p === "/bank/resolve") return ok({ account_name: "KOFI MENSAH", account_number: url.searchParams.get("account_number") });
    if (p === "/subaccount") return ok({ subaccount_code: subCount++ ? `ACCT_test${nextId++}` : "ACCT_test123", account_name: "KOFI MENSAH" });
    if (p.startsWith("/subaccount/") && init?.method === "PUT") { subUpdates.push(decodeURIComponent(p.split("/").pop()!)); return ok({ subaccount_code: decodeURIComponent(p.split("/").pop()!), account_name: "KOFI MENSAH" }); }
    if (p === "/transaction/initialize") {
      initBody = body;
      txns.set(body.reference, { id: nextId++, status: "ongoing", amount: body.amount });
      return ok({ authorization_url: `https://checkout.paystack.com/${body.reference}`, access_code: "x", reference: body.reference });
    }
    if (p.startsWith("/transaction/verify/")) {
      const ref = decodeURIComponent(p.split("/").pop()!);
      const t = txns.get(ref)!;
      return ok({ id: t.id, status: t.status, reference: ref, amount: t.amount, currency: "GHS", channel: "mobile_money", fees: 195 });
    }
    if (p === "/refund" && init?.method === "POST") {
      const r = { id: nextId++, amount: body.amount, status: "processed", currency: "GHS", ref: body.transaction };
      refunds.push(r);
      return ok(r);
    }
    if (p === "/refund") {
      const t = [...txns.entries()].find(([, v]) => String(v.id) === url.searchParams.get("transaction"))!;
      return ok(refunds.filter((r) => r.ref === t[0]));
    }
    throw new Error(`unexpected Paystack call ${init?.method ?? "GET"} ${p}`);
  }) as typeof fetch;
  const sign = (body: string) => crypto.createHmac("sha512", secret).update(body).digest("hex");
  const hook = (event: unknown) => { const b = JSON.stringify(event); return billing.handlePaystackWebhook(b, sign(b)); };

  try {
    const payouts = await import("../src/server/modules/payouts.ts");
    const certs = await import("../src/server/modules/certificates.ts");
    const id = catalog.createBeat(producer, { title: "Paystack Beat", genre: "Afrobeats", bpm: 104, key: "F minor" }).id;
    catalog.attachBeatAudio(producer, id, "master", { name: "p.wav", type: "audio/wav", data: wav() });
    catalog.setLicenses(producer, id, [{ tier: "basic", enabled: true, price: 200 }]);
    await drain();
    catalog.setBeatStatus(producer, id, "publish", true);
    const basic = one("SELECT id FROM license_versions WHERE beat_id=? AND tier='basic' AND is_current=1", id).id;
    const buyer = mk("paystack-buyer@test.dev", ["artist"]);
    const admin = mk("paystack-admin@test.dev", ["admin"]);

    // No payout account yet: nobody can pay this producer.
    assert.throws(() => billing.createBeatOrder(buyer, { licenseVersionId: basic, acceptTerms: true }), (e: any) => e.code === "payee_not_ready");
    // Only the producer can set it, and the name on the wallet is checked with Paystack.
    await assert.rejects(payouts.savePayoutAccount(buyer, { kind: "user", id: producer.id }, { bankCode: "MTN", accountNumber: "0551234987" }));
    const acct = await payouts.savePayoutAccount(producer, { kind: "user", id: producer.id }, { bankCode: "MTN", accountNumber: "055 123 4987" });
    assert.equal(acct.accountName, "KOFI MENSAH");
    assert.equal(acct.last4, "4987");
    assert.equal(acct.bankName, "MTN MoMo");

    // Checkout: split to the producer's subaccount, SoundzRoot keeps 12%, Paystack's fee comes from the seller's share.
    const { orderId } = billing.createBeatOrder(buyer, { licenseVersionId: basic, acceptTerms: true });
    const s = billing.startCheckout(buyer, { orderId, idempotencyKey: crypto.randomUUID() });
    assert.equal(s.checkoutUrl, null);
    assert.match(s.providerRef, /^szr-[0-9a-f]{24}$/);
    const url = await billing.paystackCheckoutUrl(s.providerRef);
    assert.ok(url.startsWith("https://checkout.paystack.com/"));
    assert.equal(await billing.paystackCheckoutUrl(s.providerRef), url, "reused, not initialised twice");
    assert.equal(initBody.amount, 20000);
    assert.equal(initBody.currency, "GHS");
    assert.equal(initBody.subaccount, "ACCT_test123");
    assert.equal(initBody.transaction_charge, 2400);
    assert.equal(initBody.bearer, "subaccount");
    assert.deepEqual(initBody.channels, ["mobile_money", "card"]);
    assert.ok(initBody.callback_url.endsWith(`/orders/${orderId}`));

    // Still waiting on the buyer's phone: nothing changes.
    await billing.confirmPaystackPayment(s.providerRef);
    assert.equal(billing.getOrder(buyer, orderId).status, "processing");

    // Paid: the buyer's return and the webhook both report it; it is fulfilled once.
    const t = txns.get(s.providerRef)!;
    t.status = "success";
    await billing.confirmPaystackPayment(s.providerRef);
    const charge = { event: "charge.success", data: { id: t.id, reference: s.providerRef, amount: 20000, currency: "GHS", channel: "mobile_money", fees: 195 } };
    assert.deepEqual(await hook(charge), { duplicate: true });
    const o = billing.getOrder(buyer, orderId);
    assert.equal(o.status, "paid");
    assert.ok(o.items[0].entitlement && o.items[0].certificate);
    assert.equal(one("SELECT COUNT(*) n FROM ledger_entries WHERE order_id=? AND entry_type='collected'", orderId).n, 1);
    assert.equal(one("SELECT amount_minor v FROM ledger_entries WHERE order_id=? AND entry_type='seller_payable'", orderId).v, 20000 - 2400 - 195);

    // Forged webhooks are rejected.
    await assert.rejects(billing.handlePaystackWebhook(JSON.stringify(charge), "0".repeat(128)), (e: any) => e.status === 401);

    // Manual payouts don't exist with Paystack: the split already paid the producer.
    assert.throws(() => billing.requestPayout(producer), (e: any) => e.status === 409);

    // Admin refund goes through Paystack; the later refund.processed webhook doesn't count it twice.
    await billing.refundOrderWithProvider(admin, orderId);
    assert.equal(refunds.length, 1);
    assert.equal(refunds[0].amount, 20000);
    await hook({ event: "refund.processed", data: { transaction_reference: s.providerRef, amount: 20000, currency: "GHS" } });
    const after = billing.getOrder(buyer, orderId);
    assert.equal(after.status, "refunded");
    assert.equal(one("SELECT refunded_minor v FROM orders WHERE id=?", orderId).v, 20000);
    assert.equal(after.items[0].entitlement, null);
    assert.equal(certs.verifyCertificate(o.items[0].certificate!.number).status, "revoked");

    // A partial refund made in the Paystack dashboard is picked up from the webhook; the license stays.
    const o2 = billing.createBeatOrder(buyer, { licenseVersionId: basic, acceptTerms: true }).orderId;
    const s2 = billing.startCheckout(buyer, { orderId: o2, idempotencyKey: crypto.randomUUID() });
    await billing.paystackCheckoutUrl(s2.providerRef);
    const t2 = txns.get(s2.providerRef)!;
    t2.status = "success";
    await hook({ event: "charge.success", data: { id: t2.id, reference: s2.providerRef, amount: 20000, currency: "GHS", fees: 195 } });
    refunds.push({ id: 9999, amount: 5000, status: "processed", currency: "GHS", ref: s2.providerRef });
    await hook({ event: "refund.processed", data: { transaction_reference: s2.providerRef } });
    await hook({ event: "refund.processed", data: { transaction_reference: s2.providerRef } });
    assert.equal(billing.getOrder(buyer, o2).status, "partially_refunded");
    assert.equal(one("SELECT refunded_minor v FROM orders WHERE id=?", o2).v, 5000);
    assert.ok(billing.getOrder(buyer, o2).items[0].entitlement);

    // A producer who owns a studio can reuse the studio's payout account for beat sales.
    let both = mk("producer-studio@test.dev", ["beatmaker", "studio_owner"]);
    const sid = crypto.randomUUID();
    run("INSERT INTO studios (id, owner_user_id, name, slug, timezone, open_hour, close_hour, deposit_pct, created_at) VALUES (?,?,?,?, 'Africa/Accra', 0, 24, 30, ?)", sid, both.id, "Both Studio", "both-studio", new Date().toISOString());
    run("INSERT INTO memberships (id, studio_id, user_id, role, can_view_finance, created_at) VALUES (?,?,?,'owner',1,?)", crypto.randomUUID(), sid, both.id, new Date().toISOString());
    both = fresh(both);
    assert.deepEqual((await payouts.getPayoutSetup(both, { kind: "user", id: both.id })).studioAccounts, []);
    const studioAcct = await payouts.savePayoutAccount(both, { kind: "studio", id: sid }, { bankCode: "MTN", accountNumber: "0241113794" });
    const offered = (await payouts.getPayoutSetup(both, { kind: "user", id: both.id })).studioAccounts;
    assert.deepEqual(offered.map((s) => [s.studioName, s.last4]), [["Both Studio", "3794"]]);
    // Not for another producer, nor for a studio they don't own.
    assert.throws(() => payouts.useStudioPayoutAccount(producer, sid), /not a member/);
    const used = payouts.useStudioPayoutAccount(both, sid);
    assert.equal(used.subaccountCode, studioAcct.subaccountCode);
    assert.equal(used.last4, "3794");
    // Changing the producer's account afterwards gets its own Paystack account; the studio's is left alone.
    const before = subUpdates.length;
    const mine = await payouts.savePayoutAccount(both, { kind: "user", id: both.id }, { bankCode: "MTN", accountNumber: "0559998888" });
    assert.equal(subUpdates.length, before);
    assert.notEqual(mine.subaccountCode, studioAcct.subaccountCode);
    assert.equal(payouts.payoutAccountFor({ kind: "studio", id: sid })!.last4, "3794");
  } finally {
    globalThis.fetch = realFetch;
    delete env.PAYSTACK_SECRET_KEY;
  }
});

test("The sandbox checkout can't be used alongside Paystack or in production", () => {
  const env = process.env as Record<string, string | undefined>;
  const closed = (fn: () => unknown) => assert.throws(fn, (e: any) => e instanceof AppError && e.code === "payments_unavailable");
  env.PAYSTACK_SECRET_KEY = "sk_live_fake_for_tests_only";
  try { closed(() => billing.sandboxAuthorize("sp_anything", "succeed", "http://localhost")); } finally { delete env.PAYSTACK_SECRET_KEY; }
  env.NODE_ENV = "production";
  try { closed(() => billing.sandboxAuthorize("sp_anything", "succeed", "http://localhost")); } finally { env.NODE_ENV = "test"; }
});

test("Genres: only listed genres are accepted, in the list's spelling; older beats keep theirs", async () => {
  const { GENRES } = await import("../src/lib/genres.ts");
  assert.ok(GENRES.length > 120 && GENRES.includes("Gospel") && GENRES.includes("Amapiano") && GENRES.includes("Highlife"));
  const id = catalog.createBeat(producer, { title: "Sunday Service", genre: "  afro gospel ", bpm: 80, key: "E major" }).id;
  assert.equal(one("SELECT genre FROM beats WHERE id=?", id).genre, "Afro Gospel");
  assert.throws(() => catalog.createBeat(producer, { title: "Made Up", genre: "Spacecore", bpm: 90, key: "C major" }), /Choose a genre from the list/);
  // A beat saved before the list keeps its old genre when other details are edited, but can't be set to a new unlisted one.
  run("UPDATE beats SET genre='Legacy Style' WHERE id=?", id);
  catalog.updateBeat(producer, id, { title: "Sunday Service (Live)", genre: "Legacy Style" });
  assert.deepEqual({ ...one("SELECT title, genre FROM beats WHERE id=?", id)! }, { title: "Sunday Service (Live)", genre: "Legacy Style" });
  assert.throws(() => catalog.updateBeat(producer, id, { genre: "Another Made Up" }), /Choose a genre from the list/);
  catalog.updateBeat(producer, id, { genre: "praise" });
  assert.equal(one("SELECT genre FROM beats WHERE id=?", id).genre, "Praise");
});

test("Studio payments made online are split 20% SoundzRoot / 80% studio (less the payment fee)", () => {
  const rows = all(
    `SELECT o.kind, o.total_minor,
       (SELECT SUM(amount_minor) FROM ledger_entries l WHERE l.order_id=o.id AND l.entry_type='platform_fee') fee,
       (SELECT SUM(amount_minor) FROM ledger_entries l WHERE l.order_id=o.id AND l.entry_type='provider_fee') provider,
       (SELECT SUM(amount_minor) FROM ledger_entries l WHERE l.order_id=o.id AND l.entry_type='seller_payable') seller
     FROM orders o WHERE o.kind IN ('booking','project') AND o.paid_at IS NOT NULL AND o.reference NOT LIKE 'CASH-%'`,
  );
  assert.ok(rows.some((r) => r.kind === "project") && rows.some((r) => r.kind === "booking"), "the suite pays at least one booking and one project");
  for (const r of rows) {
    assert.equal(r.fee, Math.round(r.total_minor * 0.2), `${r.kind}: 20% commission`);
    assert.equal(r.seller, r.total_minor - r.fee - r.provider, `${r.kind}: studio gets the rest`);
  }
});

test("Beat challenge: join, download, enter, blind pair votes, producer picks from the top, winner gets a certified licence", async () => {
  const ch = await import("../src/server/modules/challenges.ts");
  const song = (sec: number, f = 220) => {
    const ch1 = new Float32Array(8000 * sec).map((_, i) => 0.3 * Math.sin((2 * Math.PI * f * i) / 8000));
    return encodeWav({ sampleRate: 8000, channels: [ch1] });
  };
  const file = (data: Uint8Array) => ({ name: "song.wav", type: "audio/wav", data });
  const soon = (id: string, col: string) => run(`UPDATE challenges SET ${col}=? WHERE id=?`, "2020-01-01T00:00:00.000Z", id);
  const status = (id: string) => one("SELECT status FROM challenges WHERE id=?", id).status;

  // A published beat with a basic and an exclusive licence.
  const bid = catalog.createBeat(producer, { title: "Challenge Beat", genre: "Afrobeats", bpm: 104, key: "C minor" }).id;
  catalog.attachBeatAudio(producer, bid, "master", { name: "t.wav", type: "audio/wav", data: song(50) });
  catalog.attachBeatAudio(producer, bid, "stems", { name: "s.zip", type: "application/zip", data: zip() });
  catalog.setLicenses(producer, bid, [{ tier: "free", enabled: true, price: 0 }, { tier: "basic", enabled: true, price: 100 }, { tier: "exclusive", enabled: true, price: 2000 }]);
  await drain();
  const licOf = (tier: string) => one("SELECT id FROM license_versions WHERE beat_id=? AND tier=? AND is_current=1", bid, tier).id as string;
  const input = { beatId: bid, title: "Ride the beat", prizeLicenseVersionId: licOf("basic"), extraPrize: "A two-hour studio session" };
  rejects(() => ch.createChallenge(producer, input), 400); // not published yet
  catalog.setBeatStatus(producer, bid, "publish", true);
  rejects(() => ch.createChallenge(buyerA, input), 403);
  rejects(() => ch.createChallenge(producer, { ...input, prizeLicenseVersionId: licOf("free") }), 400);
  rejects(() => ch.createChallenge(producer, { ...input, prizeLicenseVersionId: lic("basic") }), 400); // another beat's licence
  run("UPDATE beats SET duration_ms=30000 WHERE id=?", bid);
  rejects(() => ch.createChallenge(producer, input), 400); // too short for anyone to enter
  run("UPDATE beats SET duration_ms=50000 WHERE id=?", bid);
  const { id } = ch.createChallenge(producer, input);
  rejects(() => ch.createChallenge(producer, input), 409); // one live challenge per beat

  // While it runs the beat stays listed and the exclusive can't be sold from under it; other licences still sell.
  rejects(() => catalog.setBeatStatus(producer, bid, "unpublish"), 409);
  rejects(() => billing.createBeatOrder(buyerA, { licenseVersionId: licOf("exclusive"), acceptTerms: true }), 409);
  assert.ok(billing.createBeatOrder(buyerA, { licenseVersionId: licOf("basic"), acceptTerms: true }).orderId);

  // Joining: needs a confirmed email and the licence accepted; the producer can't enter.
  const [ama, yaw, esi] = ["ama", "yaw", "esi"].map((n) => mk(`${n}@challenge.test`, ["artist"]));
  rejects(() => ch.joinChallenge(null, id, true), 401);
  rejects(() => ch.joinChallenge({ ...ama, emailVerified: false }, id, true), 403);
  rejects(() => ch.joinChallenge(ama, id, false), 400);
  rejects(() => ch.joinChallenge(producer, id, true), 400);
  rejects(() => ch.downloadChallengeBeat(ama, id), 403);
  rejects(() => ch.submitEntry(ama, id, file(song(50)), "Too early"), 403);
  await assert.rejects(ch.challengeGuide(ama, id), (e: any) => e.status === 403); // the recorder's copy of the beat is for joined artists only
  await assert.rejects(ch.challengeGuide(null, id), (e: any) => e.status === 401);
  // Anyone can try the recorder on the tagged beat: the whole song, made once, never the master.
  await ch.taggedGuide(id);
  const taggedRow = one("SELECT tagged_asset_id t FROM challenges WHERE id=?", id);
  await ch.taggedGuide(id);
  assert.equal(one("SELECT tagged_asset_id t FROM challenges WHERE id=?", id).t, taggedRow.t);
  assert.notEqual(taggedRow.t, one("SELECT master_asset_id m FROM beats WHERE id=?", bid).m);
  assert.ok(one("SELECT size n FROM assets WHERE id=?", taggedRow.t).n > 22050 * 2 * 45);
  for (const a of [ama, yaw, esi]) ch.joinChallenge(a, id, true);
  ch.joinChallenge(ama, id, true); // joining twice is harmless
  assert.equal(ch.getChallenge(ama, id).counts.joined, 3);
  assert.ok(ch.downloadChallengeBeat(ama, id).url.includes("d=attachment"));
  // The recorder's copy: one smaller file shared by everyone, or the original where FFmpeg is missing.
  const guides = await Promise.all([ch.challengeGuide(ama, id), ch.challengeGuide(yaw, id)]);
  assert.equal(guides[0].url.split("?")[0], guides[1].url.split("?")[0]);
  const guideId = guides[0].url.split("?")[0].split("/").pop()!;
  const master = one("SELECT master_asset_id m FROM beats WHERE id=?", bid).m;
  assert.equal(one("SELECT guide_asset_id g FROM challenges WHERE id=?", id).g ?? master, guideId);
  assert.equal(hasFfmpeg(), guideId !== master);
  assert.match(one("SELECT terms_json FROM challenge_participants WHERE user_id=?", ama.id).terms_json, /may not sell it/);

  // Entries: real audio of a sensible length; a bad replacement doesn't lose the good one.
  rejects(() => ch.submitEntry(ama, id, file(new Uint8Array(500)), "Not audio"), 400);
  ch.submitEntry(ama, id, file(song(5)), "Short one");
  await drain();
  assert.match(ch.getChallenge(ama, id).viewer.entry!.error!, /at least 45 seconds/);
  assert.equal(ch.getChallenge(null, id).entries.length, 0);
  ch.submitEntry(ama, id, file(song(50)), "Ama's song", "Ama Gold");
  await drain();
  ch.submitEntry(ama, id, file(song(5)), "Ama's song");
  await drain();
  assert.equal(ch.getChallenge(null, id).entries.length, 1);
  ch.submitEntry(yaw, id, file(song(50, 330)), "Yaw's song");
  ch.submitEntry(esi, id, file(song(50, 440)), "Esi's song");
  await drain();
  assert.ok(ch.getChallenge(null, id).entries.some((e) => e.artist === "yaw")); // no artist name given: the account name
  const entry = Object.fromEntries(ch.getChallenge(null, id).entries.map((e) => [e.title.slice(0, 3), e.id]));
  assert.equal(Object.keys(entry).length, 3);
  assert.equal(one("SELECT COUNT(*) n FROM assets WHERE kind='challenge' AND owner_user_id=?", ama.id).n, 1); // rejected uploads are cleaned up
  rejects(() => ch.withdrawEntry(yaw, entry.Ama), 403);
  rejects(() => ch.cancelChallenge(producer, id, "Changed my mind"), 409); // artists have entered
  rejects(() => ch.nextPair(buyerA, id), 409); // voting hasn't started

  // Entries close on the clock; the beat download closes with them.
  soon(id, "entries_close_at");
  rejects(() => ch.submitEntry(ama, id, file(song(50)), "Late"), 409);
  await tick();
  assert.equal(status(id), "voting");
  rejects(() => ch.downloadChallengeBeat(ama, id), 409);

  // Voting: blind, each pair once, never your own song, and only after listening.
  rejects(() => ch.nextPair(producer, id), 403);
  rejects(() => ch.nextPair({ ...buyerA, emailVerified: false }, id), 403);
  const vote = (who: any, favour: string) => {
    const p = ch.nextPair(who, id);
    if (p.done) return false;
    const m = one("SELECT * FROM challenge_matchups WHERE id=?", p.id);
    run("UPDATE challenge_matchups SET served_at=? WHERE id=?", new Date(Date.now() - 60_000).toISOString(), p.id);
    ch.voteOnPair(who, p.id, { choice: m.entry_b === favour ? "b" : "a", heardA: 21_000, heardB: 21_000 });
    return [m.entry_a, m.entry_b] as string[];
  };
  const first = ch.nextPair(buyerA, id);
  assert.ok(!first.done);
  assert.ok(!JSON.stringify(first).includes("song"), "a pair gives no names away");
  for (const e of Object.values(entry)) assert.ok(!JSON.stringify(first).includes(e as string));
  assert.equal((ch.nextPair(buyerA, id) as any).id, first.id); // the same pair until it's dealt with
  rejects(() => ch.voteOnPair(buyerA, first.id, { choice: "a", heardA: 5000, heardB: 21_000 }), 400);
  rejects(() => ch.voteOnPair(buyerA, first.id, { choice: "a", heardA: 21_000, heardB: 21_000 }), 400); // claims more than has passed
  rejects(() => ch.voteOnPair(buyerB, first.id, { choice: "a", heardA: 21_000, heardB: 21_000 }), 404);
  let n = 0;
  while (vote(buyerA, entry.Esi)) n++;
  assert.equal(n, 3); // three songs make three pairs
  rejects(() => ch.voteOnPair(buyerA, first.id, { choice: "a", heardA: 21_000, heardB: 21_000 }), 409);
  while (vote(buyerB, entry.Esi)) n++;
  const own = vote(ama, entry.Esi) as string[];
  assert.ok(!own.includes(entry.Ama));
  assert.equal(vote(ama, entry.Esi), false); // only one pair without her own song
  assert.ok(ch.getChallenge(producer, id).entries.every((e) => e.rank === 0 && e.wins === 0), "scores stay hidden while voting");
  rejects(() => ch.pickWinner(producer, id, entry.Esi), 409);

  // Voting closes: results show, and the producer picks.
  soon(id, "voting_close_at");
  rejects(() => ch.nextPair(yaw, id), 409);
  await tick();
  assert.equal(status(id), "judging");
  const results = ch.getChallenge(null, id);
  assert.equal(results.entries[0].id, entry.Esi);
  assert.deepEqual([results.entries[0].wins, results.entries[0].shown], [5, 5]);
  rejects(() => ch.pickWinner(buyerA, id, entry.Esi), 403);
  // A removed entry can't win, and the artist is told why.
  rejects(() => ch.removeEntry(buyerA, entry.Yaw, "I just don't like it"), 403);
  ch.removeEntry(producer, entry.Yaw, "Uses a sample that wasn't cleared");
  assert.match(ch.getChallenge(yaw, id).viewer.entry!.removed!, /wasn't cleared/);
  rejects(() => ch.pickWinner(producer, id, entry.Yaw), 400);
  const sales = one("SELECT sales_count n FROM beats WHERE id=?", bid).n;
  const { orderId } = ch.pickWinner(producer, id, entry.Ama); // not the fans' first choice: the producer decides
  rejects(() => ch.pickWinner(producer, id, entry.Esi), 409);

  // The prize is a real licence: paid order at GHS 0, downloads, certificate, and no sale counted.
  const o = billing.getOrder(ama, orderId);
  assert.equal(o.status, "paid");
  assert.equal(o.totalMinor, 0);
  assert.ok(billing.downloadBeatAsset(ama, (o.items[0].entitlement!.assets[0] as any).id).url);
  assert.ok(one("SELECT 1 FROM license_certificates lc JOIN order_items oi ON oi.id=lc.order_item_id WHERE oi.order_id=?", orderId));
  assert.equal(one("SELECT sales_count n FROM beats WHERE id=?", bid).n, sales);
  assert.equal(one("SELECT COUNT(*) n FROM ledger_entries WHERE order_id=?", orderId).n, 0);
  assert.equal(ch.getChallenge(ama, id).viewer.winnerOrderId, orderId);
  assert.equal(ch.getChallenge(esi, id).viewer.winnerOrderId, null);
  assert.equal(one("SELECT guide_asset_id g FROM challenges WHERE id=?", id).g, null); // tidied up, and closed for good
  if (guideId !== master) assert.equal(one("SELECT 1 FROM assets WHERE id=?", guideId), undefined);
  assert.ok(one("SELECT 1 FROM assets WHERE id=?", master));
  await assert.rejects(ch.challengeGuide(ama, id), (e: any) => e.status === 409);
  await assert.rejects(ch.taggedGuide(id), (e: any) => e.status === 409);
  assert.equal(one("SELECT 1 FROM assets WHERE id=?", taggedRow.t), undefined);
  // Only the producer and the winner see each other's email.
  assert.deepEqual([producer, ama, esi, null].map((a) => ch.getChallenge(a, id).viewer.contactEmail), [ama.email, producer.email, null, null]);
  catalog.setBeatStatus(producer, bid, "unpublish"); // free to change again

  // If the producer never picks, the fans' favourite wins. One entry needs no vote. No entries: it just ends.
  catalog.setBeatStatus(producer, bid, "publish");
  const solo = ch.createChallenge(producer, input).id;
  ch.joinChallenge(esi, solo, true);
  ch.submitEntry(esi, solo, file(song(50)), "Only me");
  await drain();
  soon(solo, "entries_close_at");
  await tick();
  assert.equal(status(solo), "judging");
  soon(solo, "judge_by_at");
  await tick();
  assert.deepEqual([status(solo), ch.getChallenge(null, solo).decidedBy], ["finished", "fans"]);
  const empty = ch.createChallenge(producer, input).id;
  soon(empty, "entries_close_at");
  await tick();
  assert.equal(status(empty), "cancelled");
  // A takedown ends a running challenge.
  const gone = ch.createChallenge(producer, input).id;
  run("UPDATE beats SET status='taken_down' WHERE id=?", bid);
  await tick();
  assert.equal(status(gone), "cancelled");
});

test("Jobs cut off by a restart are picked up again, but old emails aren't re-sent", async () => {
  const add = (id: string, type: string, attempts: number, hoursAgo: number) => {
    const t = new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
    run("INSERT INTO jobs (id,type,payload,status,attempts,run_after,created_at) VALUES (?,?,?,'running',?,?,?)", id, type, JSON.stringify({ entryId: "gone", assetId: "gone" }), attempts, t, t);
  };
  add("cut-song", "process_challenge_entry", 1, 72);
  add("cut-often", "process_challenge_entry", 6, 1); // keeps taking the server down with it: give up
  add("cut-email-new", "send_email", 1, 1);
  add("cut-email-old", "send_email", 1, 72);
  await tick();
  const status = (id: string) => one("SELECT status FROM jobs WHERE id=?", id).status;
  assert.equal(status("cut-song"), "running"); // the normal worker never touches them
  recoverJobs();
  assert.deepEqual(["cut-song", "cut-often", "cut-email-new", "cut-email-old"].map(status), ["queued", "failed", "queued", "failed"]);
  run("DELETE FROM jobs WHERE id='cut-email-new'");
  await drain();
  assert.equal(status("cut-song"), "done");
});

test("Email codes: join or sign in without a password, with limits, and no way to keep a hijacked account", async () => {
  const id = await import("../src/server/modules/identity.ts");
  const account = await import("../src/server/modules/account.ts");
  const { actorFromToken } = await import("../src/server/auth.ts");
  const enter = (email: string, code: string, extra: object = {}, actor: any = null) => id.verifyCode(actor, { email, code, ...extra });
  const userOf = (email: string) => one("SELECT * FROM users WHERE email=?", email);

  // A new address gets a confirmed artist account with no password.
  const c1 = id.issueLoginCode("guest@code.test").code;
  assert.ok(!JSON.stringify(all("SELECT * FROM login_codes")).includes(`"${c1}"`)); // only a hash is kept
  const r1 = enter(" Guest@Code.test", `${c1.slice(0, 3)} ${c1.slice(3)}`, { name: "Nana Guest" });
  assert.equal(r1.isNew, true);
  const guest = actorFromToken(r1.session!.token)!;
  assert.deepEqual([guest.name, guest.emailVerified, guest.roles], ["Nana Guest", true, ["artist"]]);
  rejects(() => enter("guest@code.test", c1), 400); // works once
  rejects(() => id.login({ email: "guest@code.test", password: "none" }, "t"), 401);
  // They can add a password later, and need it from then on.
  assert.equal(account.getAccount(guest).hasPassword, false);
  rejects(() => account.changeEmail(guest, { email: "new@code.test", password: "x" }), 400);
  account.changePassword(guest, { next: "a-long-password" }, r1.session!.token);
  assert.equal(account.getAccount(guest).hasPassword, true);
  rejects(() => account.changePassword(guest, { next: "another-password" }), 401);
  assert.ok(id.login({ email: "guest@code.test", password: "a-long-password" }, "t").session);
  // Coming back with a code keeps the password.
  assert.equal(enter("guest@code.test", id.issueLoginCode("guest@code.test").code).isNew, false);
  assert.ok(id.login({ email: "guest@code.test", password: "a-long-password" }, "t").session);

  // Five tries, newest code only, ten minutes.
  const wrong = (c: string) => String((Number(c) + 1) % 1_000_000).padStart(6, "0");
  const c2 = id.issueLoginCode("tries@code.test").code;
  for (let i = 0; i < 5; i++) rejects(() => enter("tries@code.test", wrong(c2)), 400);
  rejects(() => enter("tries@code.test", c2), 400);
  const c3 = id.issueLoginCode("tries@code.test").code, c4 = id.issueLoginCode("tries@code.test").code;
  if (c3 !== c4) rejects(() => enter("tries@code.test", c3), 400);
  run("UPDATE login_codes SET expires_at=? WHERE email=?", "2020-01-01T00:00:00.000Z", "tries@code.test");
  rejects(() => enter("tries@code.test", c4), 400);
  assert.equal(userOf("tries@code.test"), undefined);

  // Someone signs up with an address that isn't theirs. When its owner confirms it, the first person is locked out.
  const squat = id.signup({ name: "Not Them", email: "owner@code.test", password: "squatters-password", roles: ["artist"] });
  enter("owner@code.test", id.issueLoginCode("owner@code.test").code);
  assert.equal(actorFromToken(squat.session.token), null);
  rejects(() => id.login({ email: "owner@code.test", password: "squatters-password" }, "t"), 401);
  // But confirming from the browser that is signed in keeps the password and the session.
  const own = id.signup({ name: "Really Me", email: "me@code.test", password: "my-own-password", roles: ["artist"] });
  const me = enter("me@code.test", id.issueLoginCode("me@code.test").code, {}, actorFromToken(own.session.token));
  assert.equal(me.session, null);
  assert.equal(actorFromToken(own.session.token)!.emailVerified, true);
  assert.ok(id.login({ email: "me@code.test", password: "my-own-password" }, "t").session);

  // Admins always need their password.
  mk("boss@code.test", ["admin"]);
  rejects(() => enter("boss@code.test", id.issueLoginCode("boss@code.test").code), 403);

  // Asking for codes: bad addresses refused, a pause between codes, a cap per address.
  await assert.rejects(id.requestCode({ email: "nope" }, "ip"), (e: any) => e.status === 400);
  assert.deepEqual(await id.requestCode({ email: "Ask@code.test" }, "ip"), { sent: true, email: "ask@code.test" });
  await assert.rejects(id.requestCode({ email: "ask@code.test" }, "ip"), (e: any) => e.status === 429);
  for (let i = 0; i < 4; i++) id.issueLoginCode("ask@code.test");
  run("UPDATE login_codes SET created_at=? WHERE email='ask@code.test'", new Date(Date.now() - 60_000).toISOString());
  await assert.rejects(id.requestCode({ email: "ask@code.test" }, "ip"), (e: any) => e.status === 429);
});

test("One ballot per inbox, however the address is written", async () => {
  const ch = await import("../src/server/modules/challenges.ts");
  assert.equal(ch.inboxOf("Ama.K+2@gmail.com"), ch.inboxOf("amak@googlemail.com"));
  assert.equal(ch.inboxOf("ama+x@yahoo.com"), "ama@yahoo.com");
  assert.notEqual(ch.inboxOf("a.ma@yahoo.com"), ch.inboxOf("ama@yahoo.com"));
  const t = new Date().toISOString(), later = new Date(Date.now() + 86_400_000).toISOString();
  const old = one("SELECT * FROM challenges LIMIT 1"), id = crypto.randomUUID();
  run("INSERT INTO challenges (id,beat_id,host_user_id,title,prize_license_version_id,status,entries_close_at,voting_close_at,judge_by_at,created_at) VALUES (?,?,?,?,?,'voting',?,?,?,?)", id, old.beat_id, old.host_user_id, "Ballots", old.prize_license_version_id, t, later, later, t);
  const asset = one("SELECT id FROM assets LIMIT 1").id;
  for (const n of ["s1", "s2"]) run("INSERT INTO challenge_entries (id,challenge_id,user_id,title,artist_name,stream_asset_id,hue,art_seed,created_at) VALUES (?,?,?,?,?,?,1,1,?)", `${n}-${id}`, id, mk(`${n}@ballot.test`, ["artist"]).id, n, n, asset, t);
  const vote = (who: any) => {
    const p = ch.nextPair(who, id) as any;
    run("UPDATE challenge_matchups SET served_at=? WHERE id=?", new Date(Date.now() - 60_000).toISOString(), p.id);
    return ch.voteOnPair(who, p.id, { choice: "a", heardA: 21_000, heardB: 21_000 });
  };
  const [a, b, c] = ["kofi@ballot.test", "kofi+two@ballot.test", "esi@ballot.test"].map((e) => mk(e, ["artist"]));
  vote(a);
  rejects(() => ch.nextPair(b, id), 403);
  vote(c);
  assert.equal((ch.nextPair(a, id) as any).done, true); // the first account carries on as normal
});
