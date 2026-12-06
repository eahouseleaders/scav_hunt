# Scav Hunt Build Plan (Goosechase-style)

Dec 6, 2026 · @Victor

## Feasibility: 8/10

Very feasible. A Goosechase-style hunt for 100 players at a time is a standard web app: login, a mission list, photo and video uploads, a live feed and a leaderboard. Next.js on Vercel, Clerk and Supabase cover all of it with no servers to run. Plan on **about 3 weeks part-time for an event-ready MVP with photo, video and text missions**, and another 2–3 weeks to reach Goosechase-level polish.

## Decisions (6 Dec 2026)

| Topic | Decision | What it changes |
| --- | --- | --- |
| Timeline | First event ASAP | Build Phases 0–5 only, keeping Phase 5 to what event day needs; Phase 6 waits |
| Video | 20 s video missions are in the MVP | Video is built in Phase 2; budget Supabase Pro for the event month |
| Media size | Videos max 20 s; all photos and videos compressed on the phone | See Media limits and compression |
| Joining | Sign in with Clerk (email code or Google), **or** join as a guest with a name plus the team's password | Each team has a password the host hands out. **Every player (guest or signed in) enters it once per device** to join a team; the phone remembers it until the event ends |
| Teams | Team mode; the host sets how many teams (first event: 3). No limit on team size (first event: ~30 each) | No solo mode in the MVP; the `mode` column stays for later |
| Scoring | One submission per team per mission. The first one takes the mission for the team, and it shows as Completed for teammates | If a host rejects it, the mission reopens for that team |
| Feed | Submissions appear in the feed instantly; hosts can remove posts afterwards | Approval affects points, not visibility |

| Area | Difficulty | Why |
| --- | --- | --- |
| Login and teams (Clerk) | Low | Clerk has a native Supabase integration; Row Level Security (RLS) reads the Clerk user ID from the token |
| Missions, scoring, leaderboard | Low | Plain Postgres tables plus one SQL view for scores |
| Live feed | Low–medium | Supabase Realtime pushes new rows; a polling fallback keeps it safe |
| Photo upload from phones | Medium | Must compress on the phone, upload straight to Supabase and retry on weak signal |
| Video submissions | Medium | Capped at 20 s and compressed on the phone to ~720p (~4 MB per clip); still the heaviest part of bandwidth, so do photos first |
| Polish (Goosechase "feel") | Medium | Animations, a good mobile UI and host tools take most of the hours |
| Event-day reliability | Medium | 100 people uploading at once; load-test before the event |

**Why it isn't 10/10:** you own every bug on event day, and the Supabase free plan's bandwidth is too small for a busy photo feed (see Cost and limits). Both are manageable with load testing and a one-month Pro upgrade.

## Build status (6 Dec 2026)

Code lives in `C:\dev\ea-scav-hunt` (this file is in its `docs/` folder). Written and passing typecheck, lint and `next build`, but **not yet run against a real Supabase or Clerk project**, so expect a round of fixes when the keys arrive:

