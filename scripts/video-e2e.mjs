// Video round trip on a deployed site: joins TST26 as a guest, submits a browser-made MP4 through
// "Record with your camera" (which on a phone opens the camera app) and another through "Choose a
// video", to a seeded and a temporary video mission; checks both land in the database. Cleans up its player, uploads and the temporary mission.
//   node --env-file=.env.local scripts/video-e2e.mjs [baseUrl]
// Needs Microsoft Edge (Playwright's "msedge" channel) and the service-role key for cleanup.
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";
const base = process.argv[2] ?? "https://www.ess26scavhunt.site";
const SCR = "C:/Users/victo/AppData/Local/Temp/claude/s/576488547689/scratchpad/";
let testUid = null;
const EV = "00000000-0000-0000-0000-000000000001";
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
async function cleanupPlayers() {
  const { data: ps } = await admin.from("players").select("user_id").eq("display_name", "Video Test");
  for (const p of ps ?? []) {
    const { data: subs } = await admin.from("submissions").select("id, media_path, thumb_path").eq("user_id", p.user_id);
    for (const s of subs ?? []) await admin.storage.from("submissions").remove([s.media_path, s.thumb_path].filter(Boolean));
    await admin.from("submissions").delete().eq("user_id", p.user_id);
    await admin.from("players").delete().eq("user_id", p.user_id);
    await admin.auth.admin.deleteUser(p.user_id).catch(() => {});
  }
  console.log("cleaned up", ps?.length ?? 0, "test player(s)");
  await admin.from("missions").delete().eq("title", "VIDEO-TEST upload");
}
process.on("uncaughtException", async (e) => { console.log("THREW:", e.message.split(String.fromCharCode(10)).slice(0,3).join(" | ")); await cleanupPlayers(); process.exit(1); });
const b = await chromium.launch({ channel: "msedge", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ["camera", "microphone"] });
const page = await ctx.newPage();
const log = [];
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) log.push(`console.${m.type()}: ${m.text().slice(0, 300)}`); });
page.on("pageerror", (e) => log.push("pageerror: " + e.message.slice(0, 300)));
page.on("response", (r) => { if (/storage|submissions/.test(r.url()) && r.status() >= 400) log.push(`HTTP ${r.status()} ${r.request().method()} ${r.url().slice(0, 140)}`); });
page.on("requestfailed", (r) => { if (/supabase/.test(r.url())) log.push(`FAILED ${r.url().slice(0, 140)} ${r.failure()?.errorText}`); });

await page.goto(`${base}/join?code=TST26`, { waitUntil: "load", timeout: 60000 });
await page.getByRole("button", { name: /continue as guest/i }).click({ timeout: 30000 });
await page.getByPlaceholder("Shown on your submissions").fill("Video Test");
await page.getByRole("button", { name: "Green", exact: true }).click();
await page.getByPlaceholder("From your team captain").fill("green-test");
await page.getByRole("button", { name: /join team/i }).click();
await page.waitForURL(/\/missions/, { timeout: 60000 });
testUid = (await admin.from("players").select("user_id").eq("display_name", "Video Test").order("joined_at", { ascending: false }).limit(1).single()).data.user_id;
const { data: ms } = await admin.from("missions").select("id,title").eq("event_id", EV);
const missionIds = Object.fromEntries(ms.map((m) => [m.title, m.id]));
const { data: tmp } = await admin.from("missions").insert({ event_id: EV, title: "VIDEO-TEST upload", description: "temp", type: "video", points: 1, sort_order: 0 }).select().single();
missionIds["VIDEO-TEST upload"] = tmp.id;
await page.reload({ waitUntil: "load" });
const skip = page.getByRole("dialog", { name: "Welcome" }).getByRole("button", { name: "Skip" });
if (await skip.waitFor({ timeout: 5000 }).then(() => true).catch(() => false)) await skip.click();

