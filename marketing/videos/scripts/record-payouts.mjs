// Captures the "Set up your payout account" tutorial from the local app (npm run dev, Paystack TEST keys in .env.local).
// Drives Edge with Playwright, saves a screenshot for every step plus the exact box of the thing being clicked, so the
// video can animate the cursor, clicks and zooms over sharp stills.
//
//   node scripts/record-payouts.mjs            (from marketing/videos, with the app running on localhost:3000)
//
// It edits the LOCAL demo database only: clears the demo payout accounts and lets the demo studio owner (Efua) sell beats.
// The payout API is answered by this script (Paystack's test mode allows only 3 account lookups a day and returns real
// people's names), so the screens are the real app but every account shown is made up. No real name can end up in the video.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright-core";

const APP = "http://localhost:3000";
const ROOT = path.resolve(import.meta.dirname, "../../..");
const OUT = path.resolve(import.meta.dirname, "../public/tut/payouts");
const W = 1920, H = 1080;

// ---- Local demo data
const db = new DatabaseSync(path.join(ROOT, "data/soundroot.db"));
const uid = (email) => db.prepare("SELECT id FROM users WHERE email=?").get(email).id;
const kofi = uid("kofi.sound@soundroot.test"), efua = uid("efua@soundroot.test");
const efuaStudios = db.prepare("SELECT studio_id FROM memberships WHERE user_id=? AND role='owner'").all(efua).map((r) => r.studio_id);
const efuaStudio = db.prepare("SELECT id, name FROM studios WHERE id=?").get(efuaStudios[0]);
db.prepare(`DELETE FROM payout_accounts WHERE (owner_kind='user' AND owner_id IN (?,?)) OR (owner_kind='studio' AND owner_id IN (${efuaStudios.map(() => "?").join(",")}))`).run(kofi, efua, ...efuaStudios);
db.prepare("INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, 'beatmaker')").run(efua);
db.prepare("INSERT OR IGNORE INTO producer_profiles (id, user_id, display_name, slug, city, created_at) VALUES (?,?,?,?,?,?)")
  .run(crypto.randomUUID(), efua, "Efua Owusu", "efua-owusu", "Accra", new Date().toISOString());
db.close();

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const shots = [];
// Made-up payout accounts, as the app would return them after Paystack checked the name.
const accounts = {};
const BANK_NAMES = { MTN: "MTN MoMo", VOD: "Telecel Cash", ATL: "AirtelTigo Money" };

const browser = await chromium.launch({ channel: "msedge", headless: true });

async function session(email, fakeName, { studioId = null, studioName = "" } = {}) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, colorScheme: "dark" });
  const page = await ctx.newPage();
  // Stand in for the payout API's Paystack step (see the note at the top). Each person has their own made-up accounts.
  const mine = (accounts[email] ??= { user: null, studio: null });
  await page.route("**/api/v1/payouts/account**", async (route) => {
    const req = route.request();
    const isStudio = new URL(req.url()).searchParams.has("studioId");
    const json = (data) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
    if (req.method() === "POST") {
      const body = req.postDataJSON();
      await new Promise((r) => setTimeout(r, 900)); // the "Checking…" moment
      if (body.useStudioId) mine.user = { ...mine.studio, updatedAt: new Date().toISOString() };
      else {
        const a = { bankName: BANK_NAMES[body.bankCode] ?? body.bankCode, accountType: "mobile_money", last4: body.accountNumber.replace(/\D/g, "").slice(-4), accountName: fakeName, updatedAt: new Date().toISOString() };
        if (isStudio) mine.studio = a; else mine.user = a;
      }
      return json(isStudio ? mine.studio : mine.user);
    }
    const real = await (await route.fetch()).json();
    const studioAccounts = !isStudio && mine.studio && !mine.user
      ? [{ studioId: studioId ?? "demo", studioName, bankName: mine.studio.bankName, last4: mine.studio.last4, accountName: mine.studio.accountName }] : [];
    return json({ ...real, account: isStudio ? mine.studio : mine.user, studioAccounts });
  });
  const hideDev = () => page.addStyleTag({ content: "nextjs-portal, [data-nextjs-toast] { display: none !important; }" }).catch(() => {});
  page.on("load", hideDev);
  await page.goto(`${APP}/login`);
  await page.getByRole("button", { name: email === "efua@soundroot.test" ? "Studio owner" : "Producer", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  return { ctx, page, hideDev };
}

const settle = (page, ms = 600) => page.waitForTimeout(ms);
const box = async (loc) => {
  const b = await loc.boundingBox();
  return b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
};
/** Screenshot the viewport. `target` is the element about to be clicked or typed in (its box is saved with the shot). */
async function shot(page, id, target) {
  if (target) await target.scrollIntoViewIfNeeded();
  await settle(page, 250);
  const file = `${id}.jpg`;
  await page.screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 90 });
  shots.push({ id, file: `tut/payouts/${file}`, target: target ? await box(target) : null });
  console.log("shot", id);
}
/** Type into a field, saving a frame every few characters for the typing animation. */
async function typeFrames(page, id, input, text) {
  await input.click();
  for (let i = 1; i <= text.length; i++) {
    await input.pressSequentially(text[i - 1]);
    if (i % 2 === 0 || i === text.length) await shot(page, `${id}-${String(i).padStart(2, "0")}`, input);
  }
}

