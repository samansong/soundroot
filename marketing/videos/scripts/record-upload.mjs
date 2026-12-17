// Captures the "Upload a beat and set your licence prices" tutorial from the local app (npm run dev on localhost:3000).
// Same approach as record-payouts.mjs: drive Edge with Playwright, save a screenshot per step plus the box of the thing
// being clicked, so the video can animate the cursor, clicks and zooms over sharp stills.
//
//   node scripts/record-upload.mjs            (from marketing/videos, with the app running on localhost:3000)
//
// It uses the demo producer (Kofi Sound) and the LOCAL demo database only: it removes any earlier copy of the tutorial
// beat, then uploads a demo WAV that is already in local storage and a marketing photo as the cover.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright-core";

const APP = "http://localhost:3000";
const ROOT = path.resolve(import.meta.dirname, "../../..");
const OUT = path.resolve(import.meta.dirname, "../public/tut/upload");
const W = 1920, H = 1080;
const TITLE = "Sunset in Osu";

// ---- Local demo data: remove an earlier run's beat so the catalog looks the same each time.
const db = new DatabaseSync(path.join(ROOT, "data/soundroot.db"));
db.exec("PRAGMA foreign_keys = OFF");
const old = db.prepare("SELECT id FROM beats WHERE title=?").all(TITLE).map((r) => r.id);
for (const id of old) {
  for (const t of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name)) {
    const cols = db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);
    if (t !== "beats" && cols.includes("beat_id")) db.prepare(`DELETE FROM ${t} WHERE beat_id=?`).run(id);
  }
  db.prepare("DELETE FROM beats WHERE id=?").run(id);
}
db.close();

// A demo master already in local storage, and a square-ish photo for the cover.
const masterDir = path.join(ROOT, "data/storage/master");
const wavSrc = fs.readdirSync(masterDir).flatMap((d) => fs.readdirSync(path.join(masterDir, d)).map((f) => path.join(masterDir, d, f))).find((f) => f.endsWith(".wav"));
const TMP = path.resolve(import.meta.dirname, "../out/tmp-upload");
fs.mkdirSync(TMP, { recursive: true });
const WAV = path.join(TMP, "Sunset in Osu.wav");
fs.copyFileSync(wavSrc, WAV);
// Stems ZIP (the Unlimited and Exclusive licences include trackouts, so publishing needs one).
const STEMS = path.join(TMP, "Sunset in Osu - stems.zip");
fs.rmSync(STEMS, { force: true });
execFileSync(path.join(process.env.SystemRoot ?? "C:/Windows", "System32/tar.exe"), ["-a", "-cf", path.basename(STEMS), "Sunset in Osu.wav"], { cwd: TMP });
const COVER = path.resolve(import.meta.dirname, "../public/img/rooftop.jpg");

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const shots = [];

const browser = await chromium.launch({ channel: "msedge", headless: true });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, colorScheme: "dark" });
const page = await ctx.newPage();
page.on("load", () => page.addStyleTag({ content: "nextjs-portal, [data-nextjs-toast] { display: none !important; }" }).catch(() => {}));
await page.goto(`${APP}/login`);
await page.getByRole("button", { name: "Producer", exact: true }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"));

const settle = (ms = 600) => page.waitForTimeout(ms);
const box = async (loc) => {
  const b = await loc.boundingBox();
  return b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
};
/** Screenshot the viewport. `target` is the element about to be clicked or typed in (its box is saved with the shot). */
async function shot(id, target, { scroll = true } = {}) {
  if (target && scroll) await target.scrollIntoViewIfNeeded();
  await settle(250);
  const file = `${id}.jpg`;
  await page.screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 90 });
  shots.push({ id, file: `tut/upload/${file}`, target: target ? await box(target) : null });
  console.log("shot", id);
}
/** Type into a field, saving a frame every `every` characters for the typing animation. */
async function typeFrames(id, input, text, every = 2) {
  await input.click();
  await input.press("Control+A"); // replace what is there (a cleared number field would show 0)
  for (let i = 1; i <= text.length; i++) {
    await input.pressSequentially(text[i - 1]);
    if (i % every === 0 || i === text.length) await shot(`${id}-${String(i).padStart(2, "0")}`, input);
  }
}
/** Put an element in the middle of the viewport, so zooms have room around it. */
const centre = (loc) => loc.evaluate((el) => el.scrollIntoView({ block: "center" }));

// ---- 1. Producer studio → Upload beat
await page.goto(`${APP}/producer`);
const uploadBtn = page.getByRole("button", { name: "Upload beat" });
await uploadBtn.waitFor();
await settle(1200);
await shot("dashboard", uploadBtn);
await uploadBtn.click();
await settle(600);

