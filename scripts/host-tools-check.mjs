// Browser and database checks for the host and player tools, against a STAGING project:
//   - team passwords: hosts can read them, players and other signed-in users can't, and the
//     Teams screen shows, hides and updates them
//   - "Most points" sort and "done by all teams" filter (player Missions, host Missions, host Review)
//   - "Become a host" on the player Me screen (signed-in player, guest, existing host)
// Builds the throwaway LAYT1 event, runs in a 390 px phone-sized browser, and removes the event.
// Usage: node --env-file=.env.local scripts/host-tools-check.mjs [baseUrl] [--keep]
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { admin, clerk, clerkSupabase, clerkTestUser, guestClient, signInBrowser } from "./lib/staging.mjs";
import { CODE, EVENT, LONG, removeEvent, seedEvent } from "./lib/layout-event.mjs";

const args = process.argv.slice(2);
const base = args.find((a) => !a.startsWith("--")) ?? "http://localhost:3000";
const keep = args.includes("--keep");
const SHOTS = "scripts/layout-shots";
mkdirSync(SHOTS, { recursive: true });

let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};

const hostId = await clerkTestUser("layout-check+clerk_test@example.com");
const playerId = await clerkTestUser("layout-player+clerk_test@example.com", "Plain", "Player");
// The second user must start as an ordinary signed-in player, not a host.
await admin.from("app_hosts").delete().eq("user_id", playerId);
await admin.from("event_hosts").delete().eq("user_id", playerId);
await admin.from("join_attempts").delete().eq("user_id", playerId);

const { teamDefs, missions } = await seedEvent(hostId, base);
const [alpha, bravo, charlie] = teamDefs;
await admin.from("players").insert({ event_id: EVENT, user_id: playerId, team_id: bravo.id, display_name: "Plain Player", is_guest: false });
const pointsOf = new Map(missions.map((m) => [m.title, m.points]));
const { data: hostPasswordRow } = await admin.from("app_settings").select("value").eq("key", "host_password").single();
console.log(`seeded event ${CODE}; checking ${base}\n`);

