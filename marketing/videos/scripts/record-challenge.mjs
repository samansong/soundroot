// Captures both beat challenge tutorials from the local app: the producer's side on a computer ("host") and the
// artist's side on a phone ("enter"). One challenge runs from start to finish, so the two videos tell the same story.
//
// Run it against a COPY of the demo data, because it deletes the demo challenges and plays with the clock:
//   1. copy data/soundroot.db and data/storage to another folder
//   2. start the app on localhost:3000 with DATABASE_PATH, STORAGE_DIR and FFMPEG_PATH set (the copies, and an ffmpeg
//      with libmp3lame, e.g. node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe)
//   3. TUT_DB=<the copied soundroot.db> node scripts/record-challenge.mjs      (from marketing/videos)
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright-core";

const APP = "http://localhost:3000";
const DIR = path.resolve(import.meta.dirname, "..");
const ROOT = path.resolve(DIR, "../..");
const DB = process.env.TUT_DB && path.resolve(process.env.TUT_DB);
if (!DB || DB === path.join(ROOT, "data/soundroot.db")) throw new Error("Set TUT_DB to a copy of the demo database, not the original");
const FFMPEG = process.env.FFMPEG_PATH ?? path.join(DIR, "node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe");
const TMP = path.join(DIR, "out/tmp-challenge");
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
const BEAT = "Labadi Breeze";

const db = new DatabaseSync(DB);
db.exec("PRAGMA foreign_keys = OFF; PRAGMA busy_timeout = 5000");
for (const t of ["challenge_matchups", "challenge_entries", "challenge_participants", "challenges"]) db.exec(`DELETE FROM ${t}`);
db.exec("DELETE FROM notifications; DELETE FROM jobs");

// ---------------- Test audio: a "singer" made of earlier voice-overs, and other artists' songs.
const ff = (...a) => execFileSync(FFMPEG, ["-y", "-v", "error", ...a]);
const VOICE = path.join(TMP, "voice.mp3");
fs.writeFileSync(path.join(TMP, "list.txt"), Array.from({ length: 10 }, (_, i) => `file '${path.join(DIR, `public/vo/t2-${String(i + 2).padStart(2, "0")}.mp3`).replaceAll("\\", "/")}'`).join("\n"));
ff("-f", "concat", "-safe", "0", "-i", path.join(TMP, "list.txt"), "-ac", "1", "-ar", "44100", VOICE);
const master = db.prepare("SELECT a.object_key k FROM assets a JOIN beats b ON a.id=b.master_asset_id WHERE b.title=?").get(BEAT)?.k;
const masterFile = path.join(path.dirname(DB), "storage", ...String(master).split("/"));
const song = (i) => { const f = path.join(TMP, `song${i}.wav`); ff("-i", masterFile, "-af", `volume=${0.9 - i * 0.08}`, "-ar", "44100", f); return f; };

const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
const hideDev = (page) => page.on("load", () => page.addStyleTag({ content: "nextjs-portal, [data-nextjs-toast] { display: none !important; }" }).catch(() => {}));
const desktop = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, colorScheme: "dark" };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: "dark", isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36" };

async function signIn(ctx, email) {
  const r = await ctx.request.post(`${APP}/api/v1/auth/login`, { data: { email, password: "soundroot-demo" }, headers: { origin: APP } });
  if (!r.ok()) throw new Error(`sign in ${email}: ${r.status()} ${await r.text()}`);
}
const call = async (ctx, url, data) => {
  const r = await ctx.request.post(`${APP}${url}`, { data, headers: { origin: APP } });
  if (!r.ok()) throw new Error(`${url}: ${r.status()} ${await r.text()}`);
  return (await r.json()).data;
};

/** The dev server sometimes restarts mid-job, which leaves the job marked as running. Put such jobs back in the queue. */
const unstick = () => db.prepare("UPDATE jobs SET status='queued' WHERE status='running' AND run_after < ?").run(new Date(Date.now() - 15_000).toISOString());

