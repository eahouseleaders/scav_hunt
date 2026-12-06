// Sanity check: tables, bucket and seed event. Run: node --env-file=.env.local scripts/db-check.mjs
import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
try {
  for (const t of ["events","teams","missions","mission_answers","submissions","broadcasts","players","event_hosts"]) {
    const { count, error } = await sb.from(t).select("*", { count: "exact", head: true });
    console.log(t.padEnd(16), error ? "ERROR " + error.message : count + " rows");
  }
  const { data: b, error: be } = await sb.storage.getBucket("submissions");
  console.log("bucket", be ? "ERROR " + be.message : JSON.stringify({ public: b.public, limit: b.file_size_limit, mime: b.allowed_mime_types }));
  const { data: fn, error: fe } = await sb.rpc("find_event_by_code", { p_code: "TEST2026" });
  console.log("find_event_by_code:", fe ? "ERROR " + fe.message : fn ? fn.name + " / " + fn.teams.length + " teams" : "null");
} catch (e) { console.error("THREW:", e.message); }
