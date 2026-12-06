import type { BufferTarget } from "mediabunny";
import { UserError } from "@/lib/format";

// Mediabunny is ~600 KB and only needed when a video is actually being compressed, so it is
// loaded on demand instead of shipping with every missions screen.
const loadMediabunny = () => import("mediabunny");

// Limits from docs/… → Media limits and compression.
export const VIDEO_MAX_SECONDS = 20;
const VIDEO_MAX_SECONDS_TOLERANCE = 20.5; // matches the DB check constraint
export const VIDEO_MAX_EDGE = 1280; // 720p
export const VIDEO_BITRATE = 1_500_000;
export const AUDIO_BITRATE = 96_000;
export const VIDEO_HARD_LIMIT_BYTES = 10 * 1024 * 1024;

export interface CompressedVideo {
  video: Blob;
  poster: Blob;
  durationS: number;
  ext: "mp4" | "webm";
}

export class VideoTooLongError extends UserError {
  constructor(public readonly durationS: number) {
    super(`That video is ${Math.round(durationS)} s. Trim it to ${VIDEO_MAX_SECONDS} s or less.`);
  }
}

/** Reads a clip's duration through a hidden <video>; cheap, no decoding. */
export function probeDuration(file: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => {
      const d = v.duration;
      URL.revokeObjectURL(url);
      // Some MediaRecorder WebM clips report Infinity; treat as "unknown".
      resolve(Number.isFinite(d) ? d : NaN);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that video"));
    };
    v.src = url;
  });
}

/** Grab a poster frame (~1 s in) as a JPEG blob. */
export function capturePoster(file: Blob, atSeconds = 1): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.playsInline = true;
    const fail = (msg: string) => {
      URL.revokeObjectURL(url);
      reject(new Error(msg));
    };
    v.onloadedmetadata = () => {
      const t = Number.isFinite(v.duration) ? Math.min(atSeconds, Math.max(0, v.duration - 0.1)) : 0;
      v.currentTime = t;
    };
    v.onseeked = () => {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * scale);
      canvas.height = Math.round(v.videoHeight * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return fail("Canvas unavailable");
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (b) => {
          URL.revokeObjectURL(url);
          if (b) resolve(b);
          else fail("Could not capture a poster frame");
        },
        "image/jpeg",
        0.8,
      );
    };
    v.onerror = () => fail("Could not read that video");
    v.src = url;
  });
}

/** True when this browser can transcode to H.264 with WebCodecs. */
export async function canTranscode(): Promise<boolean> {
  if (typeof VideoEncoder === "undefined") return false;
  try {
    const { canEncodeVideo } = await loadMediabunny();
    return await canEncodeVideo("avc", { width: 1280, height: 720, bitrate: VIDEO_BITRATE });
  } catch {
    return false;
  }
}

/**
 * Transcode on the phone to 720p H.264 / AAC MP4 at ~1.5 Mbps.
 * Hardware-accelerated through WebCodecs; a 20 s clip takes a few seconds.
 * Re-encoding also strips the original file's metadata.
 */
export async function compressVideo(
  file: Blob,
  onProgress?: (pct: number) => void,
): Promise<CompressedVideo> {
  const probed = await probeDuration(file);
  if (Number.isFinite(probed) && probed > VIDEO_MAX_SECONDS_TOLERANCE) {
    throw new VideoTooLongError(probed);
  }

  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } = await loadMediabunny();
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const durationS = Number.isFinite(probed) ? probed : await input.computeDuration();
  if (durationS > VIDEO_MAX_SECONDS_TOLERANCE) throw new VideoTooLongError(durationS);

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new BufferTarget(),
  });

  const conversion = await Conversion.init({
    input,
    output,
    video: {
      codec: "avc",
      width: VIDEO_MAX_EDGE,
      height: VIDEO_MAX_EDGE,
      fit: "contain",
      bitrate: VIDEO_BITRATE,
      frameRate: 30,
      forceTranscode: true,
    },
    audio: {
      codec: "aac",
      bitrate: AUDIO_BITRATE,
      numberOfChannels: 1,
      forceTranscode: true,
    },
    trim: { start: 0, end: Math.min(durationS, VIDEO_MAX_SECONDS) },
    tags: {},
    showWarnings: false,
  });
  if (!conversion.isValid) {
    throw new UserError("This phone can't compress that video. Try recording in the app instead.");
  }
  conversion.onProgress = (p) => onProgress?.(Math.round(p * 100));
  await conversion.execute();

  const buffer = (output.target as BufferTarget).buffer;
  if (!buffer) throw new UserError("Compression produced no output");
  const video = new Blob([buffer], { type: "video/mp4" });
  if (video.size > VIDEO_HARD_LIMIT_BYTES) {
    throw new UserError("That video is still too large after compression. Try a shorter clip.");
  }

  const poster = await capturePoster(video);
  return { video, poster, durationS: Math.min(durationS, VIDEO_MAX_SECONDS), ext: "mp4" };
}

/**
 * Fallback for phones without WebCodecs: trust a MediaRecorder clip the app
 * recorded itself at 720p / 1.5 Mbps, capped at 20 s by the recorder.
 */
export async function wrapRecordedClip(blob: Blob, durationS: number): Promise<CompressedVideo> {
  if (durationS > VIDEO_MAX_SECONDS_TOLERANCE) throw new VideoTooLongError(durationS);
  if (blob.size > VIDEO_HARD_LIMIT_BYTES) {
    throw new UserError("That recording is too large. Try again with a shorter clip.");
  }
  const poster = await capturePoster(blob);
  const ext = blob.type.includes("mp4") ? "mp4" : "webm";
  return { video: blob, poster, durationS, ext };
}

/** Preferred MediaRecorder MIME type for in-app recording. */
export function pickRecorderMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c));
}
