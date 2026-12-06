#!/usr/bin/env node
/**
 * Online test suite against the real Supabase project. Exercises the guest
 * path end to end (auth, join, RLS, text answers, storage policies, likes,
 * comments, unlocks, Realtime) and cleans up after itself.
 *
 *   node --env-file=.env.local scripts/online-tests.mjs
 *
 * Needs: Anonymous sign-ins enabled; the seed event TEST2026 present.
 * Uses the service-role key only for setup/cleanup, never for the assertions.
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !ANON || !SERVICE) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY");

const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });
const results = [];
const cleanup = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
}
const guest = () => createClient(URL, ANON, { auth: { persistSession: false } });
const JPEG = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==", "base64");

try {
  // ── setup ──────────────────────────────────────────────────────────
  const { data: ev } = await admin.from("events").select("*").eq("join_code", "TEST2026").single();
  if (!ev) throw new Error("Seed event TEST2026 missing: run supabase/seed.sql");
  const { data: teams } = await admin.from("teams").select("id,name").eq("event_id", ev.id).order("name");
  const red = teams.find((t) => t.name === "Red"), blue = teams.find((t) => t.name === "Blue");
  const { data: missions } = await admin.from("missions").select("*").eq("event_id", ev.id);
  const riddle = missions.find((m) => m.title === "Riddle");
  const photoMission = missions.find((m) => m.type === "photo" && !m.needs_approval);
  await admin.from("events").update({ status: "live", starts_at: null, ends_at: null }).eq("id", ev.id);

  // A gated mission for the unlock test
  const { data: gated } = await admin.from("missions").insert({
    event_id: ev.id, title: "ONLINE-TEST gated", description: "", type: "text", points: 10,
    unlock_after_mission_id: riddle.id, sort_order: 999,
  }).select().single();
  await admin.from("mission_answers").insert({ mission_id: gated.id, answers: ["open"] });
  cleanup.push(() => admin.from("missions").delete().eq("id", gated.id));

  // ── 1. guest auth ───────────────────────────────────────────────────
  const A = guest(), B = guest();
  const a = await A.auth.signInAnonymously();
  const b = await B.auth.signInAnonymously();
  check("guest anonymous sign-in", !a.error && !b.error, a.error?.message);
  if (a.error) throw a.error;
  const uidA = a.data.user.id, uidB = b.data.user.id;
  cleanup.push(async () => {
    for (const uid of [uidA, uidB]) {
      await admin.from("submissions").delete().eq("user_id", uid);
      await admin.from("players").delete().eq("user_id", uid);
      await admin.auth.admin.deleteUser(uid).catch(() => {});
    }
  });

  // ── 2. event lookup & join ──────────────────────────────────────────
  const found = await A.rpc("find_event_by_code", { p_code: " test2026 " });
  check("find_event_by_code (case/space tolerant, no hashes leaked)", found.data?.id === ev.id && !JSON.stringify(found.data).includes("hash"));
  check("events table hidden before joining", (await A.from("events").select("id")).data?.length === 0);
  const wrong = await A.rpc("join_team", { p_event_id: ev.id, p_team_id: red.id, p_password: "nope", p_display_name: "Test A" });
  check("join_team rejects wrong password", wrong.data === "wrong_password", String(wrong.data ?? wrong.error?.message));
  const okA = await A.rpc("join_team", { p_event_id: ev.id, p_team_id: red.id, p_password: "red-test", p_display_name: "Test A" });
  const okB = await B.rpc("join_team", { p_event_id: ev.id, p_team_id: blue.id, p_password: "blue-test", p_display_name: "Test B" });
  check("join_team accepts right password (A→Red, B→Blue)", okA.data === "joined" && okB.data === "joined", okA.error?.message || okB.error?.message);

  // ── 3. RLS ──────────────────────────────────────────────────────────
  check("player sees own event only", (await A.from("events").select("id")).data?.length === 1);
  check("player sees missions", ((await A.from("missions").select("id")).data?.length ?? 0) >= 10);
  check("password_hash column blocked", !!(await A.from("teams").select("password_hash")).error);
  check("mission_answers hidden", ((await A.from("mission_answers").select("*")).data?.length ?? 0) === 0);
  check("cannot insert into players directly", !!(await A.from("players").insert({ event_id: ev.id, user_id: "x", team_id: red.id, display_name: "x" })).error);
  const forge = await A.from("submissions").insert({ event_id: ev.id, mission_id: photoMission.id, team_id: red.id, media_type: "photo", media_path: "x", thumb_path: "y", status: "approved", points_awarded: 9999 });
  check("cannot forge points on a submission", !!forge.error);
  const otherTeam = await A.from("submissions").insert({ event_id: ev.id, mission_id: photoMission.id, team_id: blue.id, media_type: "photo", media_path: "x", thumb_path: "y" });
  check("cannot submit for another team", !!otherTeam.error);

  // ── 3b. the exact queries the player app runs on load ───────────────
  // (A single failing one leaves the app stuck on its loading screen.)
  const appQueries = {
    events: A.from("events").select("*").eq("id", ev.id),
    players: A.from("players").select("*").eq("event_id", ev.id),
    teams: A.from("teams").select("id, event_id, name, colour, created_at").eq("event_id", ev.id).order("name"),
    missions: A.from("missions").select("*").eq("event_id", ev.id).order("sort_order"),
    submissions: A.from("submissions").select("*").eq("event_id", ev.id).order("created_at", { ascending: false }).limit(1000),
    leaderboard: A.from("leaderboard").select("*").eq("event_id", ev.id).order("total", { ascending: false }),
    broadcasts: A.from("broadcasts").select("*").eq("event_id", ev.id),
    likes: A.from("likes").select("*").eq("event_id", ev.id),
    comments: A.from("comments").select("*").eq("event_id", ev.id),
  };
  for (const [name, q] of Object.entries(appQueries)) {
    const r = await q;
    check(`app load query: ${name}`, !r.error, r.error?.message);
  }

  // ── 4. text answers + unlock ────────────────────────────────────────
  check("locked mission rejects answers", /locked/i.test((await A.rpc("submit_text_answer", { p_mission_id: gated.id, p_answer: "open" })).error?.message ?? ""));
  check("wrong text answer", (await A.rpc("submit_text_answer", { p_mission_id: riddle.id, p_answer: "zzz" })).data === "wrong");
  check("right text answer (normalised)", (await A.rpc("submit_text_answer", { p_mission_id: riddle.id, p_answer: "  A PIANO " })).data === "correct");
  check("same mission again → already_completed", (await A.rpc("submit_text_answer", { p_mission_id: riddle.id, p_answer: "piano" })).data === "already_completed");
  check("mission unlocked after prerequisite", (await A.rpc("submit_text_answer", { p_mission_id: gated.id, p_answer: "open" })).data === "correct");
  const lb = await A.from("leaderboard").select("name,total");
  check("leaderboard shows Red with points", lb.data?.find((r) => r.name === "Red")?.total === riddle.points + 10, JSON.stringify(lb.data));
  check("B (Blue) sees Red's submission in feed", ((await B.from("submissions").select("id").eq("team_id", red.id)).data?.length ?? 0) >= 1);

  // ── 5. storage policies ─────────────────────────────────────────────
  const id = randomUUID();
  const own = `events/${ev.id}/${red.id}/${id}.jpg`;
  const foreign = `events/${ev.id}/${blue.id}/${id}.jpg`;
  const up1 = await A.storage.from("submissions").upload(own, JPEG, { contentType: "image/jpeg" });
  check("upload to own team folder", !up1.error, up1.error?.message);
  cleanup.push(() => admin.storage.from("submissions").remove([own]));
  const up2 = await A.storage.from("submissions").upload(foreign, JPEG, { contentType: "image/jpeg" });
  check("upload to another team's folder blocked", !!up2.error);
  const bad = await A.storage.from("submissions").upload(`events/${ev.id}/${red.id}/${id}.txt`, Buffer.from("hi"), { contentType: "text/plain" });
  check("non-media MIME blocked by bucket", !!bad.error);
  const signed = await B.storage.from("submissions").createSignedUrl(own, 60);
  check("other player can get a signed URL for event media", !!signed.data?.signedUrl, signed.error?.message);
  // The app batch-signs thumbnails (createSignedUrls) and loads them with a plain GET.
  const batch = await B.storage.from("submissions").createSignedUrls([own], 60);
  const batchUrl = batch.data?.find((r) => r.path === own)?.signedUrl;
  check("batch signing returns a URL keyed by path", !!batchUrl, batch.error?.message ?? JSON.stringify(batch.data));
  if (batchUrl) {
    const img = await fetch(batchUrl);
    check("signed URL serves the image without auth", img.ok && (img.headers.get("content-type") ?? "").startsWith("image/jpeg"), `${img.status} ${img.headers.get("content-type")}`);
  }
  const anonSign = await guest().storage.from("submissions").createSignedUrls([own], 60);
  check("no session cannot sign event media (what Clerk players hit when a query fired early)", !anonSign.data?.some((r) => r.signedUrl), JSON.stringify(anonSign.data ?? anonSign.error?.message).slice(0, 120));
  const sub = await A.from("submissions").insert({ event_id: ev.id, mission_id: photoMission.id, team_id: red.id, media_type: "photo", media_path: own, thumb_path: own, bytes: JPEG.length }).select().single();
  check("photo submission row inserted (auto-approved, points set)", sub.data?.status === "approved" && sub.data?.points_awarded === photoMission.points, sub.error?.message);
  const dup = await A.from("submissions").insert({ event_id: ev.id, mission_id: photoMission.id, team_id: red.id, media_type: "photo", media_path: own, thumb_path: own });
  check("second submission for same mission → unique violation 23505", dup.error?.code === "23505", dup.error?.code);

  // ── 6. likes + comments ─────────────────────────────────────────────
  if (sub.data) {
    const like = await B.from("likes").insert({ submission_id: sub.data.id, event_id: ev.id });
    check("B can like A's post", !like.error, like.error?.message);
    const unlikeOther = await A.from("likes").delete().eq("submission_id", sub.data.id).eq("user_id", uidB).select();
    check("A cannot remove B's like", (unlikeOther.data?.length ?? 0) === 0);
    const cm = await B.from("comments").insert({ submission_id: sub.data.id, event_id: ev.id, body: "nice!" }).select().single();
    check("B can comment", !cm.error, cm.error?.message);
    check("A sees the comment", ((await A.from("comments").select("id").eq("submission_id", sub.data.id)).data?.length ?? 0) === 1);
  }

  // ── 7. realtime ─────────────────────────────────────────────────────
  const token = (await B.auth.getSession()).data.session.access_token;
  B.realtime.setAuth(token);
  const got = new Promise((resolve) => {
    B.channel("test:" + ev.id).on("postgres_changes", { event: "INSERT", schema: "public", table: "broadcasts", filter: `event_id=eq.${ev.id}` }, (p) => resolve(p.new)).subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        // SUBSCRIBED fires slightly before the server registers the change listener; let it settle.
        await new Promise((r) => setTimeout(r, 1500));
        await admin.from("broadcasts").insert({ event_id: ev.id, message: "ONLINE-TEST ping", created_by: "test" });
      }
    });
    setTimeout(() => resolve(null), 10000);
  });
  const row = await got;
  check("Realtime delivers a broadcast insert to a player within 10 s", row?.message === "ONLINE-TEST ping");
  cleanup.push(() => admin.from("broadcasts").delete().eq("message", "ONLINE-TEST ping"));

  // ── 8. host-only functions refuse players ───────────────────────────
  check("create_team refused for players", /Hosts only/.test((await A.rpc("create_team", { p_event_id: ev.id, p_name: "X", p_colour: "#000", p_password: "abcd" })).error?.message ?? ""));
  check("players cannot update events", ((await A.from("events").update({ name: "hacked" }).eq("id", ev.id).select()).data?.length ?? 0) === 0);
} catch (err) {
  check("suite ran without throwing", false, err.message);
} finally {
  for (const fn of cleanup.reverse()) {
    try {
      await fn();
    } catch {}
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}
