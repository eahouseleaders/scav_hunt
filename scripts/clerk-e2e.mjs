// Clerk-path check, for the host to run on their own machine: signs a headless browser in as YOUR OWN
// Clerk account (the non-guest "Victor" player of TEST2026) with a 10-minute Clerk sign-in token made
// from CLERK_SECRET_KEY, checks the feed photos render, uploads a photo, checks it renders, then deletes
// the test submission and revokes the browser session. Nothing is printed except pass/fail lines.
// Usage: node --env-file=.env.local scripts/clerk-e2e.mjs [baseUrl]
import { chromium, devices } from "playwright";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

const base = process.argv[2] ?? "https://scav-hunt-three.vercel.app";
const EVENT = "00000000-0000-0000-0000-000000000001";
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const clerk = (path, body) =>
  fetch(`https://api.clerk.com/v1${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

const { data: me } = await admin.from("players").select("user_id, team_id, display_name").eq("event_id", EVENT).eq("display_name", "Victor").eq("is_guest", false).single();
console.log("acting as Clerk player", me.display_name, me.user_id.slice(0, 12) + "…");

const tok = await clerk("/sign_in_tokens", { user_id: me.user_id, expires_in_seconds: 600 });
if (tok.status !== 200) { console.log("could not create sign-in token:", tok.status, JSON.stringify(tok.json).slice(0, 300)); process.exit(1); }

const jpeg = await sharp({ create: { width: 1000, height: 750, channels: 3, background: { r: 30, g: 120, b: 220 } } }).jpeg({ quality: 85 }).toBuffer();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"] });
const page = await ctx.newPage();
const net = [];
page.on("response", (r) => { if (r.url().includes("/storage/v1/") || (r.url().includes("supabase.co") && r.status() >= 400)) net.push(`${r.status()} ${r.request().method()} ${r.url().replace(/^https:\/\/[^/]+/, "").slice(0, 120)}`); });
page.on("console", (m) => { if (m.type() === "error" && !/clerk\.com|favicon/.test(m.text())) net.push("console: " + m.text().slice(0, 240)); });
let sessionId = null;
try {
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 30000 });
  const res = await page.evaluate(async (ticket) => {
    const r = await window.Clerk.client.signIn.create({ strategy: "ticket", ticket });
    if (r.status === "complete") await window.Clerk.setActive({ session: r.createdSessionId });
    return { status: r.status, session: r.createdSessionId };
  }, tok.json.token);
  sessionId = res.session;
  console.log("clerk sign-in:", res.status);

  await page.goto(`${base}/e/${EVENT}/feed`, { waitUntil: "domcontentloaded" });
  await page.getByText("Loading your hunt…").first().waitFor({ state: "detached", timeout: 30000 });
  console.log("feed rendered; url:", page.url());
  const imgs = page.locator("main img");
  const n = await imgs.count();
  console.log("images in feed:", n);
  if (n) {
    await page.waitForFunction(() => [...document.querySelectorAll("main img")].every((i) => i.complete), null, { timeout: 30000 }).catch(() => {});
    console.log("existing thumbs:", JSON.stringify(await imgs.evaluateAll((els) => els.map((i) => ({ w: i.naturalWidth, h: i.naturalHeight, ok: i.complete && i.naturalWidth > 0 })))));
  }
  const spinners = await page.locator("main .animate-spin").count();
  console.log("spinners still showing:", spinners);
  await page.screenshot({ path: "scripts/clerk-e2e-feed.png" });

  // Upload as the Clerk user.
  await page.goto(`${base}/e/${EVENT}/missions`, { waitUntil: "domcontentloaded" });
  await page.getByText(/^Remaining \(\d+\)$/).waitFor({ timeout: 30000 });
  const skip = page.getByRole("dialog", { name: "Welcome" }).getByRole("button", { name: "Skip" });
  if (await skip.waitFor({ timeout: 3000 }).then(() => true).catch(() => false)) { await skip.click(); await skip.waitFor({ state: "detached" }); }
  await page.getByRole("button", { name: /Something orange/ }).first().click();
  await page.getByRole("button", { name: /choose from gallery/i }).waitFor({ timeout: 15000 });
  const t0 = Date.now();
  await page.locator("input[type=file]:not([capture])").setInputFiles({ name: "blue.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await page.getByText(/^Completed \(\d+\)$/).filter({ hasText: /\([1-9]/ }).waitFor({ timeout: 60000 });
  console.log(`clerk upload + insert done in ${Date.now() - t0} ms`);

  await page.goto(`${base}/e/${EVENT}/feed`, { waitUntil: "domcontentloaded" });
  await page.getByText("Loading your hunt…").first().waitFor({ state: "detached", timeout: 30000 });
  const first = page.locator("main img").first();
  await first.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => { const i = document.querySelector("main img"); return i && i.complete; }, null, { timeout: 30000 });
  console.log("new thumb:", JSON.stringify(await first.evaluate((i) => ({ w: i.naturalWidth, h: i.naturalHeight }))));
  await first.click();
  await page.waitForTimeout(350);
  await page.waitForFunction(() => { const i = document.querySelector("div.fixed.inset-0 img"); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 });
  console.log("viewer full photo loaded");
  await page.screenshot({ path: "scripts/clerk-e2e-viewer.png" });
} catch (e) {
  console.log("FAILED:", e.message.split("\n")[0]);
  await page.screenshot({ path: "scripts/clerk-e2e-fail.png" }).catch(() => {});
}
console.log("network log:\n  " + (net.join("\n  ") || "(nothing notable)"));
await browser.close();

// Cleanup: test submission + files, and revoke the headless session.
const { data: mission } = await admin.from("missions").select("id").eq("event_id", EVENT).eq("title", "Something orange").single();
const { data: rows } = await admin.from("submissions").select("id, media_path, thumb_path").eq("mission_id", mission.id).eq("team_id", me.team_id);
for (const r of rows ?? []) {
  await admin.storage.from("submissions").remove([r.media_path, r.thumb_path].filter(Boolean));
  await admin.from("submissions").delete().eq("id", r.id);
}
console.log("cleaned up", rows?.length ?? 0, "submission(s)");
if (sessionId) console.log("revoke session:", (await clerk(`/sessions/${sessionId}/revoke`)).status);