/** A screenshot recorder for one tutorial. */
function recorder(dir) {
  const out = path.join(DIR, "public/tut", dir), shots = [];
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const box = async (loc) => { const b = await loc.boundingBox(); return b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  return {
    shots,
    /** `target` is what is about to be touched; its box is saved with the shot. `wait` 0 = now (for moving pictures). */
    async shot(page, id, target, wait = 350) {
      if (wait) await page.waitForTimeout(wait);
      const b = target ? await box(target) : null;
      await page.screenshot({ path: path.join(out, `${id}.jpg`), type: "jpeg", quality: 88 });
      shots.push({ id, target: b });
      console.log(dir, id, b ? "" : "(no target)");
    },
    async type(page, id, input, text, every = 3) {
      await input.click(); await input.press("Control+A");
      for (let i = 1; i <= text.length; i++) {
        await input.pressSequentially(text[i - 1]);
        if (i % every === 0 || i === text.length) await this.shot(page, `${id}-${String(i).padStart(2, "0")}`, input, 40);
      }
    },
    save(size) { fs.writeFileSync(path.join(DIR, `src/tutorials/${dir}-shots.json`), JSON.stringify({ ...size, shots }, null, 1)); },
  };
}
const centre = (loc) => loc.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
const top = (page) => page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
const quiet = (page) => page.waitForTimeout(4500); // let toasts go

const host = recorder("host"), enter = recorder("enter");

// ================ Producer: start the challenge
const hostCtx = await browser.newContext(desktop);
await signIn(hostCtx, "kofi.sound@soundroot.test");
const hp = await hostCtx.newPage(); hideDev(hp);
hp.on("dialog", (d) => d.accept());
await hp.goto(`${APP}/producer`);
const tab = hp.getByRole("tab", { name: "Challenges" });
await tab.waitFor(); await hp.waitForTimeout(1200);
await host.shot(hp, "studio", tab);
await tab.click();
const beatSel = hp.locator("label.label select").first();
await beatSel.waitFor(); await hp.waitForTimeout(500);
await host.shot(hp, "tab", beatSel);
await beatSel.selectOption({ label: BEAT });
const prize = hp.getByLabel("The winner gets");
await prize.waitFor();
await centre(prize);
await host.shot(hp, "chosen", beatSel);
await host.shot(hp, "prize", prize);
await prize.selectOption({ index: 1 });
await host.shot(hp, "prize-set", prize);
const extra = hp.getByLabel("Anything else they win?");
await host.shot(hp, "extra", extra);
await host.type(hp, "extra", extra, "a free two-hour studio session", 3);
const brief = hp.getByLabel("What are you looking for?");
await brief.evaluate((el) => { el.spellcheck = false; });
await centre(brief);
await host.shot(hp, "brief", brief);
await host.type(hp, "brief", brief, "Feel-good Afrobeats for the beach. Twi, Ga or English.", 5);
const days = hp.getByLabel("Days to enter"), vdays = hp.getByLabel("Days to vote"), go = hp.getByRole("button", { name: "Start challenge" });
await centre(days);
await host.shot(hp, "days", days);
await host.shot(hp, "vdays", vdays);
await host.shot(hp, "start", go);
await go.click();
await hp.waitForURL(/\/challenges\/[0-9a-f-]{36}$/);
const id = hp.url().split("/").at(-1);
const share = hp.getByRole("button", { name: "Share" }).first();
await share.waitFor(); await quiet(hp); await top(hp);
await host.shot(hp, "live", share);
await share.click();
await host.shot(hp, "shared", share, 500);

// ================ Artist: join on a phone
const pub = await browser.newContext(phone), pp = await pub.newPage(); hideDev(pp);
await pp.goto(`${APP}/challenges`);
const card = pp.getByRole("link", { name: new RegExp(`${BEAT} challenge`) }).first();
await card.waitFor(); await pp.waitForTimeout(1200);
await enter.shot(pp, "list", card);
await centre(card);
await enter.shot(pp, "list-card", card);
await card.click();
await pp.waitForURL(new RegExp(id));
const signin = pp.getByRole("link", { name: "Sign in to join" });
await signin.waitFor(); await pp.waitForTimeout(800); await top(pp);
await enter.shot(pp, "challenge", null);
await centre(signin);
await enter.shot(pp, "signin", signin);
await pub.close();

const artCtx = await browser.newContext(phone);
await signIn(artCtx, "ama@soundroot.test");
await artCtx.addInitScript(() => {
  // A simulated microphone: hears the headphones a little late (so the beeps check works) and then a voice.
  const real = AudioNode.prototype.connect, taps = new WeakMap();
  let F, out, extra, g;
  const init = () => {
    if (F) return;
    F = new AudioContext(); out = F.createMediaStreamDestination(); extra = F.createDelay(1); g = F.createGain();
    extra.delayTime.value = 0.08; g.gain.value = 0.25;
    real.call(real.call(extra, g), out);
  };
  AudioNode.prototype.connect = function (d, ...r) {
    if (F && d === this.context.destination && this.context instanceof AudioContext && this.context !== F) {
      let t = taps.get(this.context);
      if (!t) { t = this.context.createMediaStreamDestination(); taps.set(this.context, t); real.call(F.createMediaStreamSource(t.stream), extra); }
      real.call(this, t);
    }
    return real.call(this, d, ...r);
  };
  navigator.mediaDevices.getUserMedia = async () => { init(); await F.resume(); return out.stream.clone(); };
  window.__sing = async (b64, gain) => {
    g.gain.value = 0;
    window.__v?.stop();
    const b = await F.decodeAudioData(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer), s = F.createBufferSource(), v = F.createGain();
    s.buffer = b; s.loop = true; v.gain.value = gain; s.connect(v); real.call(v, out); s.start(0, 1); window.__v = s;
  };
});
const ap = await artCtx.newPage(); hideDev(ap);
ap.on("dialog", (d) => d.accept());
await ap.goto(`${APP}/challenges/${id}`);
const accept = ap.getByLabel("I accept this challenge licence."), join = ap.getByRole("button", { name: "Join and get the beat" });
await accept.waitFor(); await ap.waitForTimeout(800);
await centre(accept);
await enter.shot(ap, "terms", accept);
await accept.check();
await enter.shot(ap, "accepted", join);
await join.click();
const rec = ap.getByRole("link", { name: "Record here" });
await rec.waitFor(); await quiet(ap);
await centre(rec);
await enter.shot(ap, "joined", rec);
const dl = ap.getByRole("button", { name: "Download", exact: true });
await centre(dl);
await enter.shot(ap, "download", dl);
await centre(rec);
await rec.click();

// ---------------- Set up
const on = ap.getByRole("button", { name: "Turn on my microphone" });
await on.waitFor({ timeout: 60000 }); await ap.waitForTimeout(1000); await top(ap);
await enter.shot(ap, "setup", on);
await on.click();
const beeps = ap.getByRole("button", { name: "Play the beeps" });
await beeps.waitFor({ timeout: 60000 });
await ap.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent === "Play the beeps" && !b.disabled), null, { timeout: 60000 });
await centre(beeps);
await enter.shot(ap, "beeps", beeps);
await beeps.click();
await enter.shot(ap, "beeping", ap.getByText("Listening for the beeps"), 250);
for (let i = 0; i < 4 && !(await ap.getByText("Lined up.").waitFor({ timeout: 15000 }).then(() => true, () => false)); i++) await ap.getByRole("button", { name: "Try again" }).click(); // a busy computer can miss a beep
const lined = ap.locator(".notice.ok", { hasText: "Lined up." });
await centre(lined);
await enter.shot(ap, "lined", lined);
console.log(await lined.innerText());
const voice = fs.readFileSync(VOICE).toString("base64");
const meter = ap.locator(".rec-meter"), startRec = ap.getByRole("button", { name: "Start recording" });
await centre(meter);
await enter.shot(ap, "meter-00", meter);
await ap.evaluate(([v]) => window.__sing(v, 2), [voice]);
await ap.waitForTimeout(800);
for (let i = 1; i <= 8; i++) await enter.shot(ap, `meter-0${i}`, meter, 0);
await enter.shot(ap, "ready", startRec, 0);
await startRec.click();

