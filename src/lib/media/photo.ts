import imageCompression from "browser-image-compression";
import { UserError } from "@/lib/format";

// Limits from docs/… → Media limits and compression.
export const PHOTO_MAX_EDGE = 1600;
export const PHOTO_QUALITY = 0.75;
export const THUMB_MAX_EDGE = 400;
export const PHOTO_HARD_LIMIT_BYTES = 3 * 1024 * 1024;

export interface CompressedPhoto {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
}

/**
 * Resize + re-encode to JPEG in a web worker, and make a thumbnail.
 * browser-image-compression drops EXIF (so no GPS leaves the phone) and
 * applies the EXIF orientation first, so the output is upright.
 * JPEG rather than WebP: Safari can't encode WebP from a canvas.
 */
export async function compressPhoto(
  file: File | Blob,
  onProgress?: (pct: number) => void,
): Promise<CompressedPhoto> {
  const input = file instanceof File ? file : new File([file], "photo.jpg", { type: file.type || "image/jpeg" });

  const full = await imageCompression(input, {
    maxWidthOrHeight: PHOTO_MAX_EDGE,
    initialQuality: PHOTO_QUALITY,
    fileType: "image/jpeg",
    useWebWorker: true,
    maxSizeMB: 1.5,
    preserveExif: false,
    onProgress: (p) => onProgress?.(Math.round(p * 0.8)),
  });

  const thumb = await imageCompression(full, {
    maxWidthOrHeight: THUMB_MAX_EDGE,
    initialQuality: 0.7,
    fileType: "image/jpeg",
    useWebWorker: true,
    preserveExif: false,
  });
  onProgress?.(100);

  if (full.size > PHOTO_HARD_LIMIT_BYTES) {
    throw new UserError("That photo is still too large after compression. Try a different one.");
  }

  const { width, height } = await imageSize(full);
  return { full, thumb, width, height };
}

/** Make a 400 px JPEG thumbnail from any image/canvas-drawable blob. */
export async function makeThumbnail(blob: Blob): Promise<Blob> {
  return imageCompression(new File([blob], "thumb.jpg", { type: blob.type || "image/jpeg" }), {
    maxWidthOrHeight: THUMB_MAX_EDGE,
    initialQuality: 0.7,
    fileType: "image/jpeg",
    useWebWorker: true,
    preserveExif: false,
  });
}

function imageSize(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the photo"));
    };
    img.src = url;
  });
}
