// Video trim check against a STAGING project, in headless Microsoft Edge (it has the H.264
// encoder that Playwright's own Chromium lacks): a guest picks a 26 s clip for a video mission,
// the trim step appears, the handles are moved to keep 0:04 to 0:18, and the saved video must
// be 14 s long. A 3 s clip must go through the "Send this video" path untrimmed.
// A headless browser has no camera app, so "Record with your camera" is only checked as far as
// "it opens a capture input"; test that on real phones.
// Usage: node --env-file=.env.local scripts/video-trim-check.mjs [baseUrl] [--keep]
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { admin, clerkTestUser } from "./lib/staging.mjs";
import { CODE, EVENT, removeEvent, seedEvent } from "./lib/layout-event.mjs";

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith("--")) ?? "http://localhost:3000";
const keep = args.includes("--keep");
const SHOTS = "scripts/layout-shots";
mkdirSync(SHOTS, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), "scav-trim-"));

let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};

const hostId = await clerkTestUser("layout-check+clerk_test@example.com");
const { teamDefs, missions } = await seedEvent(hostId, base);
const bravo = teamDefs[1];
const chant = missions.find((m) => m.title === "Team chant");
const { data: short } = await admin
  .from("missions")
  .insert({ event_id: EVENT, title: "Short clip", description: "A second video mission.", type: "video", points: 10, sort_order: 20 })
  .select()
  .single();
console.log(`seeded event ${CODE}; checking ${base}\n`);

const browser = await chromium.launch({ channel: "msedge" });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript((key) => localStorage.setItem(key, "1"), `scav:welcomed:${EVENT}`);
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message.slice(0, 200)));
page.on("console", (m) => m.type() === "error" && !/favicon|clerk/i.test(m.text()) && errors.push("console: " + m.text().slice(0, 200)));

/** Records a canvas animation in the page for `seconds` and saves it as a file. */
async function makeClip(seconds, name) {
  const clip = await page.evaluate(async (seconds) => {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 360;
    const g = c.getContext("2d");
    const mime = MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" : "video/webm";
    const r = new MediaRecorder(c.captureStream(30), { mimeType: mime });
    const parts = [];
    r.ondataavailable = (e) => parts.push(e.data);
    const t0 = performance.now();
    const iv = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      g.fillStyle = `hsl(${t * 18},80%,45%)`;
      g.fillRect(0, 0, 640, 360);
      g.fillStyle = "#fff";
      g.font = "64px sans-serif";
      g.fillText(`${t.toFixed(1)} s`, 40, 200);
    }, 33);
    r.start();
    await new Promise((res) => setTimeout(res, seconds * 1000));
    r.stop();
    await new Promise((res) => (r.onstop = res));
    clearInterval(iv);
    const buf = new Uint8Array(await new Blob(parts, { type: mime }).arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { mime, data: btoa(bin) };
  }, seconds);
  const path = join(tmp, `${name}.${clip.mime.includes("mp4") ? "mp4" : "webm"}`);
  writeFileSync(path, Buffer.from(clip.data, "base64"));
  return path;
}

/** Waits for this team's submission to a mission; returns the row, or null with the on-screen error logged. */
async function saved(mission, label) {
  const t0 = Date.now();
  for (;;) {
    const { data } = await admin.from("submissions").select("*").eq("mission_id", mission.id).eq("team_id", bravo.id).maybeSingle();
    if (data) return data;
    const err = await page.locator(".border-l-4.bg-brand-50").first().innerText({ timeout: 300 }).catch(() => "");
    if (err) return console.log(`      [${label}] error shown: ${err}`), null;
    if (Date.now() - t0 > 150000) return console.log(`      [${label}] timed out`), null;
    await page.waitForTimeout(1000);
  }
}

/** The real length of a stored video, read by the browser. */
async function storedDuration(path) {
  const { data } = await admin.storage.from("submissions").createSignedUrl(path, 120);
  return page.evaluate(
    (src) =>
      new Promise((resolve) => {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.onloadedmetadata = () => resolve(v.duration);
        v.onerror = () => resolve(NaN);
        v.src = src;
      }),
    data.signedUrl,
  );
}

async function pick(missionTitle, file, button = /Choose a video/) {
  await page.goto(page.url().replace(/\/e\/([^/]+).*/, "/e/$1/missions"), { waitUntil: "domcontentloaded" });
  await page.getByText(/^Remaining \(\d+\)$/).waitFor({ timeout: 40000 });
  await page.getByRole("button", { name: new RegExp(missionTitle) }).first().click();
  const chooser = page.waitForEvent("filechooser", { timeout: 15000 });
  await page.getByRole("button", { name: button }).click();
  const fc = await chooser;
  const capture = await fc.element().getAttribute("capture");
  await fc.setFiles(file);
  return capture;
}
const readout = () => page.locator("p[aria-live=polite]").innerText().then((t) => t.replace(/\s+/g, " ").trim());