// ---------------- Record three parts, one of them twice, and an ad-lib
const red = ap.locator(".rec-btn"), part = (n) => ap.locator(".rec-parts button").nth(n - 1);
const saved = async (n) => { await ap.waitForFunction((k) => document.querySelector(".rec-btn:not(.on):not(:disabled)") && document.body.innerText.includes(`Take ${k}`), n, { timeout: 60000 }); };
await red.waitFor(); await ap.waitForTimeout(900); await top(ap);
await enter.shot(ap, "parts", part(1));
await enter.shot(ap, "red", red);
await red.click();
for (let i = 1; i <= 24; i++) await enter.shot(ap, `rec-${String(i).padStart(2, "0")}`, red, 0);
await saved(1); await quiet(ap);
const takes = ap.getByText("Takes for part 1");
await enter.shot(ap, "take1", takes);
await red.click(); await ap.waitForTimeout(1500); await saved(2); await quiet(ap);
await centre(takes);
const use = ap.getByRole("button", { name: "Use this" });
await enter.shot(ap, "take2", use);
await use.click();
await enter.shot(ap, "used", use, 500);
const parts = await ap.locator(".rec-parts button").count();
for (let n = 2, k = 3; n <= parts; n++, k++) { await part(n).click(); await red.click(); await ap.waitForTimeout(1500); await saved(k); }
await quiet(ap);
const adlib = ap.getByRole("button", { name: "Ad-libs" });
await part(1).click(); await top(ap);
await enter.shot(ap, "adlib", adlib);
await adlib.click();
await enter.shot(ap, "adlib-on", red);
await red.click(); await ap.waitForTimeout(1500); await saved(parts + 2); await quiet(ap);
const mixBtn = ap.getByRole("button", { name: "Mix my song" });
await centre(mixBtn);
await enter.shot(ap, "to-mix", mixBtn);
await mixBtn.click();

