import imageCompression from "browser-image-compression";
import type { SupabaseClient } from "@supabase/supabase-js";
import { UserError } from "@/lib/format";

export const COVER_BUCKET = "covers";
export const COVER_MAX_EDGE = 1280;
const PUBLIC_MARKER = `/object/public/${COVER_BUCKET}/`;

/**
 * Compress a host-chosen image to a ~1280 px JPEG and upload it to the public
 * covers bucket. Returns the public URL to store on the mission or event.
 */
export async function uploadCover(
  supabase: SupabaseClient,
  eventId: string,
  kind: "event" | "mission",
  file: File,
): Promise<string> {
  if (!file.type.startsWith("image/")) throw new UserError("Choose an image file (JPEG, PNG or WebP).");

  const jpeg = await imageCompression(file, {
    maxWidthOrHeight: COVER_MAX_EDGE,
    initialQuality: 0.8,
    fileType: "image/jpeg",
    useWebWorker: true,
    maxSizeMB: 0.6,
    preserveExif: false,
  });

  const path = `${eventId}/${kind}-${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from(COVER_BUCKET)
    .upload(path, jpeg, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("bucket not found")) {
      throw new UserError(
        "Cover images aren't set up yet. Run supabase/migrations/20261209000000_covers.sql in the Supabase SQL Editor.",
      );
    }
    if (msg.includes("row-level security") || msg.includes("not authorized")) {
      throw new UserError("You don't have permission to upload covers for this event.");
    }
    throw error;
  }
  return supabase.storage.from(COVER_BUCKET).getPublicUrl(path).data.publicUrl;
}

function pathOf(url: string): string | null {
  const i = url.indexOf(PUBLIC_MARKER);
  return i < 0 ? null : decodeURIComponent(url.slice(i + PUBLIC_MARKER.length).split("?")[0]);
}

/**
 * Copy a cover into another event's folder (or as a library template), so each
 * owner can replace or delete its picture without breaking the other's.
 * Returns the new public URL, or the original URL if it isn't one of ours.
 */
export async function copyCover(
  supabase: SupabaseClient,
  url: string,
  eventId: string,
  kind: "mission" | "template",
): Promise<string> {
  const from = pathOf(url);
  if (!from) return url;
  const to = `${eventId}/${kind}-${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(COVER_BUCKET).copy(from, to);
  if (error) throw error;
  return supabase.storage.from(COVER_BUCKET).getPublicUrl(to).data.publicUrl;
}

/** Best-effort delete of a cover we uploaded earlier. Ignores URLs from elsewhere. */
export async function removeCover(supabase: SupabaseClient, url: string | null | undefined) {
  if (!url) return;
  const i = url.indexOf(PUBLIC_MARKER);
  if (i < 0) return;
  const path = decodeURIComponent(url.slice(i + PUBLIC_MARKER.length).split("?")[0]);
  await supabase.storage.from(COVER_BUCKET).remove([path]).catch(() => {});
}
