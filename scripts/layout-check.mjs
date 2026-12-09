// Phone-width layout check against a STAGING project (never the live event): builds a throwaway
// event (code LAYT1) with long names, long unbroken words, covers and real photo submissions,
// signs a headless Android-sized browser in as a Clerk test host, and opens every player and
// host screen at 360, 390 and 412 px. A screen fails when it scrolls sideways, when the browser
// zooms out to fit it, or when the top bar doesn't span the screen. Screenshots go to
// scripts/layout-shots/.
// Usage: node --env-file=.env.local scripts/layout-check.mjs [baseUrl] [--keep] [--widths=360,412]
//   --keep  leave the LAYT1 event in place afterwards (to look at it by hand)
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import sharp from "sharp";
import { admin, clerk, clerkSupabase, clerkTestUser, guestClient, must, signInBrowser } from "./lib/staging.mjs";

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith("--")) ?? "http://localhost:3000";
const keep = args.includes("--keep");
const widths = (args.find((a) => a.startsWith("--widths="))?.slice(9) ?? "360,390,412").split(",").map(Number);

const EVENT = "00000000-0000-0000-0000-0000000000a1";
const CODE = "LAYT1";
const LONG = "Supercalifragilisticexpialidocious_and_one_more_unbroken_word_that_never_ends_0123456789";
const SHOTS = "scripts/layout-shots";

async function removeEvent() {
  const { data: files } = await admin.from("submissions").select("media_path, thumb_path").eq("event_id", EVENT);
  const paths = (files ?? []).flatMap((f) => [f.media_path, f.thumb_path]).filter(Boolean);
  if (paths.length) await admin.storage.from("submissions").remove(paths);
  const { data: guests } = await admin.from("players").select("user_id").eq("event_id", EVENT).eq("is_guest", true);
  await admin.from("events").delete().eq("id", EVENT);
  for (const g of guests ?? []) await admin.auth.admin.deleteUser(g.user_id).catch(() => {});
}

const jpeg = (w, h, background) => sharp({ create: { width: w, height: h, channels: 3, background } }).jpeg({ quality: 80 }).toBuffer();

