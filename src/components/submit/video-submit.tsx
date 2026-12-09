"use client";

import { FeedIcon, VideoIcon } from "@/components/icons";
import { useEffect, useRef, useState } from "react";
import type { MissionRow } from "@/lib/types";
import { Button, ErrorBox, ProgressBar } from "@/components/ui";
import { canTranscode, probeDuration, VIDEO_MAX_SECONDS, type TrimWindow } from "@/lib/media/video";
import { useSubmitMedia } from "./use-submit-media";
import { VideoTrim } from "./video-trim";

/**
 * Video missions, 20 s max. The phone's own camera app records the clip (in-app
 * recording was unreliable on some phones), or the player picks an existing video.
 * Clips are compressed on the phone with WebCodecs when it can; otherwise short
 * MP4/WebM clips are uploaded as they are.
 *
 * On phones that can compress, the picked clip goes to a trim step first: a clip of any
 * length can be recorded and the player keeps up to 20 s of it. Phones that can't
 * compress skip that step and behave as before (the clip itself must be short).
 */
export function VideoSubmit({ mission, onDone }: { mission: MissionRow; onDone: () => void }) {
  const { state, reset, submitVideoFile } = useSubmitMedia(mission);
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraAppRef = useRef<HTMLInputElement>(null);
  const [webcodecs, setWebcodecs] = useState<boolean | null>(null);
  // The clip waiting in the trim step.
  const [picked, setPicked] = useState<{ file: File; durationS: number; url: string } | null>(null);
  const pickedUrl = useRef<string | null>(null);

  useEffect(() => {
    canTranscode().then(setWebcodecs);
  }, []);
  // Free the preview if the sheet closes while the trim step is open.
  useEffect(
    () => () => {
      if (pickedUrl.current) URL.revokeObjectURL(pickedUrl.current);
    },
    [],
  );

  const closeTrim = () => {
    if (pickedUrl.current) URL.revokeObjectURL(pickedUrl.current);
    pickedUrl.current = null;
    setPicked(null);
  };

  /** A clip came back from the camera app or the gallery. */
  async function onFile(file: File) {
    // No trimming without WebCodecs, or when the phone can't tell how long the clip is.
    if (!(await canTranscode())) return submitVideoFile(file);
    const durationS = await probeDuration(file).catch(() => NaN);
    if (!Number.isFinite(durationS) || durationS <= 0) return submitVideoFile(file);
    const url = URL.createObjectURL(file);
    pickedUrl.current = url;
    setPicked({ file, durationS, url });
  }

  function sendClip(trim: TrimWindow | null) {
    if (!picked) return;
    const { file } = picked;
    closeTrim();
    void submitVideoFile(file, trim ?? undefined);
  }

  const busy = state.stage === "compressing" || state.stage === "uploading" || state.stage === "saving";
  if (state.stage === "done") {
    onDone();
    return null;
  }

  const label =
    state.stage === "compressing" ? "Compressing video…" : state.stage === "uploading" ? "Uploading…" : "Saving…";

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void onFile(f);
        }}
      />
      {/* The phone's camera app records the clip and hands it back as a file. */}
      <input
        ref={cameraAppRef}
        type="file"
        accept="video/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void onFile(f);
        }}
      />
      {picked && !busy ? (
        <VideoTrim url={picked.url} durationS={picked.durationS} onUse={sendClip} onCancel={closeTrim} />
      ) : busy ? (
        <ProgressBar value={state.progress} label={label} />
      ) : state.stage === "queued" ? (
        <div className="bg-amber-50 p-3 text-center text-sm text-amber-900">
          Saved on this phone. It will upload as soon as you&apos;re back online.
        </div>
      ) : (
        <>
          <Button className="w-full py-4 text-lg" onClick={() => cameraAppRef.current?.click()}>
            <VideoIcon className="h-5 w-5" /> Record with your camera
          </Button>
          {!mission.capture_only && (
            <Button variant="secondary" className="w-full" onClick={() => inputRef.current?.click()}>
              <FeedIcon className="h-5 w-5" /> Choose a video from your phone
            </Button>
          )}
          {mission.capture_only && (
            <p className="text-center text-xs text-zinc-500">Camera only for this mission: no uploads from your camera roll.</p>
          )}
          {webcodecs === false && (
            <p className="text-center text-xs text-zinc-500">
              This phone can&apos;t compress videos itself, so keep clips short: under {VIDEO_MAX_SECONDS} s and 10 MB.
            </p>
          )}
        </>
      )}
      {!picked && (
        <p className="text-center text-xs text-zinc-500">
          {webcodecs === false
            ? `Videos are capped at ${VIDEO_MAX_SECONDS} seconds.`
            : `Record any length, then pick the ${VIDEO_MAX_SECONDS} seconds to keep. Videos are compressed before upload.`}
        </p>
      )}
      {state.stage === "error" && (
        <>
          <ErrorBox>{state.error}</ErrorBox>
          <Button variant="secondary" className="w-full" onClick={reset}>Try again</Button>
        </>
      )}
    </div>
  );
}