const sessions = [];
const browser = await chromium.launch();
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const newPage = async () => {
  const ctx = await browser.newContext(mobile);
  await ctx.addInitScript((key) => localStorage.setItem(key, "1"), `scav:welcomed:${EVENT}`);
  return ctx.newPage();
};
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/tools-${name}.png`, fullPage: true });
const E = `${base}/e/${EVENT}`;
const H = `${base}/host/${EVENT}`;
const isAlphabetical = (titles) => titles.every((t, i) => i === 0 || titles[i - 1].trim().localeCompare(t.trim(), undefined, { sensitivity: "base", numeric: true }) <= 0);
const isDescending = (titles) => titles.every((t, i) => i === 0 || (pointsOf.get(titles[i - 1]) ?? -1) >= (pointsOf.get(t) ?? -1));

try {
  // ── 1. Team passwords: who can read them ───────────────────────────
  const host = await clerkSupabase(hostId);
  const plain = await clerkSupabase(playerId);
  const guest = guestClient();
  await guest.auth.signInAnonymously();
  await guest.rpc("join_team", { p_event_id: EVENT, p_team_id: charlie.id, p_password: charlie.password, p_display_name: "Password Peeker" });

  const teamIds = teamDefs.map((t) => t.id);
  const asHost = await host.client.from("team_passwords").select("team_id, password").in("team_id", teamIds);
  check(
    "host reads every team's password, as set when the team was created",
    !asHost.error && teamDefs.every((t) => asHost.data.find((r) => r.team_id === t.id)?.password === t.password),
    asHost.error?.message,
  );
  const asPlayer = await plain.client.from("team_passwords").select("team_id, password").in("team_id", teamIds);
  check("signed-in player (not a host) reads none", (asPlayer.data?.length ?? 0) === 0, JSON.stringify(asPlayer.data ?? asPlayer.error?.message));
  const asGuest = await guest.from("team_passwords").select("team_id, password").in("team_id", teamIds);
  check("guest player reads none", (asGuest.data?.length ?? 0) === 0, JSON.stringify(asGuest.data ?? asGuest.error?.message));
  const asNobody = await guestClient().from("team_passwords").select("team_id, password").in("team_id", teamIds);
  check("someone not signed in reads none", (asNobody.data?.length ?? 0) === 0);
  const hostWrite = await host.client.from("team_passwords").update({ password: "sneaky-direct-write" }).eq("team_id", alpha.id).select();
  check("nobody writes the table directly, not even a host", !!hostWrite.error || (hostWrite.data?.length ?? 0) === 0);
  const playerSet = await plain.client.rpc("set_team_password", { p_team_id: bravo.id, p_password: "hijacked" });
  check("a player can't change a team password", /Hosts only/.test(playerSet.error?.message ?? ""));
  check("teams table still doesn't expose a password to players", !JSON.stringify((await guest.from("teams").select("*").eq("event_id", EVENT)).data ?? []).includes(charlie.password));

  const changed = await host.client.rpc("set_team_password", { p_team_id: alpha.id, p_password: "alpha-new-pass" });
  const afterChange = await host.client.from("team_passwords").select("password").eq("team_id", alpha.id).single();
  check("set_team_password updates the readable copy", !changed.error && afterChange.data?.password === "alpha-new-pass", changed.error?.message);
  const joinOld = guestClient();
  await joinOld.auth.signInAnonymously();
  const oldTry = await joinOld.rpc("join_team", { p_event_id: EVENT, p_team_id: alpha.id, p_password: alpha.password, p_display_name: "Old Password" });
  const newTry = await joinOld.rpc("join_team", { p_event_id: EVENT, p_team_id: alpha.id, p_password: "alpha-new-pass", p_display_name: "New Password" });
  check("joining still checks the hash: old password refused, new one accepted", oldTry.data === "wrong_password" && newTry.data === "joined", `${oldTry.data} / ${newTry.data}`);
  const { count: alphaPlayers } = await admin.from("players").select("user_id", { count: "exact", head: true }).eq("team_id", alpha.id);
  check("changing the password keeps the players who already joined", alphaPlayers === 3, `players on the team: ${alphaPlayers}`);
  // A team from before the migration: no readable copy.
  await admin.from("team_passwords").delete().eq("team_id", charlie.id);
  await host.revoke();
  await plain.revoke();

  // ── 2. Host screens ────────────────────────────────────────────────
  const hp = await newPage();
  sessions.push(await signInBrowser(hp, base, hostId));
  const hostReady = () => hp.getByRole("link", { name: "Upload test" }).waitFor({ timeout: 40000 });

  await hp.goto(`${H}/teams`, { waitUntil: "domcontentloaded" });
  await hostReady();
  await hp.getByText("Not saved. Set it again to see it here.").waitFor({ timeout: 20000 });
  check("Teams: a team with no saved copy says so", true);
  const bravoCard = hp.locator("section > div").filter({ has: hp.locator(`input[value="${bravo.name}"]`) });
  check("Teams: password is hidden until Show", !(await bravoCard.getByText(bravo.password).count()) && (await bravoCard.getByText("•".repeat(bravo.password.length)).count()) === 1);
  await bravoCard.getByRole("button", { name: "Show" }).click();
  check("Teams: Show reveals the password", (await bravoCard.getByText(bravo.password, { exact: true }).count()) === 1);
  await shot(hp, "teams-password-shown");
  const charlieCard = hp.locator("section > div").filter({ hasText: "Not saved. Set it again" });
  await charlieCard.getByPlaceholder("New team password").fill("charlie-fresh");
  await charlieCard.getByRole("button", { name: "Set password" }).click();
  await hp.getByText("Not saved. Set it again to see it here.").waitFor({ state: "detached", timeout: 20000 });
  const fresh = hp.locator("section > div").filter({ has: hp.locator(`input[value="${charlie.name}"]`) });
  await fresh.getByRole("button", { name: "Show" }).click();
  check("Teams: setting a password makes it appear without a reload", (await fresh.getByText("charlie-fresh", { exact: true }).count()) === 1);
  // Team colour: a preset, then a custom colour, on a team that already exists.
  const colourOf = async (id) => (await admin.from("teams").select("colour").eq("id", id).single()).data.colour;
  const savedColour = async (id, want) => {
    for (let i = 0; i < 20; i++) {
      if ((await colourOf(id)) === want) return true;
      await hp.waitForTimeout(300);
    }
    return false;
  };
  const bravoColours = bravoCard.getByRole("group", { name: `${bravo.name} colour` });
  check("Teams: the team's current colour is marked", (await bravoColours.getByRole("button", { name: `Colour ${bravo.colour}` }).getAttribute("aria-pressed")) === "true");
  await bravoColours.getByRole("button", { name: "Colour #6a4ce2" }).click();
  check("Teams: picking a preset colour saves it", await savedColour(bravo.id, "#6a4ce2"), await colourOf(bravo.id));
  await bravoColours.locator('input[type="color"]').fill("#123abc");
  check("Teams: picking a custom colour saves it", await savedColour(bravo.id, "#123abc"), await colourOf(bravo.id));
  check("Teams: the card's dot shows the new colour", (await bravoCard.locator("span.rounded-full.h-5").first().evaluate((el) => getComputedStyle(el).backgroundColor)) === "rgb(18, 58, 188)");
  const guestSees = await guest.from("teams").select("colour").eq("id", bravo.id).single();
  check("Teams: players see the new colour", guestSees.data?.colour === "#123abc", JSON.stringify(guestSees.data));
  const playerRecolour = await guest.from("teams").update({ colour: "#000000" }).eq("id", bravo.id).select();
  check("Teams: a player can't change a team's colour", (playerRecolour.data?.length ?? 0) === 0 && (await colourOf(bravo.id)) === "#123abc");
  await shot(hp, "teams-colour-changed");
  await hp.locator("aside").locator('input[type="color"]').fill("#0a7a5a");
  await hp.locator("aside input:not([type=color])").nth(0).fill("Fourth House");
  await hp.locator("aside input:not([type=color])").nth(1).fill("delta-pass");
  await hp.getByRole("button", { name: "Add team" }).click();
  const delta = hp.locator("section > div").filter({ has: hp.locator('input[value="Fourth House"]') });
  await delta.getByRole("button", { name: "Show" }).click({ timeout: 20000 });
  check("Teams: a new team's password shows straight away", (await delta.getByText("delta-pass", { exact: true }).count()) === 1);
  await shot(hp, "teams-after-changes");
  check("Teams: a new team can be made with a custom colour", (await admin.from("teams").select("colour").eq("event_id", EVENT).eq("name", "Fourth House").single()).data?.colour === "#0a7a5a");
  await admin.from("teams").delete().eq("event_id", EVENT).eq("name", "Fourth House");

  // Host Missions: sort and filter are views only.
  const orderBefore = JSON.stringify((await admin.from("missions").select("id, sort_order").eq("event_id", EVENT).order("id")).data);
  await hp.goto(`${H}/missions`, { waitUntil: "domcontentloaded" });
  await hostReady();
  const hostTitles = () => hp.locator("main ul > li p.font-semibold").allTextContents();
  await hp.locator("main ul > li").first().waitFor({ timeout: 20000 });
  const defaultOrder = await hostTitles();
  check("Host Missions: default order is the saved order", JSON.stringify(defaultOrder) === JSON.stringify([...missions].sort((a, b) => a.sort_order - b.sort_order).map((m) => m.title)));
  check("Host Missions: reorder arrows show in the default order", (await hp.getByRole("button", { name: /^Move .* up$/ }).count()) === missions.length);
  await hp.getByRole("button", { name: "Most points" }).click();
  const sorted = await hostTitles();
  check("Host Missions: Most points puts the highest first", sorted.length === missions.length && isDescending(sorted) && sorted[0] === LONG, sorted.map((t) => pointsOf.get(t)).join(", "));
  check("Host Missions: reorder arrows are hidden while sorted by points", (await hp.getByRole("button", { name: /^Move .* up$/ }).count()) === 0);
  await shot(hp, "host-missions-most-points");
  await hp.getByRole("button", { name: "A to Z" }).click();
  const hostAz = await hostTitles();
  check("Host Missions: A to Z sorts by title", hostAz.length === missions.length && isAlphabetical(hostAz), hostAz.map((t) => t.slice(0, 12)).join(" | "));
  check("Host Missions: reorder arrows are hidden while sorted A to Z", (await hp.getByRole("button", { name: /^Move .* up$/ }).count()) === 0);
  await shot(hp, "host-missions-a-to-z");
  await hp.getByRole("button", { name: "Time released" }).click();
  check("Host Missions: Time released restores the saved order and the arrows", JSON.stringify(await hostTitles()) === JSON.stringify(defaultOrder) && (await hp.getByRole("button", { name: /^Move .* up$/ }).count()) === missions.length);
  await hp.getByRole("button", { name: "Most points" }).click();
  // Host banner: app name, event name, then HOST in red with the version at the right.
  const hb = await hp.locator("header").first().evaluate((h) => {
    const ps = [...h.querySelectorAll("p")];
    const find = (t) => ps.find((p) => p.textContent.trim().startsWith(t));
    const app = find("EA Scavenger Hunt"), host = find("Host"), version = find("Version"), title = h.querySelector("h1");
    const r = (e) => e.getBoundingClientRect();
    return {
      title: title?.textContent,
      order: r(app).bottom <= r(title).top + 1 && r(title).bottom <= r(host).top + 1,
      sameRow: Math.abs(r(version).top - r(host).top) < 8,
      versionRight: r(version).left > r(host).right,
      version: version.textContent,
      hostColour: getComputedStyle(host).color,
      appColour: getComputedStyle(app).color,
      versionColour: getComputedStyle(version).color,
      fits: h.scrollWidth <= h.clientWidth,
      versionAtRightEdge: Math.abs(r(version).right - (r(version.closest(".grid")).right - parseFloat(getComputedStyle(version.closest(".grid")).paddingRight))) < 2,
    };
  });
  check("Host banner: app name, then event name, then Host with the version at the right", hb.order && hb.sameRow && hb.versionRight && hb.versionAtRightEdge && hb.fits && hb.version === "Version 1.1" && hb.title.startsWith("Layout Check"), JSON.stringify(hb));
  check("Host banner: Host is in the brand red, the version in grey", hb.hostColour === hb.appColour && hb.hostColour !== hb.versionColour, `${hb.hostColour} / ${hb.versionColour}`);
  check("Host pages: the event name is shown once", (await hp.locator("h1").count()) === 1);
  {
    const sp = await hp.context().newPage();
    await sp.goto(H, { waitUntil: "domcontentloaded" });
    const credit = sp.getByText("Created by Victor Lim ESS2026");
    await credit.waitFor({ timeout: 40000 });
    const c = await credit.evaluate((e) => {
      const cs = getComputedStyle(e), r = e.getBoundingClientRect(), sec = e.parentElement.getBoundingClientRect();
      const details = [...document.querySelectorAll("h2")].find((x) => x.textContent === "Details").closest("div").getBoundingClientRect();
      const below = [...e.parentElement.children].every((x) => x === e || x.getBoundingClientRect().bottom <= r.top + 1 || getComputedStyle(x).position === "fixed" || x.getBoundingClientRect().height === 0);
      return { size: cs.fontSize, align: cs.textAlign, colour: cs.color, belowDetails: r.top >= details.bottom, below, left: Math.round(r.left - sec.left) };
    });
    check("Settings: the credit is at the very bottom, below Details, small, grey and left aligned", c.size === "12px" && (c.align === "left" || c.align === "start") && c.belowDetails && c.below, JSON.stringify(c));
    await sp.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await shot(sp, "host-settings-credit");
    await sp.close();
  }
  const chip = hp.getByRole("button", { name: /^Done by all teams \(\d+\)$/ });
  check("Host Missions: chip counts the missions every team has done", (await chip.textContent()) === "Done by all teams (1)", await chip.textContent());
  await chip.click();
  const onlyDone = await hostTitles();
  check("Host Missions: the filter leaves only those missions", onlyDone.length === 1 && onlyDone[0] === missions.find((m) => m.sort_order === 1).title, onlyDone.join(" | "));
  await shot(hp, "host-missions-done-by-all");
  const orderAfter = JSON.stringify((await admin.from("missions").select("id, sort_order").eq("event_id", EVENT).order("id")).data);
  check("Host Missions: sorting and filtering never change the saved order", orderBefore === orderAfter);

  // Host Review.
  await hp.goto(`${H}/review`, { waitUntil: "domcontentloaded" });
  await hostReady();
  await hp.getByText("waiting for review").waitFor({ timeout: 20000 });
  await hp.getByRole("button", { name: "Most points first" }).click();
  const queueTitle = await hp.locator("article p.font-semibold").first().textContent();
  check("Review queue: Most points first shows the highest-value pending mission", pointsOf.get(queueTitle) === 300, `${queueTitle} (${pointsOf.get(queueTitle)} pts)`);
  await shot(hp, "review-queue-most-points");
  await hp.getByRole("button", { name: /^all \(/ }).click();
  const gridTitles = () => hp.locator("main > ul > li article footer span.truncate").allTextContents();
  await hp.locator("main > ul > li").first().waitFor({ timeout: 20000 });
  const grid = await gridTitles();
  check("Review grid: Most points first orders every submission by mission points", grid.length >= 6 && isDescending(grid), grid.map((t) => pointsOf.get(t)).join(", "));
  await shot(hp, "review-grid-most-points");
  const allDoneChip = hp.getByRole("button", { name: /^Missions done by all teams \(\d+\)$/ });
  check("Review: chip counts submissions for missions every team has done", (await allDoneChip.textContent()) === "Missions done by all teams (3)", await allDoneChip.textContent());
  await allDoneChip.click();
  const doneGrid = await gridTitles();
  check("Review: the filter leaves only those submissions", doneGrid.length === 3 && new Set(doneGrid).size === 1, doneGrid.join(" | "));
  check("Review: the status counts follow the filter", (await hp.getByRole("button", { name: /^pending \(/ }).textContent()) === "pending (0)" && (await hp.getByRole("button", { name: /^all \(/ }).textContent()) === "all (3)");
  await hp.getByRole("button", { name: bravo.name, exact: true }).click();
  check("Review: it combines with the team filter", (await gridTitles()).length === 1 && (await hp.getByRole("button", { name: /^Missions done by all teams/ }).textContent()) === "Missions done by all teams (1)");
  await shot(hp, "review-done-by-all-one-team");

  // The host is also a player: Me shows the host card and no "Become a host".
  await hp.goto(`${E}/me`, { waitUntil: "domcontentloaded" });
  await hp.getByText("Switch to host mode").waitFor({ timeout: 40000 });
  check("Me (already a host): no Become a host offer", (await hp.getByRole("button", { name: /become a host/i }).count()) === 0);

  // Player Missions sort (same browser; the host plays on the first team).
  await hp.goto(`${E}/missions`, { waitUntil: "domcontentloaded" });
  await hp.getByText(/^Remaining \(\d+\)$/).waitFor({ timeout: 40000 });
  // Player banner: title, then the team name (in full) with the version at the right.
  const bannerText = (await hp.locator("header").first().innerText()).split(/[ \n\t]+/).join(" ");
  check("Banner: shows the whole team name", bannerText.includes(alpha.name), bannerText.slice(0, 160));
  check("Banner: shows Version 1.1", bannerText.includes("Version 1.1"));
  const rows = await hp.locator("header").first().evaluate((h) => {
    const y = (sel) => h.querySelector(sel)?.getBoundingClientRect();
    const title = y("h1"), team = [...h.querySelectorAll("p")].find((p) => p.querySelector("span.rounded-full"))?.getBoundingClientRect();
    const version = [...h.querySelectorAll("p")].find((p) => p.textContent.startsWith("Version"));
    const v = version.getBoundingClientRect();
    return { teamBelowTitle: team.top >= title.bottom - 1, sameRow: Math.abs(v.top - team.top) < 12, versionRight: v.left > team.left + 40, versionColour: getComputedStyle(version).color, versionSize: getComputedStyle(version).fontSize };
  });
  check("Banner: team name sits under the title, with the version on the same row at the right", rows.teamBelowTitle && rows.sameRow && rows.versionRight, JSON.stringify(rows));
  const playerTitles = () => hp.locator("main ul > li button span.line-clamp-2.font-semibold").allTextContents();
  const before = await playerTitles();
  check("Player Missions: starts in the default order", before.length === 5 && !isDescending(before), before.map((t) => pointsOf.get(t)).join(", "));
  await hp.getByRole("button", { name: "Most points" }).click();
  const after = await playerTitles();
  check("Player Missions: Most points puts the highest first", after.length === 5 && isDescending(after) && after[0] === LONG, after.map((t) => pointsOf.get(t)).join(", "));
  await shot(hp, "player-missions-most-points");
  await hp.getByRole("button", { name: "A to Z" }).click();
  const playerAz = await playerTitles();
  check("Player Missions: A to Z sorts by title", playerAz.length === 5 && isAlphabetical(playerAz), playerAz.map((t) => t.slice(0, 12)).join(" | "));
  await shot(hp, "player-missions-a-to-z");
  await hp.getByRole("button", { name: "Most points" }).click();
  await hp.getByText(/^Completed \(\d+\)$/).click();
  check("Player Missions: the sort applies to the Completed tab too", isDescending(await playerTitles()), (await playerTitles()).map((t) => pointsOf.get(t)).join(", "));
  await hp.reload({ waitUntil: "domcontentloaded" });
  await hp.getByText(/^Remaining \(\d+\)$/).waitFor({ timeout: 40000 });
  check("Player Missions: the choice is remembered after a reload", isDescending(await playerTitles()) && (await hp.getByRole("button", { name: "Most points" }).getAttribute("aria-pressed")) === "true");
  await hp.getByRole("button", { name: "Time released" }).click();
  check("Player Missions: Time released restores the host's order", JSON.stringify(await playerTitles()) === JSON.stringify(before));
  await hp.context().close();

  // ── 3. Become a host: signed-in player ─────────────────────────────
  const pp = await newPage();
  sessions.push(await signInBrowser(pp, base, playerId));
  await pp.goto(`${E}/me`, { waitUntil: "domcontentloaded" });
  const become = pp.getByRole("button", { name: "Become a host", exact: true });
  await become.waitFor({ timeout: 40000 });
  check("Me (signed-in player): shows Become a host, not the host card", (await pp.getByText("Switch to host mode").count()) === 0);
  await shot(pp, "me-become-a-host");
  await become.click();
  await pp.locator('input[type="password"]').fill("definitely-not-it");
  await pp.getByRole("button", { name: "Unlock hosting" }).click();
  await pp.getByText("That isn't the host password.").waitFor({ timeout: 20000 });
  check("Become a host: a wrong password is refused", (await admin.from("app_hosts").select("user_id").eq("user_id", playerId)).data.length === 0);
  await shot(pp, "me-become-a-host-wrong-password");
  await pp.locator('input[type="password"]').fill(hostPasswordRow.value);
  await pp.getByRole("button", { name: "Unlock hosting" }).click();
  await pp.getByText("Switch to host mode").waitFor({ timeout: 20000 });
  check("Become a host: the right password unlocks hosting and the host card appears", (await pp.getByRole("button", { name: "Become a host", exact: true }).count()) === 0 && (await pp.locator('input[type="password"]').count()) === 0);
  await shot(pp, "me-now-a-host");
  await pp.getByRole("link", { name: "Switch to host mode" }).click();
  await pp.getByRole("link", { name: "Upload test" }).waitFor({ timeout: 40000 });
  check("Become a host: the new host can open the host screens", true);
  await pp.context().close();

  // ── 4. Become a host: guest ────────────────────────────────────────
  const gp = await newPage();
  await gp.goto(`${base}/join?code=${CODE}`, { waitUntil: "domcontentloaded" });
  await gp.getByRole("button", { name: /continue as guest/i }).click({ timeout: 40000 });
  await gp.getByPlaceholder("Shown on your submissions").fill("Guest Tester", { timeout: 30000 });
  await gp.getByRole("button", { name: bravo.name, exact: true }).click();
  await gp.getByPlaceholder("From your team captain").fill(bravo.password);
  await gp.getByRole("button", { name: /join team/i }).click();
  await gp.waitForURL(/\/missions/, { timeout: 40000 });
  await gp.goto(`${E}/me`, { waitUntil: "domcontentloaded" });
  const signInToHost = gp.getByRole("button", { name: "Sign in to become a host" });
  await signInToHost.waitFor({ timeout: 40000 });
  check("Me (guest): offers Sign in to become a host, not the password form", (await gp.getByRole("button", { name: "Become a host", exact: true }).count()) === 0);
  await shot(gp, "me-guest");
  await signInToHost.click();
  const modal = await gp.locator(".cl-modalContent, .cl-signIn-root").first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
  check("Me (guest): the button opens the sign-in window", modal);
  await gp.context().close();
} catch (e) {
  failures++;
  console.log("FAIL  stopped early:", e.message.split("\n")[0]);
} finally {
  await browser.close();
  for (const s of sessions) await clerk("POST", `/sessions/${s}/revoke`);
  await admin.from("app_hosts").delete().eq("user_id", playerId);
  await admin.from("join_attempts").delete().eq("user_id", playerId);
  if (!keep) await removeEvent();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll host and player tool checks passed");
process.exit(failures ? 1 : 0);
