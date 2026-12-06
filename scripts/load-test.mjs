#!/usr/bin/env node
/**
 * Load test: N fake players on T teams racing for the same missions,
 * uploading photos (and some videos) to a STAGING Supabase project.
 *
 * Uses the service-role key, so it exercises Storage + Postgres (including the
 * one-per-team-per-mission index), not Clerk or RLS. Run it against a staging
 * project, never the live event.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   node scripts/load-test.mjs --event <event_id> --players 100 --minutes 30
 *
 * Needs sample files: scripts/fixtures/photo.jpg (~300 KB) and video.mp4 (~4 MB).
 */
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith("--")) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : "true"]);
    return acc;
  }, []),
);
const EVENT = args.event;
const PLAYERS = Number(args.players ?? 100);
const MINUTES = Number(args.minutes ?? 30);
const VIDEO_SHARE = Number(args.videoShare ?? 0.25);
if (!EVENT) throw new Error("--event <event_id> is required");

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
const sb = createClient(url, key, { auth: { persistSession: false } });

const photo = await readFile(new URL("./fixtures/photo.jpg", import.meta.url));
const video = await readFile(new URL("./fixtures/video.mp4", import.meta.url)).catch(() => null);

const { data: teams } = await sb.from("teams").select("id,name").eq("event_id", EVENT);
const { data: missions } = await sb.from("missions").select("id,type,points").eq("event_id", EVENT).in("type", ["photo", "video"]);
if (!teams?.length || !missions?.length) throw new Error("Event needs teams and photo/video missions");

// Fake players (service role bypasses join_team).
const players = Array.from({ length: PLAYERS }, (_, i) => ({
  event_id: EVENT,
  user_id: `loadtest_${randomUUID()}`,
  team_id: teams[i % teams.length].id,
  display_name: `Load ${i + 1}`,
  is_guest: true,
}));
await sb.from("players").upsert(players);
console.log(`Seeded ${PLAYERS} players on ${teams.length} teams; ${missions.length} media missions; ${MINUTES} min`);

const stats = { ok: 0, taken: 0, failed: 0, bytes: 0, ms: [] };
const deadline = Date.now() + MINUTES * 60_000;

async function attempt(player) {
  const m = missions[Math.floor(Math.random() * missions.length)];
  const isVideo = m.type === "video" && video && Math.random() < VIDEO_SHARE + 0.5;
  if (m.type === "video" && !isVideo) return;
  const id = randomUUID();
  const ext = isVideo ? "mp4" : "jpg";
  const mainPath = `events/${EVENT}/${player.team_id}/${id}.${ext}`;
  const thumbPath = `events/${EVENT}/${player.team_id}/${id}_thumb.jpg`;
  const body = isVideo ? video : photo;
  const t0 = Date.now();
  try {
    const up1 = await sb.storage.from("submissions").upload(thumbPath, photo.subarray(0, 40_000), { contentType: "image/jpeg" });
    if (up1.error) throw up1.error;
    const up2 = await sb.storage.from("submissions").upload(mainPath, body, { contentType: isVideo ? "video/mp4" : "image/jpeg" });
    if (up2.error) throw up2.error;
    const { error } = await sb.from("submissions").insert({
      event_id: EVENT,
      mission_id: m.id,
      team_id: player.team_id,
      user_id: player.user_id,
      media_type: isVideo ? "video" : "photo",
      media_path: mainPath,
      thumb_path: thumbPath,
      duration_s: isVideo ? 18.5 : null,
      bytes: body.length,
    });
    if (error) {
      await sb.storage.from("submissions").remove([mainPath, thumbPath]);
      if (error.code === "23505") {
        stats.taken++;
        return;
      }
      throw error;
    }
    stats.ok++;
    stats.bytes += body.length + 40_000;
  } catch (err) {
    stats.failed++;
    console.error("fail:", err.message ?? err);
  } finally {
    stats.ms.push(Date.now() - t0);
  }
}

// Each player submits every ~90 s with jitter, like a real hunt.
await Promise.all(
  players.map(async (p) => {
    await sleep(Math.random() * 20_000);
    while (Date.now() < deadline) {
      await attempt(p);
      await sleep(60_000 + Math.random() * 60_000);
    }
  }),
);

stats.ms.sort((a, b) => a - b);
const p = (q) => stats.ms[Math.floor(stats.ms.length * q)] ?? 0;
console.log({
  ...stats,
  ms: undefined,
  uploadedMB: (stats.bytes / 1e6).toFixed(1),
  p50ms: p(0.5),
  p95ms: p(0.95),
  attempts: stats.ms.length,
});

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