async function seed(hostUserId) {
  await removeEvent();
  await must(
    admin.from("events").insert({
      id: EVENT,
      name: "Layout Check: A Very Long Hunt Name For Narrow Phones 2026",
      join_code: CODE,
      status: "live",
      created_by: "layout-check",
      ends_at: new Date(Date.now() + 2 * 3600e3).toISOString(),
      cover_url: `${base}/icon-512.png`,
    }),
    "create event",
  );
  await must(admin.from("event_hosts").upsert({ event_id: EVENT, user_id: hostUserId, role: "owner" }), "event host");
  await must(admin.from("app_hosts").upsert({ user_id: hostUserId }), "app host");

  // Teams go in through the real host function, as the signed-in host.
  const host = await clerkSupabase(hostUserId);
  const teamDefs = [
    { name: "Sir John Monash House of Engineers", colour: "#257de0", password: "alpha-pass" },
    { name: "Bradfield", colour: "#f47230", password: "bravo-pass" },
    { name: LONG.slice(0, 40), colour: "#00b894", password: "charlie-pass" },
  ];
  for (const t of teamDefs) {
    t.id = await must(host.client.rpc("create_team", { p_event_id: EVENT, p_name: t.name, p_colour: t.colour, p_password: t.password }), "create_team");
  }
  await host.revoke();

  const m = (title, description, type, points, extra = {}) => ({ event_id: EVENT, title, description, type, points, needs_approval: false, capture_only: false, cover_url: null, unlock_at_points: null, ...extra });
  const longText = "Get every single member of your house into one frame in front of the main engineering building entrance, with the sign clearly visible and everybody pulling their best structural-failure face. ";
  const missions = await must(
    admin
      .from("missions")
      .insert([
        m("Whole-house selfie in front of the main engineering building entrance sign", longText + longText, "photo", 100, { sort_order: 1 }),
        m("Human pyramid, three levels minimum, with a certified structural engineer on top", longText, "photo", 300, { sort_order: 2, needs_approval: true }),
        m("Describe your bridge design in one sentence", "Any answer counts. Hosts check it.", "text", 50, { sort_order: 3, needs_approval: true }),
        m("Team chant", "Film your team chant.", "video", 250, { sort_order: 4 }),
        m(LONG, `${LONG} ${LONG}`, "text", 500, { sort_order: 5 }),
        m("Something orange", "Photograph the most orange thing you can find.", "photo", 20, { sort_order: 6, cover_url: `${base}/icon-512.png`, capture_only: true }),
        m("Secret bonus round for the leading houses only", "Opens once your team has enough points.", "photo", 150, { sort_order: 7, unlock_at_points: 5000 }),
        m("Riddle", "What has keys but can't open locks?", "text", 75, { sort_order: 8 }),
      ])
      .select(),
    "missions",
  );
  const byOrder = (n) => missions.find((x) => x.sort_order === n);
  await must(admin.from("mission_answers").insert({ mission_id: byOrder(8).id, answers: ["piano", "a piano"] }), "answers");
  await must(
    admin.from("broadcasts").insert({
      event_id: EVENT,
      message: "Lunch is at 12:30 in the main hall. Bring your whole house, and hand any lost lanyards to the registration desk by the front doors.",
      created_by: hostUserId,
    }),
    "broadcast",
  );

  // The host also plays, on the first team, so the same browser can open the player screens.
  await must(
    admin.from("players").insert({ event_id: EVENT, user_id: hostUserId, team_id: teamDefs[0].id, display_name: "Layout Check Host, Quite A Long Name", is_guest: false }),
    "host player",
  );

  // One guest per team posts real submissions, through the same path a phone uses.
  const shapes = [
    [1600, 1200, { r: 30, g: 120, b: 220 }],
    [900, 1600, { r: 230, g: 110, b: 40 }],
    [1600, 900, { r: 20, g: 160, b: 120 }],
  ];
  for (const [i, t] of teamDefs.entries()) {
    const g = guestClient();
    const { data: auth, error } = await g.auth.signInAnonymously();
    if (error) throw new Error("guest sign-in: " + error.message);
    const joined = await must(g.rpc("join_team", { p_event_id: EVENT, p_team_id: t.id, p_password: t.password, p_display_name: i === 2 ? LONG.slice(0, 40) : `Guest ${i + 1} van der Longname-Smythe` }), "join_team");
    if (joined !== "joined") throw new Error("join_team returned " + joined);
    void auth;
    const photo = async (mission, [w, h, colour]) => {
      const id = randomUUID();
      const main = `events/${EVENT}/${t.id}/${id}.jpg`;
      const thumb = `events/${EVENT}/${t.id}/${id}_thumb.jpg`;
      const body = await jpeg(w, h, colour);
      await must(g.storage.from("submissions").upload(main, body, { contentType: "image/jpeg" }), "upload");
      await must(g.storage.from("submissions").upload(thumb, await jpeg(400, 400, colour), { contentType: "image/jpeg" }), "upload thumb");
      await must(g.from("submissions").insert({ event_id: EVENT, mission_id: mission.id, team_id: t.id, media_type: "photo", media_path: main, thumb_path: thumb, bytes: body.length }), "submission");
    };
    await photo(byOrder(1), shapes[i]); // every team: mission 1 is "done by all teams"
    if (i < 2) await photo(byOrder(2), shapes[i + 1]); // two teams waiting for review
    if (i === 0) await must(g.rpc("submit_text_answer", { p_mission_id: byOrder(3).id, p_answer: `A cable-stayed bridge ${LONG} with a very long explanation of why it will definitely not fall down this time.` }), "text answer");
    if (i === 2) await must(g.rpc("submit_text_answer", { p_mission_id: byOrder(8).id, p_answer: "piano" }), "riddle");
  }
  return { teamDefs, missions };
}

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
await seed(hostUserId);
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
