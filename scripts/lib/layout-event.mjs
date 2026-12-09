// The throwaway LAYT1 event used by the staging-only browser checks (layout-check, host-tools-check).
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { admin, clerkSupabase, guestClient, must } from "./staging.mjs";

export const EVENT = "00000000-0000-0000-0000-0000000000a1";
export const CODE = "LAYT1";
export const LONG = "Supercalifragilisticexpialidocious_and_one_more_unbroken_word_that_never_ends_0123456789";

/** Deletes the LAYT1 event, its files and its guest accounts. */
export async function removeEvent() {
  const { data: files } = await admin.from("submissions").select("media_path, thumb_path").eq("event_id", EVENT);
  const paths = (files ?? []).flatMap((f) => [f.media_path, f.thumb_path]).filter(Boolean);
  if (paths.length) await admin.storage.from("submissions").remove(paths);
  const { data: guests } = await admin.from("players").select("user_id").eq("event_id", EVENT).eq("is_guest", true);
  await admin.from("events").delete().eq("id", EVENT);
  for (const g of guests ?? []) await admin.auth.admin.deleteUser(g.user_id).catch(() => {});
}

const jpeg = (w, h, background) => sharp({ create: { width: w, height: h, channels: 3, background } }).jpeg({ quality: 80 }).toBuffer();

/**
 * Builds the LAYT1 event: 3 teams (made through the real create_team function as the host),
 * 8 missions, a host message, and photo and text submissions posted by one guest per team.
 * Mission 1 is done by every team; missions 2 and 3 have submissions waiting for review.
 * `base` is the site URL (used for cover images).
 */
export async function seedEvent(hostUserId, base) {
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
