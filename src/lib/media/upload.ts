import * as tus from "tus-js-client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET } from "@/lib/supabase/storage";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;

export interface UploadOptions {
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

/**
 * Small files (photos, thumbnails, posters): a plain upload with retries.
 * Goes straight from the browser to Supabase Storage, never through Vercel.
 */
export async function uploadSmall(
  supabase: SupabaseClient,
  path: string,
  blob: Blob,
  contentType: string,
  attempts = 3,
): Promise<void> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType,
      cacheControl: "31536000",
      upsert: false,
    });
    if (!error) return;
    lastError = error;
    // Duplicate means an earlier attempt actually succeeded.
    if (/already exists|duplicate/i.test(error.message)) return;
    await new Promise((r) => setTimeout(r, 500 * 2 ** i));
  }
  throw lastError instanceof Error ? lastError : new Error("Upload failed");
}

/**
 * Videos: Supabase's resumable (TUS) endpoint, so a dropped signal resumes
 * from the last 6 MB chunk instead of starting over.
 */
export function uploadResumable(
  accessToken: string,
  path: string,
  blob: Blob,
  contentType: string,
  { onProgress, signal }: UploadOptions = {},
): Promise<void> {
  return new Promise((resolve, reject) => {
    const upload = new tus.Upload(blob, {
      endpoint: `${SUPABASE_URL}/storage/v1/upload/resumable`,
      retryDelays: [0, 1000, 3000, 5000, 10000],
      headers: { authorization: `Bearer ${accessToken}`, "x-upsert": "false" },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      // Blobs have no name or date, so tus's default fingerprint collides for two clips of the
      // same size: the second would "resume" the first's upload and fail. Key on our path instead.
      fingerprint: async () => `scav-${path}`,
      metadata: {
        bucketName: BUCKET,
        objectName: path,
        contentType,
        cacheControl: "31536000",
      },
      chunkSize: 6 * 1024 * 1024, // Supabase requires exactly 6 MB
      onError: (err) => reject(err),
      onProgress: (sent, total) => onProgress?.(Math.round((sent / total) * 100)),
      onSuccess: () => resolve(),
    });
    signal?.addEventListener("abort", () => {
      upload.abort(true).catch(() => {});
      reject(new DOMException("Upload cancelled", "AbortError"));
    });
    upload.findPreviousUploads().then((previous) => {
      if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    });
  });
}