- Phases 0–4 are written in full, including 20 s video with on-phone transcoding, the review queue and the projector view.
- Phase 5: tab bar, PWA manifest, countdown and ended banner, points toasts, confetti and the points-over-time graph are done. **Still to do:** the Clerk + guest RLS spike, the load test (script written) and the dress rehearsal (all need live keys).
- Also done (7 Dec): IndexedDB upload queue (a submission survives a closed tab or lost signal and uploads when back online), host broadcasts (second migration `20261207000000_broadcasts.sql`), and the colour-blind-safe team palette.
- Also done (8 Dec): deployed to Vercel (https://scav-hunt-three.vercel.app), player-safe error messages everywhere (technical errors go to the console; players see "please contact your house leader"), likes and comments on feed posts, unlockable missions (enforced server-side), per-submission download, camera-or-gallery choice, PNG home-screen icons, laptop layouts, EA branding (done by a second session), and an online test suite (`scripts/online-tests.mjs`).
- Also done (7 Dec, later): fixed two live bugs: players stuck on the loading screen (the teams query asked for the unreadable password column) and photos never loading for signed-in players (signed-URL requests fired through the guest client before the identity resolved; now one shared identity store). Safe-area padding for notched iPhones, wider layout on laptops, chart labels no longer overprint, video codec library loaded on demand (missions screen JS 1.7 MB → 1.1 MB). Browser tests: `scripts/ui-smoke.mjs`, `scripts/photo-e2e.mjs`, `scripts/clerk-e2e.mjs`; online suite now 44 checks.
- Not built: solo mode, mission categories. Dropped on purpose: GPS missions, bulk media export, duplicating a whole event.
- Setup steps are in the repo's `README.md`.

## Goosechase features to copy

Goosechase's player app has five tabs (Mission List, Activity Feed, Leaderboard, Notifications, My Submissions), and that layout is the core of its feel. The features below come from its site, app listing and player guides, grouped by when to build them.

| Feature | What it does in Goosechase | Priority |
| --- | --- | --- |
| Join with a code | Players enter a join code; Goosechase lets players join as a guest with no account. **Ours: Clerk sign-in or guest; everyone needs the team password** | MVP |
| Teams or solo mode | Each Experience is played in teams or as individuals; players create or pick a team when joining. **Ours: teams only in the MVP; host sets the number of teams, unlimited team size** | MVP (teams), later (solo) |
| Mission list | Missions split into Remaining and Completed, each with points and a description; tap "Do this Mission!" / "Snap Evidence" | MVP |
| Photo/video missions | Snap or upload; the host can allow photo only, video only, or in-app capture only (no camera-roll uploads). **Our version: videos max 20 s; all media compressed on the phone before upload** | MVP (photo and video) |
| Text missions | Typed answer, auto-checked against the correct answer(s) | MVP |
| GPS missions | Check in within a radius of a location | Dropped |
| Activity feed | Everyone's submissions in one live stream | MVP |
| Live leaderboard | Team/player ranking that updates in real time | MVP |
| My Submissions | A player's or team's own past entries | MVP |
| Bonus and deducted points | Host adds bonus points for great entries or removes points for ones that fall short | MVP |
| Host review | Host sees every submission and can comment, reject or adjust it | MVP |
| Start and end times | Experience opens and closes on a schedule; submissions lock at the end | MVP |
| Notifications and broadcasts | Host sends messages to everyone; players see alerts for bonus points and new missions | v2 |
| Unlockable missions | Missions appear only after a player finishes certain missions or reaches a points total | v2 |
| Scheduled missions | Missions released at set times during the event | v2 |
| Mission difficulty and categories | Tags so players can find quick wins vs hard tasks | v2 |
| Mission templates library | Reusable missions to start a new event fast | Later |
| Likes and comments on the feed | Social reactions on submissions (Scavify has these; Goosechase centres on host comments) | v2 |
| Download all media | Host exports every photo/video after the event | v2 |
| Analytics and reports | Submission counts, participation per mission | Later |
| Custom branding | Event logo, colours, cover image | Later |
| Several hosts | Several people co-edit an Experience with permissions | Later |

Worth improving on Goosechase: one App Store reviewer said a photo of their palm was accepted for 200 points. Requiring host approval (or a quick review queue) for high-value missions fixes that.

Sources: [Goosechase features](https://goosechase.com/features), [Goosechase app listing](https://apps.apple.com/app/id437330879), [player guide (City of Juneau)](https://juneau.org/wp-content/uploads/2024/07/How-to-play.pdf), [player instructions (Westport CT)](https://westportct.gov/home/showpublisheddocument/36618/637462227217870000), [beginner tips](https://support.goosechase.com/en/articles/12304733-goosechase-beginner-s-quick-tips-tricks), [goosechase.com](https://goosechase.com/).

## Architecture

Browsers talk to Supabase directly, using their Clerk token, so Row Level Security in Postgres is the real backend. Vercel only serves the Next.js pages and a few server actions (checking a join code, host-only operations that need the service-role key).

&#91;embedded content: architecture · browsers, Vercel, Clerk, Supabase\]

The accented path is the one that matters on event day: photos are compressed on the phone and uploaded straight to Supabase Storage, never through Vercel.

**Stack**

- **Next.js (App Router) + TypeScript + Tailwind** on Vercel
- **Clerk** for sign-up and identity, using Clerk's native Supabase integration. The older JWT-template method has been deprecated since 1 April 2025, so follow the current [Supabase guide for Clerk](https://supabase.com/docs/guides/auth/third-party/clerk) and [Clerk's Supabase guide](https://clerk.com/docs/guides/development/integrations/databases/supabase)
- **Supabase** Postgres, Storage and Realtime; `supabase-js` in the browser
- **browser-image-compression** (or a canvas resize) for photos; **Mediabunny** (WebCodecs, hardware-accelerated) for transcoding videos on the phone; **TanStack Query** for caching the feed
- Media rules are in **Media limits and compression** below

**What to take from DrewGregory/scavhunt**

scavhunt is Next.js with Prisma and Postgres, stores media in DigitalOcean Spaces through Uppy multipart uploads, logs in with SMS/email codes, and deploys to Dokku. Its database, auth, storage and deployment layers would all be replaced in your stack, so **start a fresh repo and use scavhunt as a reference**, not a fork. Worth borrowing:

- The overall flow: admin dashboard for users, teams and challenges; feed with favourites; team leaderboard with a CTF-style points line graph
- Its client-side media pipeline (compression, poster frames for video), which shows what upload problems to expect
- Its upload-testing page idea: a host-only page that runs test uploads and tunes compression settings

**Licence note:** scavhunt is GPL-3.0. Reading it for ideas is fine. If you copy its code into your project and then share or publish that code, your project must also be GPL-3.0 with source available. Running it only as your own website generally doesn't count as distributing. I'm not a lawyer; the simplest path is to write your own code from its ideas. Source: [scavhunt on GitHub](https://github.com/DrewGregory/scavhunt).

## Data model and security

Eight tables and one view cover the MVP and v2. Every user column stores the `sub` of the caller's token, read in Postgres with `auth.jwt()->>'sub'`: a Clerk user ID (text such as `user_2s2X…`) for signed-in players, or a Supabase anonymous-user UUID for guests.

**Guests:** a guest gets a Supabase anonymous sign-in (`signInAnonymously()`), so RLS, Storage and Realtime treat them like any other player. **Team passwords (everyone):** guests and Clerk-signed-in players alike join a team by calling `join_team(team_id, password, display_name)`, a `security definer` function that checks the password against the team's bcrypt hash (`pgcrypto`) and creates their `players` row. Players cannot insert into `players` directly. The anonymous session lives in the browser's storage, which gives "once per device". If a guest clears their browser, they rejoin with the team password; their team's points are unaffected because scores belong to the team.

| Table | Key columns | Notes |
| --- | --- | --- |
| `events` | id, name, join\_code, mode (team/solo), starts\_at, ends\_at, status (draft/live/ended), cover\_url | One row per hunt |
| `event_hosts` | event\_id, user\_id, role (owner/host) | Who can run the event |
| `teams` | id, event\_id, name, colour, password\_hash | Host creates as many as needed; no size limit. `password_hash` is never readable by players (column privileges or a players-safe view) |
| `players` | event\_id, user\_id, team\_id, display\_name, avatar\_url, is\_guest | One row per person per event |
| `missions` | id, event\_id, title, description, type (photo/video/text/gps), points, capture\_only, needs\_approval, release\_at, unlock\_after\_mission\_id, unlock\_at\_points, lat, lng, radius\_m, sort\_order, difficulty | Players can read these, minus answers |
| `mission_answers` | mission\_id, answers text\[\] | Host-only, so text answers never reach a phone |
| `submissions` | id, event\_id, mission\_id, team\_id, user\_id, text\_answer, media\_type (photo/video), media\_path, thumb\_path, duration\_s, bytes, status (pending/approved/rejected), points\_awarded, host\_comment, created\_at | Partial unique index on (mission\_id, team\_id) `where status <> 'rejected'`: one live submission per team per mission, and a rejection reopens the mission. Check constraint `duration_s <= 20.5` for videos |
| `point_adjustments` | id, event\_id, team\_id, submission\_id, delta, reason, created\_by | Bonus (+) and deductions (−) |
| `broadcasts`, `likes` (v2) | event\_id, message / submission\_id, user\_id | Host messages and feed reactions |
| `leaderboard` (view) | team\_id, total = sum(points\_awarded) + sum(delta) | Sorted by total, then by earliest last submission |

**Row Level Security rules**

- Two SQL helper functions do most of the work: `is_player(event_id)` and `is_host(event_id)`, both checking `auth.jwt()->>'sub'` against `players` / `event_hosts`.
- Players can read missions, submissions, teams and the leaderboard of events they are in, and nothing from other events.
- Players can insert a submission only for their own team, only while the event is live, and cannot set `status` or `points_awarded`.
- Hosts can update submissions (approve, reject, comment, points) and manage missions, teams and adjustments.
- Text answers are checked by a `security definer` Postgres function `submit_text_answer(mission_id, answer)` that compares against `mission_answers` (lower-cased and trimmed) and writes the scored submission.

**Two teammates on the same mission at once.** With ~30 people per team this will happen. Handling:

- Mission status comes through Realtime, so a mission flips to Completed on teammates' phones within a second or two of the first post.
- Before uploading, the app checks the mission is still open for the team. The insert can still hit the unique index; if it does, the app deletes the uploaded file and shows "Your team already completed this one: see it in the feed".
- Wrong text answers don't create a row, so they never block teammates.

**Storage**

- One private bucket, `submissions`, with paths `events/{event_id}/{team_id}/{uuid}.jpg` (or `.mp4`) plus a matching `_thumb.jpg` (for videos, the poster frame).
- Bucket settings as a second line of defence if the phone-side compression is skipped: **file size limit 10 MB**, **allowed MIME types** `image/jpeg`, `video/mp4`, `video/webm`. A raw phone video (often 40–150 MB for 20 s) is rejected by Supabase itself.
- Storage policies: insert only into your own team's folder in a live event; read only for players and hosts of that event.
- The feed loads thumbnails and video posters through signed URLs (batch-created, valid about an hour); the full image or the video loads only when someone taps a post.

## Media limits and compression

Every photo and video is shrunk on the phone before it uploads. This keeps uploads fast on mobile data and keeps storage and bandwidth inside the Supabase limits (see Cost and limits).

| | Photo | Video |
| --- | --- | --- |
| Max length | — | **20 seconds** (recording stops itself at 20 s; longer camera-roll clips are rejected with "Trim to 20 s or less") |
| Resolution | 1600 px long edge | 720p (1280 px long edge), 30 fps |
| Format and quality | JPEG, quality ~0.75 | MP4 (H.264 video ~1.5 Mbps, AAC audio ~96 kbps, mono) |
| Typical size after compression | ~300 KB | ~4 MB |
| Preview for the feed | 400 px JPEG thumbnail (~35 KB) | Poster frame from ~1 s in, 400 px JPEG (~40 KB) |
| Hard limit (rejected if larger) | 3 MB | 10 MB |
| Privacy | EXIF stripped (removes GPS location) | Metadata stripped by re-encoding |

**How photos are compressed:** browser-image-compression resizes and re-encodes to JPEG in a web worker. JPEG rather than WebP because Safari can't encode WebP from a canvas and would silently produce a large PNG. On iPhones, choosing a photo through `accept="image/*"` hands the browser a JPEG instead of HEIC.

**How videos are compressed:**

1. Read the clip's duration from a hidden `<video>` element; reject anything over 20 s before doing any work.
2. Transcode with Mediabunny (uses the phone's hardware encoder through WebCodecs) to the settings above, showing a "Compressing… 40%" bar. A 20 s clip takes a few seconds on a recent phone.
3. Grab the poster frame and make the thumbnail.
4. Upload with Supabase's resumable (TUS) upload so a dropped signal resumes instead of restarting.
5. If the browser can't transcode (older phones without WebCodecs), fall back to **in-app recording** with `MediaRecorder` at 720p and `videoBitsPerSecond: 1_500_000`, stopping itself at 20 s. Capture-only missions always use this path.

**Why not ffmpeg.wasm:** it is a ~30 MB download and runs 5–10× slower than the hardware encoder on a phone, which is too slow for event day.

**Enforcement:** the 20 s cap and the sizes are checked on the phone, by the bucket size limit and MIME list, and by the `duration_s` check constraint. A determined cheater could fake `duration_s`, but the 10 MB bucket cap still bounds what they can upload, and hosts can reject the submission.

**Tuning:** the host-only upload-testing page (idea from scavhunt) runs a sample photo and video through the pipeline on whatever phone opens it and reports time taken and output size, so you can adjust quality before the event.

## Build plan

Six phases (0–5) take you to an event-ready MVP in about 3 weeks part-time; Phase 6 is the v2 list, which waits until after the first event. Each phase ends with something you can demo on your phone.

### Phase 0 — Setup (half a day)

- [x] Create the Next.js app (App Router, TypeScript, Tailwind) and deploy an empty page to Vercel
- [x] Create the Clerk app; enable email code and Google sign-in; activate Clerk's Supabase integration
- [x] Create the Supabase project; add Clerk under Authentication → Third-party auth; turn on Anonymous sign-ins (for guests)
- [ ] Spike (1–2 hours): confirm a Clerk token and a Supabase anonymous session both pass the same RLS policy. Fallback if they can't coexist: create guest accounts in Clerk from a server action (username only, random password) so everyone uses Clerk tokens
- [x] Set env vars on Vercel (Clerk keys, Supabase URL and anon key; service-role key server-side only)
- [x] Write a `createClerkSupabaseClient()` helper that passes the Clerk session token to Supabase on every request, and to Realtime
- [ ] Clone scavhunt locally as a reference (read it for patterns; see the licence note in Architecture)

### Phase 1 — Schema and joining (2–3 days)

- [x] Write the tables, `leaderboard` view, helper functions and RLS policies as Supabase migrations
- [x] Seed script: one event, 3 teams (with passwords), 10 missions (photo, video and text)
- [x] Join flow: `/join` → enter event code → **Sign in** (Clerk) or **Join as guest** → display name → pick a team and enter its password
- [x] `join_team()` function with bcrypt password check; rate-limit wrong guesses (for example 5 per minute per session)
- [ ] Test RLS with a Clerk account and a guest: player A must not see event B, and nobody can read `password_hash`

### Phase 2 — Mission list and submissions (6–8 days, including video)

- [x] Mission list with Remaining / Completed tabs, points badges, and a mission detail sheet with a big "Snap evidence" button
- [x] Photo capture with `<input type="file" accept="image/*" capture="environment">`; for capture-only missions, hide the gallery option
- [x] Compress on the phone before upload (see Media limits and compression): 1600 px JPEG \~0.75 (\~300 KB) plus a 400 px thumbnail; strip EXIF (removes GPS location from photos); reject anything still over 3 MB
- [x] Set the `submissions` bucket's file size limit (10 MB) and allowed MIME types
- [x] Upload straight from the browser to Supabase Storage (never through a Vercel function, which has a small request-size limit); show a progress bar and retry on failure
- [x] Keep unsent uploads in IndexedDB so a submission survives a closed tab or lost signal, and retry when the phone is back online
- [x] Host-only upload-testing page that reports compression time and output size on the phone that opens it
- [x] Video missions (20 s cap): duration check, Mediabunny transcode to 720p with a progress bar, poster frame, resumable (TUS) upload, in-app `MediaRecorder` fallback (see Media limits and compression)
- [x] Insert the `submissions` row after the upload succeeds; missions without approval score instantly
- [x] Handle the "teammate got there first" case: check before upload, catch the unique-index error, delete the orphan file, show a friendly message
- [x] Text missions through `submit_text_answer()` with instant "Correct!" / "Try again" feedback
- [x] My Submissions screen

### Phase 3 — Feed and leaderboard (2–3 days)

- [x] Activity feed: newest first, thumbnail cards with team name, mission name, time ago, points; infinite scroll in pages of 20
- [x] Supabase Realtime subscription on `submissions` for the event; new posts slide in at the top; fall back to polling every 15 s if the socket drops
- [x] Full-screen viewer on tap (loads the full image, or plays the video)
- [x] Realtime on mission status so a mission flips to Completed for teammates
- [x] Leaderboard: ranked teams, your team highlighted, totals animate when they change
- [x] Optional: scavhunt-style line graph of points over time

### Phase 4 — Host dashboard (2–3 days)

- [x] Event builder: create/edit/reorder missions, set points, type, capture-only, needs-approval, answers
- [x] Event settings: start/end times, join code, open/close button
- [x] Teams: add/remove teams (any number), set or reset each team's password, colour and name
- [x] Review queue: pending submissions with Approve / Reject / Comment and +/− points; Hide from feed
- [x] Manage players (rename, move between teams, remove)
- [x] Projector view: big-screen feed + leaderboard for the room

### Phase 5 — Goosechase feel and event readiness (2–4 days)

Because the first event is ASAP, the load test, dress rehearsal, ended screen and tab bar come first; the small delights are optional.

- [x] Bottom tab bar: Missions, Feed, Leaderboard, Activity, Me
- [x] Make it a PWA (manifest + icons) so players can "Add to Home Screen"
- [x] Small delights: confetti on submit, points toast, countdown timer to the end, friendly empty states
- [x] Event-ended screen with final standings
- [ ] Load test (script written: `scripts/load-test.mjs`; needs a staging project to run): script 100 fake players (3 teams) racing for the same missions with photos and 4 MB videos over 30 minutes against a staging project; check the unique-index handling and watch Supabase usage
- [ ] Run a dress rehearsal with 5–10 friends on mobile data

### Phase 6 — v2 features

- [x] Host broadcasts and in-app notifications (bonus awarded, new mission unlocked)
- [x] Unlockable and scheduled missions (`unlock_after_mission_id`, `unlock_at_points`, `release_at`)
- [-] GPS check-in missions (dropped)
- [ ] Solo mode (each player is a team of one)
- [x] Likes on feed posts; download-all-media zip for the host
- [x] Mission templates (shared library; whole-event duplication still to do)

## Cost and limits at 100 players

The free plans of Clerk and Vercel are enough. For the first event (3 teams of ~30, one submission per team per mission) the Supabase free plan is borderline, because video plays could pass the 5 GB bandwidth limit. Budget **US$25 for one month of Supabase Pro** around the event, then downgrade. Pro also stops the project pausing.

**First event estimate** (3 teams, ~90 players, ~20 missions of which ~5 are video): at most ~60 submissions (~15 videos), so **storage is under 0.1 GB**. Bandwidth if every player opens every post: ~0.2 GB thumbnails + ~1.2 GB full photos + ~5.4 GB video plays ≈ **7 GB**, plus the projector view. Realistically about half that, but too close to 5 GB to risk on event day.

| Service | Free plan limit that matters | At 100 players |
| --- | --- | --- |
| [Supabase](https://supabase.com/pricing) | 1 GB file storage, 5 GB egress (bandwidth), 500 MB database, 50 MB max file; projects pause after 1 week inactive | Team mode is fine; solo mode or video exceeds egress. Pro is $25/mo with 100 GB storage and 250 GB egress |
| [Clerk](https://clerk.com/pricing) | 50,000 monthly retained users on the free Hobby plan | No issue |
| Vercel | Free Hobby plan for personal, non-commercial projects | Fine for the app; the photos never pass through it. Check the Pro plan if the event is run by a business |

General estimates for larger events (from the original 100-player sizing, with one submission per team per mission), assuming \~20 missions, \~300 KB per compressed photo, \~35 KB per thumbnail, \~4 MB per compressed 20 s video and \~40 KB per poster, with every player scrolling the whole feed once. In the video rows, 5 of the 20 missions are videos and each player taps to watch about 30 videos.

| Mode | Submissions | Storage | Bandwidth | Fits free plan? |
| --- | --- | --- | --- | --- |
| 20 teams of 5, photos only | \~400 | \~0.15 GB | \~1.4 GB | Yes |
| 100 solo players, photos only | \~2,000 | \~0.7 GB | \~7 GB | No — use Pro |
| 20 teams of 5, with 20 s videos | \~400 (100 videos) | \~0.5 GB | \~1.4 GB feed + \~12 GB video plays | No — use Pro |
| 100 solo players, with 20 s videos | \~2,000 (500 videos) | \~2.5 GB | tens of GB | No — use Pro |

Compression is what makes these numbers work. Uncompressed phone photos (3–5 MB) and 20 s phone videos (40–150 MB) would be 10–30× larger, and loading full images in the feed instead of thumbnails would multiply bandwidth about tenfold. Video plays are the main cost, so videos load only on tap.

**Event-day checklist**

- [ ] Wake the Supabase project (or upgrade to Pro) the day before, so it isn't paused
- [ ] Open the event, test-join from a phone on mobile data, submit one of each mission type
- [ ] Put the join code and URL on a QR code slide or poster; give each team captain their team password (not on the shared slide)
- [ ] Keep the host review queue open on a laptop; a second host on a phone
- [ ] Watch Supabase usage (storage, egress) during the event
- [ ] Close the event at the end time and show final standings on the projector
- [ ] Afterwards: export the photos, then delete them if you're back on the free plan