async function payoutForm(page, prefix, { network, number }) {
  const select = page.locator("select.input.select").first();
  await shot(page, `${prefix}-form`, select);
  await select.selectOption({ label: network });
  await settle(page, 300);
  const input = page.getByPlaceholder("e.g. 024 123 4567");
  await shot(page, `${prefix}-network`, input);
  await typeFrames(page, `${prefix}-type`, input, number);
  const save = page.getByRole("button", { name: "Save payout account" });
  await shot(page, `${prefix}-save`, save);
  await save.click();
  await page.getByRole("button", { name: "Change account" }).waitFor({ timeout: 30000 });
  await settle(page, 400);
  await shot(page, `${prefix}-saved`, page.locator(".notice.ok").first());
}

// ---- 1. Producer (Kofi Sound): Producer studio → Payouts → MTN MoMo → save
{
  const { ctx, page } = await session("kofi.sound@soundroot.test", "KOFI ASANTE");
  await page.goto(`${APP}/producer`);
  await page.getByRole("tab", { name: "Payouts" }).waitFor();
  await settle(page, 1200);
  const tab = page.getByRole("tab", { name: "Payouts" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "p-dashboard", tab);
  await tab.click();
  await settle(page, 800);
  await payoutForm(page, "p", { network: "MTN MoMo", number: "0241234567" });
  await ctx.close();
}

// ---- 2. Studio owner (Efua): Studio → Payments → Telecel Cash → save
{
  const { ctx, page } = await session("efua@soundroot.test", "EFUA OWUSU", { studioId: efuaStudio.id, studioName: efuaStudio.name });
  await page.goto(`${APP}/studio`);
  const tab = page.getByRole("tab", { name: "Payments" });
  await tab.waitFor();
  await settle(page, 1200);
  await shot(page, "s-dashboard", tab);
  await tab.click();
  await page.getByText("Where the studio gets paid").waitFor();
  await settle(page, 800);
  await payoutForm(page, "s", { network: "Telecel Cash", number: "0501983794" });

  // ---- 3. Same person sells beats too: Producer studio → Payouts → "Use my studio's account"
  await page.goto(`${APP}/producer`);
  const ptab = page.getByRole("tab", { name: "Payouts" });
  await ptab.waitFor();
  await settle(page, 1200);
  await shot(page, "b-dashboard", ptab);
  await ptab.click();
  const use = page.getByRole("button", { name: "Use my studio's account" });
  await use.waitFor();
  await settle(page, 600);
  await shot(page, "b-use", use);
  await use.click();
  await page.getByRole("button", { name: "Change account" }).waitFor({ timeout: 30000 });
  await settle(page, 400);
  await shot(page, "b-saved", page.locator(".notice.ok").first());
  await ctx.close();
}

await browser.close();
fs.writeFileSync(path.resolve(import.meta.dirname, "../src/tutorials/payouts-shots.json"), JSON.stringify({ width: W, height: H, shots }, null, 1));
console.log(`${shots.length} shots saved`);
