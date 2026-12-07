"use client";

import { FeedIcon, VideoIcon } from "@/components/icons";
import { useEffect, useRef, useState } from "react";
import type { MissionRow } from "@/lib/types";
import { Button, ErrorBox, ProgressBar } from "@/components/ui";
import { canTranscode, VIDEO_MAX_SECONDS } from "@/lib/media/video";
import { useSubmitMedia } from "./use-submit-media";

/**
 * Video missions, 20 s max. The phone's own camera app records the clip (in-app
 * recording was unreliable on some phones), or the player picks an existing video.
 * Clips are compressed on the phone with WebCodecs when it can; otherwise short
 * MP4/WebM clips are uploaded as they are.
 */
export function VideoSubmit({ mission, onDone }: { mission: MissionRow; onDone: () => void }) {
  const { state, reset, submitVideoFile } = useSubmitMedia(mission);
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraAppRef = useRef<HTMLInputElement>(null);
  const [webcodecs, setWebcodecs] = useState<boolean | null>(null);

  useEffect(() => {
    canTranscode().then(setWebcodecs);
  }, []);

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
          if (f) submitVideoFile(f);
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
          if (f) submitVideoFile(f);
        }}
      />
      {busy ? (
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
      <p className="text-center text-xs text-zinc-500">Videos are capped at {VIDEO_MAX_SECONDS} seconds and compressed before upload.</p>
      {state.stage === "error" && (
        <>
          <ErrorBox>{state.error}</ErrorBox>
          <Button variant="secondary" className="w-full" onClick={reset}>Try again</Button>
        </>
      )}
    </div>
  );
}