// ---- 2. Details
const title = page.getByLabel("Title");
await shot("details", title);
await typeFrames("title", title, TITLE);
const genre = page.locator("select.select").first();
await shot("genre", genre);
await genre.selectOption("Amapiano");
const mood = page.getByLabel("Mood");
await shot("genre-set", mood);
await mood.fill("Late night");
await page.getByLabel("BPM").fill("112");
await page.getByLabel("Key").fill("F minor");
await page.getByLabel("Description").fill("Warm log drums, soft keys and a rolling bassline. Made for sunset sessions.");
const saveDetails = page.getByRole("button", { name: "Save & continue" });
await shot("details-filled", saveDetails);
await saveDetails.click();

// ---- 3. Audio & cover art
const master = page.locator("label.dropzone").first();
await master.waitFor();
await settle(500);
await shot("audio", master);
await master.locator("input[type=file]").setInputFiles(WAV);
// Catch the upload bar, or the "Processing…" badge if the upload was too quick to see.
await page.locator(".progress").or(page.getByText("Processing…")).first().waitFor({ timeout: 10000 });
await shot("audio-progress", master);
await page.getByText("Audio ready").waitFor({ timeout: 60000 });
await settle(500);
const stems = page.locator("label.dropzone").nth(1);
await shot("stems", stems);
await stems.locator("input[type=file]").setInputFiles(STEMS);
await page.locator(".badge", { hasText: "Stems uploaded" }).waitFor({ timeout: 60000 });
await settle(500);
const coverBtn = page.getByRole("button", { name: "Upload cover", exact: true });
await shot("audio-ready", coverBtn);
await page.locator(".cover-field input[type=file]").setInputFiles(COVER);
await page.getByRole("button", { name: "Replace cover", exact: true }).waitFor({ timeout: 30000 });
await settle(800);
const toLicences = page.getByRole("button", { name: "Continue to licences" });
await shot("cover-done", toLicences);
await toLicences.click();

// ---- 4. Licences: prices, terms, exclusive open to offers
const basic = page.getByLabel("Basic lease price in GHS");
await basic.waitFor();
await settle(600);
await page.evaluate(() => window.scrollTo(0, 0));
await centre(basic);
await shot("licences", basic, { scroll: false });
await typeFrames("basic", basic, "200", 1);
const premium = page.getByLabel("Premium lease price in GHS");
await shot("premium", premium, { scroll: false });
await typeFrames("premium", premium, "450", 1);
const premiumTerms = page.locator(".tier-card").nth(2).getByRole("button", { name: /Edit terms/ });
await shot("premium-terms", premiumTerms, { scroll: false });
await premiumTerms.click();
await settle(500);
const editor = page.locator(".terms-editor").first();
await centre(editor);
await shot("terms-open", editor, { scroll: false });
const done = page.locator(".tier-card").nth(2).getByRole("button", { name: /Done/ });
await done.scrollIntoViewIfNeeded();
await done.click();
await settle(400);
const offers = page.getByRole("radio", { name: "Open to offers" });
await centre(offers);
await shot("exclusive", offers, { scroll: false });
await offers.click();
await settle(400);
const saveLic = page.getByRole("button", { name: "Save licences" });
await centre(saveLic);
await shot("exclusive-set", saveLic, { scroll: false });
await saveLic.click();

// ---- 5. Preview → Publish
const looks = page.getByRole("button", { name: "Looks good" });
await looks.waitFor();
await page.evaluate(() => window.scrollTo(0, 0));
await centre(looks);
await settle(1500); // waveform
await shot("preview", looks, { scroll: false });
await looks.click();
const declare = page.locator("label.check").filter({ hasText: "I declare" });
await declare.waitFor();
await settle(400);
await centre(declare);
await shot("declare", declare.locator("input"), { scroll: false });
await declare.locator("input").check();
const publish = page.getByRole("button", { name: "Publish", exact: true });
await shot("declared", publish, { scroll: false });
await publish.click();
const row = page.locator("tr").filter({ hasText: TITLE });
await row.waitFor({ timeout: 30000 });
await page.evaluate(() => window.scrollTo(0, 0));
await settle(1200);
await shot("published", row, { scroll: false });

// ---- 6. Licences tab: defaults for every new beat
const licTab = page.getByRole("tab", { name: "Licences" });
await shot("defaults-tab", licTab, { scroll: false });
await licTab.click();
await page.getByText("Your default licences").waitFor();
await settle(600);
await shot("defaults", page.locator(".card.flat").filter({ hasText: "Your default licences" }), { scroll: false });

await browser.close();
fs.rmSync(TMP, { recursive: true, force: true });
fs.writeFileSync(path.resolve(import.meta.dirname, "../src/tutorials/upload-shots.json"), JSON.stringify({ width: W, height: H, shots }, null, 1));
console.log(`${shots.length} shots saved`);