// ---------------- Mix
const styles = ap.getByRole("radio");
const free = () => ap.waitForFunction(() => !document.querySelector(".rec-styles button:disabled"), null, { timeout: 90000 });
await styles.first().waitFor(); await free(); await top(ap);
await enter.shot(ap, "mix", styles.nth(1), 600);
for (const [i, n] of ["clean", "warm", "afro", "drill"].entries()) { if (i) { await styles.nth(i).click(); await free(); } await enter.shot(ap, `style-${n}`, styles.nth(i), 300); }
await styles.nth(2).click(); await free();
await ap.getByRole("button", { name: "Play my song" }).click(); await free();
await ap.waitForTimeout(2500);
await enter.shot(ap, "playing", styles.nth(2), 0);
const slider = (name) => ap.locator(".rec-slide", { hasText: name }).locator("input");
await centre(slider("Echo and reverb"));
await enter.shot(ap, "sliders", slider("Voice").first());
const set = (loc, v) => loc.evaluate((el, x) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, x); el.dispatchEvent(new Event("input", { bubbles: true })); }, String(v));
for (const [i, v] of [1, 2, 3].entries()) { await set(slider("Voice").first(), v); await enter.shot(ap, `voice-${i + 1}`, slider("Voice").first(), 60); }
for (const [i, v] of [1.2, 1.4, 1.6].entries()) { await set(slider("Echo and reverb"), v); await enter.shot(ap, `echo-${i + 1}`, slider("Echo and reverb"), 60); }
await ap.getByRole("button", { name: "Pause", exact: true }).first().click().catch(() => {});
const title = ap.getByLabel("Song title");
await centre(title);
await enter.shot(ap, "title", title);
await enter.type(ap, "title", title, "Labadi Love", 2);
const send = ap.getByRole("button", { name: "Enter the challenge" });
await ap.evaluate(() => document.activeElement?.blur());
await centre(send);
await enter.shot(ap, "send", send);
await send.click();
const prog = ap.locator("[role=status]", { hasText: "Keep this page open" });
await prog.waitFor();
for (let i = 1; i <= 14; i++) if (await prog.isVisible()) await enter.shot(ap, `sending-${String(i).padStart(2, "0")}`, null, 250);
await ap.waitForURL(new RegExp(`${id}$`), { timeout: 120000 });
const isIn = ap.getByText("Your song is in", { exact: true });
await isIn.waitFor({ timeout: 90000 }); await quiet(ap);
await centre(isIn);
await enter.shot(ap, "in", isIn);

