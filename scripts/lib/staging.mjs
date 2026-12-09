// Shared helpers for the headless checks that need a signed-in host. STAGING ONLY: they create
// a Clerk test user and write test data, so they refuse to run with live Clerk keys.
import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!SUPABASE_URL || !ANON_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.log("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (run with --env-file=.env.local).");
  process.exit(1);
}
if (!process.env.CLERK_SECRET_KEY?.startsWith("sk_test_")) {
  console.log("Refusing to run: CLERK_SECRET_KEY is not a Clerk development key (sk_test_). These checks are for staging only.");
  process.exit(1);
}

export const admin = createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
export const guestClient = () => createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });

export const clerk = (method, path, body) =>
  fetch(`https://api.clerk.com/v1${path}`, {
    method,
    headers: { authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));

/** Throws on a Supabase error; returns the data. */
export async function must(promise, what) {
  const r = await promise;
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
}

/** A Clerk development-instance user, created the first time and reused after. Returns the user ID. */
export async function clerkTestUser(email, firstName = "Layout", lastName = "Check") {
  const found = await clerk("GET", `/users?email_address=${encodeURIComponent(email)}`);
  if (found.json?.[0]?.id) return found.json[0].id;
  const made = await clerk("POST", "/users", { email_address: [email], first_name: firstName, last_name: lastName, skip_password_requirement: true });
  if (!made.json?.id) throw new Error("Could not create the Clerk test user: " + JSON.stringify(made.json).slice(0, 300));
  return made.json.id;
}

/** A Supabase client acting as that Clerk user (same token the browser would send), for setup through the real host functions. */
export async function clerkSupabase(userId) {
  const session = await clerk("POST", "/sessions", { user_id: userId });
  if (!session.json?.id) throw new Error("Could not create a Clerk session: " + JSON.stringify(session.json).slice(0, 300));
  const token = async () => {
    const t = await clerk("POST", `/sessions/${session.json.id}/tokens`);
    if (!t.json?.jwt) throw new Error("Could not get a Clerk session token: " + JSON.stringify(t.json).slice(0, 300));
    return t.json.jwt;
  };
  const client = createClient(SUPABASE_URL, ANON_KEY, { accessToken: token, auth: { persistSession: false } });
  return { client, revoke: () => clerk("POST", `/sessions/${session.json.id}/revoke`) };
}

/** Signs the page's browser in as the Clerk user with a short-lived sign-in token. Returns the session ID. */
export async function signInBrowser(page, base, userId) {
  const tok = await clerk("POST", "/sign_in_tokens", { user_id: userId, expires_in_seconds: 600 });
  if (tok.status !== 200) throw new Error("Could not create a Clerk sign-in token: " + tok.status);
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => window.Clerk?.loaded, null, { timeout: 60000 });
  const res = await page.evaluate(async (ticket) => {
    const r = await window.Clerk.client.signIn.create({ strategy: "ticket", ticket });
    if (r.status === "complete") await window.Clerk.setActive({ session: r.createdSessionId });
    return { status: r.status, session: r.createdSessionId };
  }, tok.json.token);
  if (res.status !== "complete") throw new Error("Clerk sign-in did not complete: " + res.status);
  return res.session;
}

/** First visit shows the welcome intro over the page once the data has loaded; dismiss it. */
export async function dismissIntro(page) {
  const skip = page.getByRole("dialog", { name: "Welcome" }).getByRole("button", { name: "Skip" });
  if (await skip.waitFor({ timeout: 3000 }).then(() => true).catch(() => false)) {
    await skip.click();
    await skip.waitFor({ state: "detached", timeout: 5000 });
  }
}