async function openMission(title) {
  await page.getByRole("button", { name: new RegExp(title) }).first().click();
  await page.getByRole("dialog").first().waitFor({ timeout: 10000 }).catch(() => {});
}
async function outcome(label, missionTitle) {
  const t0 = Date.now();
  let lastStage = "";
  for (;;) {
    const { data: subs } = await admin.from("submissions").select("id, media_type, media_path, bytes, duration_s, status, mission_id").eq("user_id", testUid);
    const hit = (subs ?? []).find((x) => x.mission_id === missionIds[missionTitle]);
    if (hit) { console.log(`[${label}] SUCCESS in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${hit.media_type} ${hit.media_path.split(".").pop()} ${hit.bytes} bytes, ${hit.duration_s} s, ${hit.status}`); return true; }
    const err = await page.locator(".border-l-4.bg-brand-50").first().innerText({ timeout: 500 }).catch(() => "");
    if (err) { console.log(`[${label}] ERROR shown: ${err}`); await page.screenshot({ path: SCR + `video-${label}.png` }); return false; }
    const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    const stage = body.match(/(Compressing video…|Uploading…|Saving…)\s*(\d+%)?/)?.[0] ?? "";
    if (stage !== lastStage) { console.log(`[${label}]   ${((Date.now() - t0) / 1000).toFixed(1)} s: ${stage || "(no progress bar)"}`); lastStage = stage; }
    if (Date.now() - t0 > 120000) { console.log(`[${label}] TIMEOUT at: ${stage}`); await page.screenshot({ path: SCR + `video-${label}.png` }); return false; }
    await page.waitForTimeout(1000);
  }
}

// 1. "Record with your camera": the phone's camera app returns a file; here a browser-made MP4 stands in for it.
console.log("webcodecs avc:", await page.evaluate(() => typeof VideoEncoder !== "undefined"));
const makeClip = (seconds) => page.evaluate(async (seconds) => {
  const c = document.createElement("canvas"); c.width = 640; c.height = 360; const g = c.getContext("2d");
  const s = c.captureStream(30); const mime = MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" : "video/webm";
  const r = new MediaRecorder(s, { mimeType: mime }); const parts = []; r.ondataavailable = (e) => parts.push(e.data);
  let f = 0; const iv = setInterval(() => { g.fillStyle = `hsl(${f++ * 6},80%,50%)`; g.fillRect(0, 0, 640, 360); g.fillStyle = "#fff"; g.font = "48px sans-serif"; g.fillText("frame " + f, 40, 180); }, 33);
  r.start(); await new Promise((res) => setTimeout(res, seconds * 1000)); r.stop(); await new Promise((res) => (r.onstop = res)); clearInterval(iv);
  const blob = new Blob(parts, { type: mime }); const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = ""; for (const x of buf) bin += String.fromCharCode(x); return { mime, data: btoa(bin) };
}, seconds);
const clipA = await makeClip(2);
const fileA = SCR + `clip-a.${clipA.mime.includes("mp4") ? "mp4" : "webm"}`;
writeFileSync(fileA, Buffer.from(clipA.data, "base64"));
await openMission("Team chant");
const chooserA = page.waitForEvent("filechooser", { timeout: 10000 });
await page.getByRole("button", { name: /Record with your camera/ }).click();
const fcA = await chooserA;
console.log("camera button opens a capture input:", await fcA.element().getAttribute("capture"));
await fcA.setFiles(fileA);
// Phones that can compress show the clip first; send it whole.
await page.getByRole("button", { name: "Send this video" }).click({ timeout: 15000 }).catch(() => {});
const rec = await outcome("record", "Team chant");
await page.screenshot({ path: SCR + "video-record-end.png" });

// 2. Choose a file (an existing video on the phone)
await page.goto(page.url().replace(/\/e\/([^/]+).*/, "/e/$1/missions"), { waitUntil: "load" });
const b64 = await makeClip(3);
const file = SCR + `clip.${b64.mime.includes("mp4") ? "mp4" : "webm"}`;
writeFileSync(file, Buffer.from(b64.data, "base64"));
console.log("generated clip:", b64.mime);
await openMission("VIDEO-TEST upload");
const chooser = page.waitForEvent("filechooser", { timeout: 10000 });
await page.getByRole("button", { name: /Choose a video/ }).click().catch((e) => console.log("no choose button:", e.message.split("\n")[0]));
try { await (await chooser).setFiles(file); await page.getByRole("button", { name: "Send this video" }).click({ timeout: 15000 }).catch(() => {}); await outcome("choose-file", "VIDEO-TEST upload"); } catch (e) { console.log("file chooser:", e.message.split("\n")[0]); }
await page.screenshot({ path: SCR + "video-file-end.png" });

console.log("\nlog:\n  " + (log.join("\n  ") || "(nothing)"));
await b.close();
await cleanupPlayers();
