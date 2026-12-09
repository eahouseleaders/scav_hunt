// Phone-width layout check against a STAGING project (never the live event): builds a throwaway
// event (code LAYT1) with long names, long unbroken words, covers and real photo submissions,
// signs a headless Android-sized browser in as a Clerk test host, and opens every player and
// host screen at 360, 390 and 412 px. A screen fails when it scrolls sideways, when the browser
// zooms out to fit it, or when the top bar doesn't span the screen. Screenshots go to
// scripts/layout-shots/.
// Usage: node --env-file=.env.local scripts/layout-check.mjs [baseUrl] [--keep] [--widths=360,412]
//   --keep  leave the LAYT1 event in place afterwards (to look at it by hand)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { clerk, clerkTestUser, signInBrowser } from "./lib/staging.mjs";
import { CODE, EVENT, removeEvent, seedEvent } from "./lib/layout-event.mjs";

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith("--")) ?? "http://localhost:3000";
const keep = args.includes("--keep");
const widths = (args.find((a) => a.startsWith("--widths="))?.slice(9) ?? "360,390,412").split(",").map(Number);

const SHOTS = "scripts/layout-shots";

/** Sideways-overflow report for the current page. */
function measure(page, width) {
  return page.evaluate((width) => {
    const vw = document.documentElement.clientWidth;
    const clipped = (el) => {
      // Inside a box that clips or scrolls sideways and itself fits: harmless.
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox !== "visible" && p.getBoundingClientRect().right <= vw + 1) return true;
      }
      return false;
    };
    const wide = new Set();
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest("nextjs-portal, [data-nextjs-toast], script, style")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > vw + 1 && !clipped(el)) wide.add(el);
    }
    const outer = [...wide].filter((el) => !wide.has(el.parentElement));
    const describe = (el) => `<${el.tagName.toLowerCase()} class="${String(el.className?.baseVal ?? el.className).slice(0, 70)}"> right=${Math.round(el.getBoundingClientRect().right)} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
    const header = document.querySelector("header");
    const hr = header?.getBoundingClientRect();
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: vw,
      innerWidth: window.innerWidth,
      zoomedOut: window.innerWidth > width + 1 || (window.visualViewport?.scale ?? 1) < 0.99,
      offenders: outer.slice(0, 6).map(describe),
      offenderCount: wide.size,
      headerFull: hr ? hr.left <= 0.5 && hr.right >= vw - 0.5 : null,
      bodyFont: parseFloat(getComputedStyle(document.body).fontSize),
    };
  }, width);
}

// ─────────────────────────────────────────────────────────────

mkdirSync(SHOTS, { recursive: true });
const hostUserId = await clerkTestUser("layout-check+clerk_test@example.com");
await seedEvent(hostUserId, base);
console.log(`seeded event ${CODE}; checking ${base} at ${widths.join(", ")} px\n`);

const playerReady = (page) => page.getByText("Loading your hunt…").first().waitFor({ state: "detached", timeout: 40000 });
const hostReady = (page) => page.getByRole("link", { name: "Upload test" }).waitFor({ timeout: 40000 });
const E = `/e/${EVENT}`;
const H = `/host/${EVENT}`;

/** [name, path, wait-until-ready, optional extra step, header must span the screen] */
const screens = [
  ["player-missions", `${E}/missions`, async (p) => { await p.getByText(/^Remaining \(\d+\)$/).waitFor({ timeout: 40000 }); }, null, true],
  ["player-missions-completed", `${E}/missions`, (p) => p.getByText(/^Completed \(\d+\)$/).waitFor({ timeout: 40000 }), (p) => p.getByText(/^Completed \(\d+\)$/).click(), true],
  ["player-mission-sheet", `${E}/missions`, (p) => p.getByText(/^Remaining \(\d+\)$/).waitFor({ timeout: 40000 }), (p) => p.locator("main ul li button").first().click(), true],
  ["player-feed", `${E}/feed`, playerReady, null, true],
  ["player-leaderboard", `${E}/leaderboard`, playerReady, null, true],
  ["player-me", `${E}/me`, playerReady, null, true],
  ["host-home", `/host`, (p) => p.getByText("Layout Check").first().waitFor({ timeout: 40000 }), null, true],
  ["host-settings", H, hostReady, null, true],
  ["host-missions", `${H}/missions`, hostReady, null, true],
  ["host-teams", `${H}/teams`, hostReady, null, true],
  ["host-review-queue", `${H}/review`, hostReady, (p) => p.getByText("waiting for review").waitFor({ timeout: 30000 }), true],
  ["host-review-grid", `${H}/review`, hostReady, (p) => p.getByRole("button", { name: "Grid" }).click(), true],
  ["host-review-all", `${H}/review`, hostReady, (p) => p.getByRole("button", { name: /^all \(/ }).click(), true],
  ["host-players", `${H}/players`, hostReady, null, true],
  ["host-reports", `${H}/reports`, hostReady, null, true],
  ["host-upload-test", `${H}/upload-test`, hostReady, null, true],
  ["host-screen", `${H}/screen`, (p) => p.waitForLoadState("networkidle", { timeout: 40000 }).catch(() => {}), null, false],
];

const browser = await chromium.launch();
let failures = 0;
const sessions = [];
const report = (width, name, m, needHeader) => {
  const problems = [];
  if (m.scrollWidth > m.clientWidth + 1) problems.push(`scrolls sideways (content ${m.scrollWidth}px in a ${m.clientWidth}px screen)`);
  if (m.zoomedOut) problems.push(`browser zoomed out to ${m.innerWidth}px`);
  if (needHeader && m.headerFull === false) problems.push("top bar doesn't span the screen");
  // The projector screen is built for a big display; on a phone it only has to stay inside the screen.
  if (m.offenderCount && !problems.length && name !== "host-screen") problems.push(`${m.offenderCount} element(s) past the right edge`);
  if (problems.length) failures++;
  console.log(`${problems.length ? "FAIL" : "ok  "}  ${String(width).padEnd(4)} ${name.padEnd(26)} ${problems.join("; ")}`);
  for (const o of problems.length ? m.offenders : []) console.log(`          ${o}`);
};

try {
  for (const width of widths) {
    const mobile = { viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" };

    // Signed out: the join screen.
    const anon = await browser.newContext(mobile);
    const jp = await anon.newPage();
    await jp.goto(`${base}/join?code=${CODE}`, { waitUntil: "domcontentloaded", timeout: 90000 });
    await jp.getByRole("button", { name: /continue as guest/i }).waitFor({ timeout: 40000 });
    report(width, "join", await measure(jp, width), false);
    await jp.screenshot({ path: `${SHOTS}/${width}-join.png` });
    await anon.close();

    const ctx = await browser.newContext(mobile);
    // The welcome intro covers the first visit; mark it as seen.
    await ctx.addInitScript((key) => localStorage.setItem(key, "1"), `scav:welcomed:${EVENT}`);
    const page = await ctx.newPage();
    sessions.push(await signInBrowser(page, base, hostUserId));
    for (const [name, path, ready, step, needHeader] of screens) {
      try {
        await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded", timeout: 90000 });
        await ready(page);
        if (step) await step(page);
        await page.waitForTimeout(600); // images and fonts settle
        report(width, name, await measure(page, width), needHeader);
        await page.screenshot({ path: `${SHOTS}/${width}-${name}.png`, fullPage: width === 390 });
        if (name === "player-feed") {
          // Safety net: even a stray 2000px-wide element must not make the page scroll or zoom out.
          await page.evaluate(() => {
            const d = document.createElement("div");
            d.style.cssText = "width:2000px;height:10px";
            document.querySelector("main").appendChild(d);
          });
          await page.waitForTimeout(200);
          const m = await measure(page, width);
          const held = m.scrollWidth <= m.clientWidth + 1 && !m.zoomedOut;
          if (!held) failures++;
          console.log(`${held ? "ok  " : "FAIL"}  ${String(width).padEnd(4)} ${"safety net (2000px box)".padEnd(26)} ${held ? "" : `page grew to ${m.scrollWidth}px`}`);
        }
      } catch (e) {
        failures++;
        console.log(`FAIL  ${String(width).padEnd(4)} ${name.padEnd(26)} ${e.message.split("\n")[0]}`);
        await page.screenshot({ path: `${SHOTS}/${width}-${name}-error.png` }).catch(() => {});
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  for (const s of sessions) await clerk("POST", `/sessions/${s}/revoke`);
  if (!keep) await removeEvent();
}
console.log(failures ? `\n${failures} screen(s) failed. Screenshots: ${SHOTS}/` : `\nAll screens fit. Screenshots: ${SHOTS}/`);
process.exit(failures ? 1 : 0);
