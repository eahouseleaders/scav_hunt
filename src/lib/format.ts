export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} d ago`;
}

export function countdown(toIso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((new Date(toIso).getTime() - now) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function pts(n: number): string {
  return `${n} pt${n === 1 ? "" : "s"}`;
}

/** Postgres unique violation, e.g. a teammate completed the mission first. */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "23505";
}

export const SUPPORT_LINE = "Please contact your house leader to resolve the issue.";
const GENERIC = `Something went wrong. ${SUPPORT_LINE}`;

/** Errors we raise on purpose with text that is safe to show to a player. */
export class UserError extends Error {}

/** Database messages (from `raise exception` in our SQL functions) that are safe to show. */
const DB_FRIENDLY: Record<string, string> = {
  // Unique constraint on events.join_code (create form and event settings).
  events_join_code_key: "Another event already uses that join code. Pick a different one.",
  "Not signed in": "You're not signed in. Go back to the join page and try again.",
  "Team not found or event has ended": "That team isn't available any more. Ask your house leader.",
  "The event is not open": "The hunt isn't open for submissions right now.",
  "Mission not released yet": "That mission isn't open yet.",
  "Mission is locked": "That mission is still locked for your team.",
  "Not a player in this event": "You're not in this hunt. Join with the event code first.",
  "Hosts only": "Only hosts can do that.",
  "Team password must be at least 4 characters": "Team password must be at least 4 characters.",
  "Add at least one accepted answer": "Add at least one accepted answer.",
  "Invalid avatar": "That picture couldn't be saved. Try another one.",
  "Only the person who posted this can change it": "Only the person who posted this can change it. Ask a host to replace it instead.",
  "Submission not found": "That submission isn't there any more.",
  "Host password must be at least 8 characters": "The host password must be at least 8 characters.",
  "row-level security": "That couldn't be saved: the hunt may not be open yet, or your team changed. Pull down to refresh and try again.",
  "response code: 403": "That couldn't be saved: the hunt may not be open yet, or your team changed. Pull down to refresh and try again.",
  "exceeded the maximum allowed size": "That file is too big. Videos must be under 10 MB after compression.",
  "mime type": "That file type isn't supported. Use a photo or an MP4 video.",
};

/**
 * Text that is safe to put in front of a player. Anything technical (Supabase,
 * network, Postgres) is logged to the console and replaced by a friendly line
 * that points them at their house leader.
 */
export function errorMessage(err: unknown, fallback = GENERIC): string {
  if (err instanceof UserError) return err.message;
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err && "message" in err
        ? String((err as { message: unknown }).message)
        : "";
  for (const key of Object.keys(DB_FRIENDLY)) if (raw.includes(key)) return DB_FRIENDLY[key];
  if (typeof console !== "undefined") console.error("[scav] error:", err);
  return fallback;
}

/** Players type event codes into five boxes, so codes are always five characters. */
export const JOIN_CODE_LENGTH = 5;

export function randomJoinCode(len = JOIN_CODE_LENGTH): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => alphabet[b % alphabet.length]).join("");
}