// ================ The other artists
const others = [["jay@soundroot.test", "Sunset Money", "Jay Mensah"], ["kwesi@soundroot.test", "Ga Mashie Girl", "Kwesi Arthur-Boateng"], ["yaw@soundroot.test", "Shoreline", "Yaw Darko"], ["abena@soundroot.test", "Salt & Sun", "Abena Sarpong"]];
for (const [i, [email, name, artist]] of others.entries()) {
  const c = await browser.newContext(); await signIn(c, email);
  await call(c, `/api/v1/challenges/${id}`, { action: "join", acceptTerms: true });
  if (i === 3) { await c.close(); continue; } // joined, still writing
  const r = await c.request.post(`${APP}/api/v1/challenges/${id}/entry`, { headers: { origin: APP }, multipart: { title: name, artist, file: { name: "song.wav", mimeType: "audio/wav", buffer: fs.readFileSync(song(i)) } } });
  if (!r.ok()) throw new Error(await r.text());
  await c.close();
}
for (let i = 0; i < 60 && db.prepare("SELECT COUNT(*) n FROM challenge_entries WHERE stream_asset_id IS NOT NULL").get().n < 4; i++) { if (i > 10) unstick(); await new Promise((r) => setTimeout(r, 1000)); }
await hp.reload(); await share.waitFor(); await hp.waitForTimeout(1500); await top(hp);
await host.shot(hp, "progress", hp.getByText(/joined, .* entered so far/));
const list = hp.locator(".entry-row").first();
await centre(list);
await host.shot(hp, "songs", list);

// ================ Voting
const past = (col, status) => {
  db.prepare(`UPDATE challenges SET ${col}=? WHERE id=?`).run(new Date(Date.now() - 1000).toISOString(), id);
  return (async () => { for (let i = 0; i < 90; i++) { if (db.prepare("SELECT status FROM challenges WHERE id=?").get(id).status === status) return; await new Promise((r) => setTimeout(r, 1000)); } throw new Error(`never ${status}`); })();
};
await past("entries_close_at", "voting");
async function vote(rcd, options) {
  const c = await browser.newContext(options); await signIn(c, "efua@soundroot.test");
  const p = await c.newPage(); hideDev(p);
  await p.goto(`${APP}/challenges/${id}`);
  const first = p.getByRole("button", { name: "Get the first pair" });
  await first.waitFor(); await p.waitForTimeout(1000); await centre(first);
  await rcd.shot(p, "vote", first);
  await first.click();
  const a = p.getByRole("button", { name: /song A$/ }), b = p.getByRole("button", { name: /song B$/ });
  await a.waitFor(); await p.waitForTimeout(500); await centre(p.locator(".pair"));
  await rcd.shot(p, "pair", a);
  await a.click();
  await p.waitForTimeout(6000); await rcd.shot(p, "hear-a1", a, 0);
  await p.waitForTimeout(7000); await rcd.shot(p, "hear-a2", a, 0);
  await p.getByRole("button", { name: "Song A is better" }).waitFor({ timeout: 40000 });
  await rcd.shot(p, "hear-a3", b, 0);
  await b.click();
  await p.waitForTimeout(8000); await rcd.shot(p, "hear-b1", b, 0);
  const pick = p.getByRole("button", { name: "Song B is better" });
  await pick.waitFor({ timeout: 40000 });
  await rcd.shot(p, "choose", pick, 0);
  await pick.click();
  await p.getByText("Your pick").waitFor();
  await rcd.shot(p, "voted", p.locator(".pair-side.won"), 500);
  await c.close();
  db.prepare("DELETE FROM challenge_matchups WHERE challenge_id=?").run(id);
}
await vote(host, desktop);
await vote(enter, phone);

