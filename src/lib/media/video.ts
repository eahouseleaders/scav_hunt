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

/** The part of a clip to keep, in seconds from its start. */
export interface TrimWindow {
  start: number;
  end: number;
}

/** Shortest clip the trim step lets a player keep. */
export const TRIM_MIN_SECONDS = 1;

/**
 * Makes a trim window safe to hand to the encoder: inside the clip, at least
 * TRIM_MIN_SECONDS long where the clip allows, and never longer than VIDEO_MAX_SECONDS.
 * `moved` says which end the player dragged, so the other end is the one that gives way.
 */
export function clampTrim(w: TrimWindow, durationS: number, moved: "start" | "end" = "end"): TrimWindow {
  const d = Math.max(0, durationS);
  const min = Math.min(TRIM_MIN_SECONDS, d);
  let start = Math.min(Math.max(0, w.start), d);
  let end = Math.min(Math.max(0, w.end), d);
  if (moved === "start") {
    start = Math.min(start, d - min);
    if (end - start < min) end = start + min;
    if (end - start > VIDEO_MAX_SECONDS) end = start + VIDEO_MAX_SECONDS;
  } else {
    end = Math.max(end, min);
    if (end - start < min) start = end - min;
    if (end - start > VIDEO_MAX_SECONDS) start = end - VIDEO_MAX_SECONDS;
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return { start: round(Math.max(0, start)), end: round(Math.min(d, end)) };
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

/** Draw a <video>'s current frame to a JPEG, at most 800 px on the long edge. Null if no frame yet. */
export function frameToJpeg(v: HTMLVideoElement): Promise<Blob | null> {
  if (!v.videoWidth || !v.videoHeight) return Promise.resolve(null);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
  canvas.width = Math.max(1, Math.round(v.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(v.videoHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b && b.size > 0 ? b : null), "image/jpeg", 0.8));
}

/**
 * Grab a poster frame (~1 s in) as a JPEG blob. Waits for a decoded frame and
 * gives up after a few seconds: some phones never report a frame for a fresh
 * recording, and a missing poster must not cost the player their upload.
 */
export function capturePoster(file: Blob, atSeconds = 1, timeoutMs = 6000): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.playsInline = true;
    let done = false;
    const finish = (b: Blob | null, msg = "Could not capture a poster frame") => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      v.removeAttribute("src");
      v.load();
      URL.revokeObjectURL(url);
      if (b) resolve(b);
      else reject(new Error(msg));
    };
    const timer = setTimeout(() => finish(null, "Timed out reading a poster frame"), timeoutMs);
    const grab = () => {
      if (!v.videoWidth) return; // no frame decoded yet; wait for the next event
      void frameToJpeg(v).then((b) => (b ? finish(b) : undefined));
    };
    v.onloadedmetadata = () => {
      const t = Number.isFinite(v.duration) ? Math.min(atSeconds, Math.max(0, v.duration - 0.1)) : 0;
      // Seeking to where we already are fires no "seeked" on some browsers, so nudge off zero.
      v.currentTime = t > 0 ? t : 0.001;
    };
    v.onseeked = grab;
    v.onloadeddata = grab;
    v.oncanplay = grab;
    v.onerror = () => finish(null, "Could not read that video");
    v.src = url;
  });
}

/** A plain navy 16:9 poster with a play symbol, used when no frame can be read. */
export function placeholderPoster(): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 450;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#001F30";
  ctx.fillRect(0, 0, 800, 450);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(360, 165);
  ctx.lineTo(360, 285);
  ctx.lineTo(460, 225);
  ctx.closePath();
  ctx.fill();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas unavailable"))), "image/jpeg", 0.8),
  );
}

/** A poster for this clip, falling back to the placeholder rather than failing. */
export async function posterFor(file: Blob): Promise<Blob> {
  try {
    return await capturePoster(file);
  } catch (err) {
    console.warn("[scav] poster frame unavailable, using placeholder:", err);
    return placeholderPoster();
  }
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
 *
 * With `trim`, only that part of the clip is kept, so the clip itself may be any length.
 * Without it, a clip longer than the limit is refused.
 */
export async function compressVideo(
  file: Blob,
  onProgress?: (pct: number) => void,
  givenPoster?: Blob | null,
  trim?: TrimWindow,
): Promise<CompressedVideo> {
  const probed = await probeDuration(file);
  if (!trim && Number.isFinite(probed) && probed > VIDEO_MAX_SECONDS_TOLERANCE) {
    throw new VideoTooLongError(probed);
  }

  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } = await loadMediabunny();
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const durationS = Number.isFinite(probed) ? probed : await input.computeDuration();
  if (!trim && durationS > VIDEO_MAX_SECONDS_TOLERANCE) throw new VideoTooLongError(durationS);
  // The window is clamped again here, so the 20 s cap holds whatever the caller passes.
  const keep = trim ? clampTrim(trim, durationS) : { start: 0, end: Math.min(durationS, VIDEO_MAX_SECONDS) };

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
    trim: keep,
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

  const poster = givenPoster ?? (await posterFor(video));
  return { video, poster, durationS: Math.min(keep.end - keep.start, VIDEO_MAX_SECONDS), ext: "mp4" };
}

/**
 * Fallback for phones without WebCodecs: trust a MediaRecorder clip the app
 * recorded itself at 720p / 1.5 Mbps, capped at 20 s by the recorder.
 */
export async function wrapRecordedClip(blob: Blob, durationS: number, givenPoster?: Blob | null): Promise<CompressedVideo> {
  if (durationS > VIDEO_MAX_SECONDS_TOLERANCE) throw new VideoTooLongError(durationS);
  if (blob.size > VIDEO_HARD_LIMIT_BYTES) {
    throw new UserError("That recording is too large. Try again with a shorter clip.");
  }
  const poster = givenPoster ?? (await posterFor(blob));
  const ext = blob.type.includes("mp4") ? "mp4" : "webm";
  return { video: blob, poster, durationS, ext };
}

/**
 * A video chosen or shot with the phone's own camera app. Transcoded when the phone
 * can (WebCodecs); otherwise an MP4/WebM that is already short and small enough is
 * uploaded as it is, so phones without WebCodecs can still take part.
 * `trim` only applies on phones that can transcode; the others can't cut a clip.
 */
export async function prepareVideoFile(file: Blob, onProgress?: (pct: number) => void, trim?: TrimWindow): Promise<CompressedVideo> {
  if (await canTranscode()) return compressVideo(file, onProgress, undefined, trim);
  const type = file.type.toLowerCase();
  if (!/mp4|webm/.test(type)) {
    throw new UserError("This phone can't convert that video. Record it in the app, or use an MP4 under 10 MB.");
  }
  const durationS = await probeDuration(file).catch(() => NaN);
  if (!Number.isFinite(durationS)) throw new UserError("Couldn't read that video. Try recording in the app.");
  if (durationS > VIDEO_MAX_SECONDS_TOLERANCE) throw new VideoTooLongError(durationS);
  if (file.size > VIDEO_HARD_LIMIT_BYTES) {
    throw new UserError("That video is over 10 MB and this phone can't compress it. Record a shorter clip in the app.");
  }
  const poster = await posterFor(file);
  return { video: file, poster, durationS: Math.round(durationS * 100) / 100, ext: type.includes("webm") ? "webm" : "mp4" };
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
