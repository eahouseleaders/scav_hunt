// Real browser photo upload against the live site, then a check that the photo renders in the feed
// and the viewer. Joins TEST2026 as a guest (team Red), uploads a generated JPEG to "Something orange",
// and removes the submission, its files and the player row afterwards (needs the service-role key).
// Usage: node --env-file=.env.local scripts/photo-e2e.mjs [baseUrl]
import { chromium, devices } from "playwright";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

const base = process.argv[2] ?? "https://scav-hunt-three.vercel.app";
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const EVENT = "00000000-0000-0000-0000-000000000001";

const jpeg = await sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 240, g: 120, b: 30 } } }).jpeg({ quality: 85 }).toBuffer();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"] });
const page = await ctx.newPage();
const net = [];
page.on("response", (r) => { if (r.url().includes("/storage/v1/")) net.push(`${r.status()} ${r.request().method()} ${r.url().replace(/^https:\/\/[^/]+/, "").slice(0, 110)}`); });
page.on("requestfailed", (r) => net.push(`FAILED ${r.request?.().method?.() ?? ""} ${r.url().slice(0, 110)} ${r.failure()?.errorText}`));
page.on("console", (m) => { if (m.type() === "error") net.push("console: " + m.text().slice(0, 200)); });

try {
  await page.goto(`${base}/join?code=TEST2026`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /continue as guest/i }).click();
  await page.getByPlaceholder("Shown on your submissions").fill("Photo E2E");
  await page.getByRole("button", { name: "Red", exact: true }).click();
  await page.getByPlaceholder("From your team captain").fill("red-test");
  await page.getByRole("button", { name: /join team/i }).click();
  await page.waitForURL(/\/missions/);
  await page.getByText(/^Remaining \(\d+\)$/).waitFor({ timeout: 30000 });
  await dismissIntro(page);

  await page.getByRole("button", { name: /Something orange/ }).first().click();
  await page.getByRole("button", { name: /choose from gallery/i }).waitFor({ timeout: 15000 });
  const t0 = Date.now();
  await page.locator('input[type=file]:not([capture])').setInputFiles({ name: "orange.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await page.getByText(/^Completed \(1\)$/).waitFor({ timeout: 60000 });
  console.log(`upload + insert done in ${Date.now() - t0} ms`);
  await page.screenshot({ path: "scripts/photo-e2e-after-upload.png" });

  await page.getByText(/^Completed \(1\)$/).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "scripts/photo-e2e-completed.png" });

  // Feed: the thumbnail must actually load (naturalWidth > 0), not sit on a spinner.
  await page.goto(page.url().replace(/\/missions.*$/, "/feed"), { waitUntil: "domcontentloaded" });
  await page.getByText("Loading your hunt…").first().waitFor({ state: "detached", timeout: 30000 });
  const img = page.locator("main img").first();
  await img.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => { const i = document.querySelector("main img"); return i && i.complete; }, null, { timeout: 30000 });
  const dims = await img.evaluate((i) => ({ w: i.naturalWidth, h: i.naturalHeight, src: i.src.replace(/^https:\/\/[^/]+/, "").slice(0, 90) }));
  console.log("feed thumbnail:", JSON.stringify(dims));
  await page.screenshot({ path: "scripts/photo-e2e-feed.png" });

  // Open the viewer: full photo must load too.
  await img.click();
  await page.waitForTimeout(300); // single-tap delay (double-tap detection)
  const viewerImg = page.locator("div.fixed.inset-0 img");
  await viewerImg.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => { const i = document.querySelector("div.fixed.inset-0 img"); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 });
  console.log("viewer full photo:", JSON.stringify(await viewerImg.evaluate((i) => ({ w: i.naturalWidth, h: i.naturalHeight }))));
  await page.screenshot({ path: "scripts/photo-e2e-viewer.png" });
} catch (e) {
  console.log("FAILED:", e.message.split("\n")[0]);
  await page.screenshot({ path: "scripts/photo-e2e-fail.png" }).catch(() => {});
}
console.log("storage/network log:\n  " + net.join("\n  "));
await browser.close();

// Cleanup: remove the test submission and its files.
const { data: rows } = await admin.from("submissions").select("id, media_path, thumb_path").eq("event_id", EVENT).in("mission_id", (await admin.from("missions").select("id").eq("event_id", EVENT).eq("title", "Something orange")).data.map((m) => m.id));
for (const r of rows ?? []) {
  await admin.storage.from("submissions").remove([r.media_path, r.thumb_path].filter(Boolean));
  await admin.from("submissions").delete().eq("id", r.id);
}
await admin.from("players").delete().eq("event_id", EVENT).eq("display_name", "Photo E2E");
console.log("cleaned up", rows?.length ?? 0, "submission(s)");

/** First visit shows the welcome intro over the page once the data has loaded; dismiss it. */
async function dismissIntro(page) {
  const skip = page.getByRole("dialog", { name: "Welcome" }).getByRole("button", { name: "Skip" });
  if (await skip.waitFor({ timeout: 3000 }).then(() => true).catch(() => false)) {
    await skip.click();
    await skip.waitFor({ state: "detached", timeout: 5000 });
  }
}