// Fans' votes: every pair, with Ama's song ahead.
const entries = db.prepare("SELECT id, title FROM challenge_entries WHERE challenge_id=?").all(id);
const strength = { "Labadi Love": 4, "Sunset Money": 3, "Ga Mashie Girl": 2, "Shoreline": 1 };
const voters = db.prepare("SELECT id FROM users WHERE email NOT LIKE 'kofi.sound%'").all();
const add = db.prepare("INSERT INTO challenge_matchups (id,challenge_id,voter_id,pair_key,entry_a,entry_b,winner_entry_id,served_at,voted_at) VALUES (?,?,?,?,?,?,?,?,?)");
for (const [v, u] of voters.entries()) for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
  const [x, y] = [entries[i], entries[j]], up = strength[x.title] > strength[y.title] ? x : y, t = new Date().toISOString();
  const won = (v * 7 + i * 3 + j) % 4 === 0 ? (up === x ? y : x) : up;
  add.run(crypto.randomUUID(), id, u.id, [x.id, y.id].sort().join(":"), x.id, y.id, won.id, t, t);
}
await hp.reload(); await share.waitFor(); await hp.waitForTimeout(1500); await top(hp);
await host.shot(hp, "voting", hp.getByText(/votes so far/));

// ================ The producer picks, the artist wins
await past("voting_close_at", "judging");
await hp.reload();
const picks = hp.getByRole("button", { name: "Pick winner" });
await picks.first().waitFor(); await hp.waitForTimeout(1200); await top(hp);
await host.shot(hp, "judge", hp.getByRole("heading", { name: "Pick your winner" }));
await centre(picks.nth(1));
await host.shot(hp, "pick", picks.first());
const rows = hp.locator(".entry-row");
await host.shot(hp, "rows", rows.first());
await picks.first().click();
const ended = hp.getByRole("heading", { name: "The winner has their licence" });
await ended.waitFor({ timeout: 30000 }); await quiet(hp); await top(hp);
await host.shot(hp, "finished", hp.locator(".ch-panel"));
const won = hp.locator(".entry-row.won");
await centre(won);
await host.shot(hp, "winner", won);

await ap.goto(`${APP}/challenges/${id}`);
const get = ap.getByRole("link", { name: "Get your licence" });
await get.waitFor(); await ap.waitForTimeout(1200); await top(ap);
await enter.shot(ap, "won-top", null);
await centre(get);
await enter.shot(ap, "won", get);
await get.click();
await ap.waitForURL(/\/orders\//); await ap.waitForTimeout(2500); await top(ap);
await enter.shot(ap, "licence", null);
await ap.goto(`${APP}/challenges`);
const practise = ap.getByRole("link", { name: "Try the recorder" });
await practise.waitFor(); await ap.waitForTimeout(1200);
await enter.shot(ap, "practise", practise);

await browser.close();
db.close();
host.save({ width: 1920, height: 1080 });
enter.save({ width: 390, height: 844 });
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`${host.shots.length} + ${enter.shots.length} shots saved`);
