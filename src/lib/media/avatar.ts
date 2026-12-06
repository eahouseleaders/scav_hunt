import imageCompression from "browser-image-compression";
import type { SupabaseClient } from "@supabase/supabase-js";
import { UserError } from "@/lib/format";

export const AVATAR_BUCKET = "avatars";
const PUBLIC_MARKER = `/object/public/${AVATAR_BUCKET}/`;

/**
 * Shrink a picture to a 320 px JPEG, upload it to the player's own folder in
 * the public avatars bucket, and set it as their profile picture on every
 * event they're in. Returns the public URL.
 */
export async function uploadAvatar(supabase: SupabaseClient, uid: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new UserError("Choose a photo (JPEG, PNG, HEIC or WebP).");

  const jpeg = await imageCompression(file, {
    maxWidthOrHeight: 320,
    initialQuality: 0.8,
    fileType: "image/jpeg",
    useWebWorker: true,
    maxSizeMB: 0.15,
    preserveExif: false,
  });

  const path = `${uid}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, jpeg, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) {
    if (error.message.toLowerCase().includes("bucket not found")) {
      throw new UserError("Profile pictures aren't set up yet. Ask the host to finish setting up the hunt.");
    }
    throw error;
  }
  const url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
  const { error: rpcError } = await supabase.rpc("set_my_avatar", { p_url: url });
  if (rpcError) {
    await supabase.storage.from(AVATAR_BUCKET).remove([path]).catch(() => {});
    throw rpcError;
  }
  return url;
}

/** Clear the profile picture and delete the file (best effort). */
export async function clearAvatar(supabase: SupabaseClient, url: string | null) {
  const { error } = await supabase.rpc("set_my_avatar", { p_url: null });
  if (error) throw error;
  await removeAvatarFile(supabase, url);
}

export async function removeAvatarFile(supabase: SupabaseClient, url: string | null | undefined) {
  if (!url) return;
  const i = url.indexOf(PUBLIC_MARKER);
  if (i < 0) return;
  const path = decodeURIComponent(url.slice(i + PUBLIC_MARKER.length).split("?")[0]);
  await supabase.storage.from(AVATAR_BUCKET).remove([path]).catch(() => {});
}