try {
  await page.goto(`${base}/join?code=${CODE}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /continue as guest/i }).click({ timeout: 40000 });
  await page.getByPlaceholder("Shown on your submissions").fill("Trim Tester", { timeout: 30000 });
  await page.getByRole("button", { name: bravo.name, exact: true }).click();
  await page.getByPlaceholder("From your team captain").fill(bravo.password);
  await page.getByRole("button", { name: /join team/i }).click();
  await page.waitForURL(/\/missions/, { timeout: 40000 });
  const canEncode = await page.evaluate(() => typeof VideoEncoder !== "undefined");
  console.log("browser can encode video (WebCodecs):", canEncode);

  console.log("recording a 26 s test clip (takes 26 s)…");
  const longClip = await makeClip(26, "long");
  const shortClip = await makeClip(3, "short");

  // ── Long clip: the trim step is forced ─────────────────────────────
  await pick("Team chant", longClip);
  await page.getByText(/Pick the 20 seconds to keep/).waitFor({ timeout: 30000 });
  check("a clip over 20 s opens the trim step instead of being refused", true);
  check("the window starts as the first 20 s", (await readout()) === "0:00 – 0:20 (20 s)", await readout());
  check("there is no way to send the whole long clip", (await page.getByRole("button", { name: "Send this video" }).count()) === 0);
  const start = page.getByRole("slider", { name: "Start" });
  const end = page.getByRole("slider", { name: "End" });
  await end.fill("26"); // the far end of the clip
  {
    const r = await readout();
    check("dragging the end past the limit moves the start with it", r.endsWith("(20 s)") && !r.startsWith("0:00"), r);
  }
  await start.fill("0");
  check("dragging the start past the limit moves the end with it", (await readout()) === "0:00 – 0:20 (20 s)", await readout());
  await start.fill("5");
  await end.fill("5.2");
  check("the window can't shrink below 1 s", (await readout()) === "0:04 – 0:05 (1 s)", await readout());
  await start.fill("4");
  await end.fill("18");
  check("a shorter window can be chosen", (await readout()) === "0:04 – 0:18 (14 s)", await readout());
  await page.getByRole("button", { name: "Play selection" }).click();
  await page.waitForTimeout(1500);
  const at = await page.locator("video").evaluate((v) => v.currentTime);
  check("Play selection starts from the start handle", at >= 4 && at < 9, `playhead at ${at.toFixed(1)} s`);
  await page.locator("video").evaluate((v) => v.pause());
  await page.screenshot({ path: `${SHOTS}/tools-video-trim.png`, fullPage: false });
  await page.getByRole("button", { name: "Use this clip" }).click();
  const longRow = await saved(chant, "long clip");
  check("the trimmed clip uploads and is saved", !!longRow, longRow ? `${longRow.media_path.split(".").pop()}, ${longRow.bytes} bytes` : "");
  if (longRow) {
    check("saved length is the chosen 14 s", Math.abs(Number(longRow.duration_s) - 14) <= 0.2, `duration_s = ${longRow.duration_s}`);
    const real = await storedDuration(longRow.media_path);
    check("the stored video file really is about 14 s", Math.abs(real - 14) <= 0.7, `file plays for ${real.toFixed(2)} s`);
  }

  // ── Short clip: sent whole, trimming optional ──────────────────────
  const capture = await pick("Short clip", shortClip, /Record with your camera/);
  check("Record with your camera opens the phone's camera (a capture input)", capture === "environment", String(capture));
  await page.getByText("Check your video, then send it.").waitFor({ timeout: 30000 });
  check("a clip under 20 s offers Send this video and an optional Trim", (await page.getByRole("button", { name: "Send this video" }).count()) === 1 && (await page.getByRole("button", { name: "Trim", exact: true }).count()) === 1);
  await page.screenshot({ path: `${SHOTS}/tools-video-short.png`, fullPage: false });
  await page.getByRole("button", { name: "Trim", exact: true }).click();
  check("Trim on a short clip starts with the whole clip selected", /^0:00 – 0:03 \(/.test(await readout()), await readout());
  await page.getByRole("button", { name: "Choose another video" }).click();
  check("Choose another video goes back to the two buttons", (await page.getByRole("button", { name: /Record with your camera/ }).count()) === 1);
  const chooser = page.waitForEvent("filechooser", { timeout: 15000 });
  await page.getByRole("button", { name: /Choose a video/ }).click();
  await (await chooser).setFiles(shortClip);
  await page.getByRole("button", { name: "Send this video" }).click({ timeout: 30000 });
  const shortRow = await saved(short, "short clip");
  check("the short clip uploads whole", !!shortRow && Math.abs(Number(shortRow.duration_s) - 3) <= 0.6, shortRow ? `duration_s = ${shortRow.duration_s}` : "");
} catch (e) {
  failures++;
  console.log("FAIL  stopped early:", e.message.split("\n")[0]);
  await page.screenshot({ path: `${SHOTS}/tools-video-error.png` }).catch(() => {});
} finally {
  if (errors.length) console.log("browser errors:\n  " + errors.slice(0, 6).join("\n  "));
  await browser.close();
  if (!keep) await removeEvent();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll video trim checks passed");
process.exit(failures ? 1 : 0);
