// Browser smoke test against a deployed site: joins the TST26 event as a guest in a headless
// phone and laptop browser, then checks that every player tab renders instead of sticking on
// the loading skeleton. Usage: node scripts/ui-smoke.mjs [baseUrl] [eventCode] [teamName] [teamPassword]
import { chromium, devices } from "playwright";

const base = process.argv[2] ?? "https://scav-hunt-three.vercel.app";
const code = process.argv[3] ?? "TST26";
const teamName = process.argv[4] ?? "Red";
const teamPassword = process.argv[5] ?? "red-test";

const browser = await chromium.launch();
let failures = 0;

for (const [label, ctxOpts] of [
  ["phone (iPhone 13)", { ...devices["iPhone 13"] }],
  ["laptop (1366x768)", { viewport: { width: 1366, height: 768 } }],
]) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message.split("\n")[0]));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|404/.test(m.text())) errors.push("console: " + m.text().slice(0, 160));
  });
  const t0 = Date.now();
  try {
    await page.goto(`${base}/join?code=${code}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.getByRole("button", { name: /continue as guest/i }).click({ timeout: 30000 });
    await page.getByPlaceholder("Shown on your submissions").fill("UI Smoke", { timeout: 30000 });
    await page.getByRole("button", { name: teamName, exact: true }).click();
    await page.getByPlaceholder("From your team captain").fill(teamPassword);
    await page.getByRole("button", { name: /join team/i }).click();
    await page.waitForURL(/\/e\/[^/]+\/missions/, { timeout: 30000 });
    await page.getByText(/^Remaining \(\d+\)$/).waitFor({ timeout: 30000 });
    await dismissIntro(page);
    const missions = await page.locator("main ul li").count();
    console.log(`[${label}] join → missions ok in ${((Date.now() - t0) / 1000).toFixed(1)} s; ${missions} missions listed`);
    if (missions === 0) { failures++; console.log(`[${label}] FAIL: no missions rendered`); }

    const eventUrl = page.url().replace(/\/missions.*$/, "");
    for (const tab of ["feed", "leaderboard", "me"]) {
      await page.goto(`${eventUrl}/${tab}`, { waitUntil: "domcontentloaded", timeout: 60000 });
      // The loading skeleton must disappear; anything else counts as rendered.
      try {
        await page.getByText("Loading your hunt…").first().waitFor({ state: "detached", timeout: 30000 });
        console.log(`[${label}] ${tab.padEnd(11)} rendered`);
      } catch {
        failures++;
        console.log(`[${label}] ${tab.padEnd(11)} FAIL: still on loading skeleton after 30 s`);
      }
    }
    await page.goto(`${eventUrl}/missions`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.getByText(/^Remaining \(\d+\)$/).waitFor({ timeout: 30000 });
    await page.screenshot({ path: `scripts/ui-smoke-${label.split(" ")[0]}.png` });
  } catch (e) {
    failures++;
    console.log(`[${label}] FAIL:`, e.message.split("\n")[0]);
    await page.screenshot({ path: `scripts/ui-smoke-${label.split(" ")[0]}-fail.png` }).catch(() => {});
  }
  if (errors.length) console.log(`[${label}] browser errors:`, errors.slice(0, 5));
  await ctx.close();
}

await browser.close();

// Remove the "UI Smoke" guests this run created (only when the service key is available).
if (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL) {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: ev } = await admin.from("events").select("id").eq("join_code", code).maybeSingle();
  const { data: ps } = ev ? await admin.from("players").select("user_id").eq("event_id", ev.id).eq("is_guest", true).eq("display_name", "UI Smoke") : { data: [] };
  for (const p of ps ?? []) {
    await admin.from("players").delete().eq("event_id", ev.id).eq("user_id", p.user_id);
    await admin.auth.admin.deleteUser(p.user_id).catch(() => {});
  }
  console.log(`cleaned up ${ps?.length ?? 0} UI Smoke guest(s)`);
}
console.log(failures ? `\n${failures} failure(s)` : "\nAll UI smoke checks passed");
process.exit(failures ? 1 : 0);

/** First visit shows the welcome intro over the page once the data has loaded; dismiss it. */
async function dismissIntro(page) {
  const skip = page.getByRole("dialog", { name: "Welcome" }).getByRole("button", { name: "Skip" });
  if (await skip.waitFor({ timeout: 3000 }).then(() => true).catch(() => false)) {
    await skip.click();
    await skip.waitFor({ state: "detached", timeout: 5000 });
  }
}
