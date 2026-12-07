# ESS2026 Scavenger Hunt

A Goosechase-style scavenger hunt: missions, photo/video/text submissions, a live feed and a leaderboard. Next.js on Vercel, Clerk for sign-in, Supabase for the database, storage and realtime.

The full plan, decisions and data model are in [docs/Scav Hunt Build Plan (Goosechase-style).md](<docs/Scav Hunt Build Plan (Goosechase-style).md>).

## Setup

1. **Supabase**: create a project (Sydney region).
   - Authentication → Sign In / Providers → turn on **Anonymous sign-ins** (guests). **Without this no guest can join**: the join page fails with a 422. Check with `node --env-file=.env.local scripts/online-tests.mjs` (first test).
   - Authentication → Third-party auth → add **Clerk** with your Clerk domain (step 2).
   - Run every file in `supabase/migrations/` in filename order in the SQL Editor (init, broadcasts, social_and_unlocks, covers, reactions_avatars, answers_and_hosts, mission_library, optional_text_answers), then `supabase/seed.sql` for a test event (code `TST26`, team passwords `red-test`, `blue-test`, `green-test`).
     Or: `npx supabase login`, `npx supabase link --project-ref <ref>`, `npx supabase db push`, then `npx supabase db query -f supabase/seed.sql`.
2. **Clerk**: create an app with Email code and Google enabled. Integrations → Supabase → activate, and copy the Clerk domain into Supabase.
3. Copy `.env.example` to `.env.local` and fill in the keys. Never commit `.env.local`.
4. `npm install` then `npm run dev`. Open `http://localhost:3000`.
5. To host: sign in with Clerk, then make yourself the owner of the seed event (replace the user ID, from Clerk → Users):
   ```sql
   insert into public.event_hosts (event_id, user_id, role)
   values ('00000000-0000-0000-0000-000000000001', 'user_XXXXXXXX', 'owner');
   ```
   Or just create a new event from `/host`; the creator is its owner automatically.

## How it fits together

| Path | What |
| --- | --- |
| `/join` | Code → sign in (Clerk) or guest (Supabase anonymous) → name → team + team password |
| `/e/[eventId]/…` | Player app: Missions, Feed, Ranks, Me (bottom tab bar) |
| `/host` | Host's events; create one |
| `/host/[eventId]/…` | Settings, Missions, Teams, Review, Players, Projector, Upload test |
| `src/lib/media/queue.ts` | IndexedDB queue: a submission survives a closed tab / lost signal and uploads when back online |
| `scripts/online-tests.mjs` | End-to-end checks against the real project: guest auth, join, RLS, text answers, storage policies, likes, comments, unlocks, Realtime. `node --env-file=.env.local scripts/online-tests.mjs` |
| `scripts/db-check.mjs` | Tables, bucket and seed sanity check |
| `scripts/ui-smoke.mjs` | Headless Chromium (phone + laptop) joins TST26 as a guest on the **live site** and checks every player tab renders. `node --env-file=.env.local scripts/ui-smoke.mjs [baseUrl]` (the env file is optional; with it, the test guests are removed afterwards) (first run: `npx playwright install chromium`) |
| `scripts/photo-e2e.mjs` | Headless phone uploads a real photo on the **live site** as a guest and checks the thumbnail and full photo render; cleans up after itself. `node --env-file=.env.local scripts/photo-e2e.mjs` |
| `scripts/video-e2e.mjs` | Headless Edge with a fake camera joins TST26 as a guest on a deployed site, records a clip in the app and uploads an MP4; checks both are saved. `node --env-file=.env.local scripts/video-e2e.mjs [baseUrl]` |
| `scripts/clerk-e2e.mjs` | Same check signed in as **your own Clerk account** (10-minute sign-in token from `CLERK_SECRET_KEY`, session revoked at the end). Run it yourself: `node --env-file=.env.local scripts/clerk-e2e.mjs` |
| `scripts/load-test.mjs` | 100 fake players hammering a **staging** project (service role; see the file header) |
| `src/lib/media/` | Photo compression (1600 px JPEG), video transcoding (20 s, 720p H.264, Mediabunny/WebCodecs), uploads (TUS for video) |
| `src/components/event-context.tsx` | Queries + Realtime subscription + 15 s polling fallback |
| `supabase/migrations/` | Tables, RLS, functions (`join_team`, `submit_text_answer`, `create_team`, `set_team_password`), storage bucket + policies |

Security lives in Postgres: browsers talk to Supabase directly with their Clerk or anonymous token, and Row Level Security decides what they can see and do. Team passwords are bcrypt hashes that never leave the database. Text-mission answers are checked in a `security definer` function, so they never reach a phone.

## Media limits

| | Photo | Video |
| --- | --- | --- |
| Max length | — | 20 s (recorder stops itself; longer clips are rejected) |
| Output | 1600 px JPEG, ~300 KB | 720p H.264 ~1.5 Mbps + mono AAC, ~4 MB |
| Hard limit | 3 MB | 10 MB (also enforced by the bucket) |

Tune in `src/lib/media/photo.ts` and `video.ts`; check results on a real phone at `/host/[eventId]/upload-test`.

## Deploy

Production is on Vercel: `npx vercel --prod` from the repo (env vars are set in the project). Live URL: https://scav-hunt-three.vercel.app. In Vercel → Settings → Deployment Protection, **Vercel Authentication must be off** or players get redirected to a Vercel login.

## Event day

See the checklist at the end of the plan. Short version: upgrade Supabase to Pro for the month, open the event, test-join on mobile data, keep the Review tab open on a laptop and the Projector tab on the big screen.
