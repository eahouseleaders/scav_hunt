"use client";

import { CameraIcon, FeedIcon } from "@/components/icons";
import { useRef } from "react";
import type { MissionRow } from "@/lib/types";
import { Button, ErrorBox, ProgressBar } from "@/components/ui";
import { useSubmitMedia } from "./use-submit-media";

/**
 * Photo missions: take a photo with the camera, or (unless the mission is
 * camera-only) choose one from the gallery. Two separate inputs so the choice
 * is explicit on every phone, not left to the browser's chooser.
 */
export function PhotoSubmit({ mission, onDone }: { mission: MissionRow; onDone: () => void }) {
  const { state, reset, submitPhoto } = useSubmitMedia(mission);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const busy = state.stage === "compressing" || state.stage === "uploading" || state.stage === "saving";
  if (state.stage === "done") {
    onDone();
    return null;
  }

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) submitPhoto(f);
  };

  return (
    <div className="space-y-3">
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} />
      <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={onPick} />

      {busy ? (
        <ProgressBar
          value={state.progress}
          label={state.stage === "compressing" ? "Compressing photo…" : state.stage === "uploading" ? "Uploading…" : "Saving…"}
        />
      ) : state.stage === "queued" ? (
        <div className="bg-amber-50 p-3 text-center text-sm text-amber-900">
          Saved on this phone. It will upload as soon as you&apos;re back online.
        </div>
      ) : (
        <>
          <Button className="w-full py-4 text-lg" onClick={() => cameraRef.current?.click()}>
            <CameraIcon className="h-5 w-5" /> Take a photo
          </Button>
          {!mission.capture_only && (
            <Button variant="secondary" className="w-full" onClick={() => galleryRef.current?.click()}>
              <FeedIcon className="h-5 w-5" /> Choose from gallery
            </Button>
          )}
        </>
      )}
      {mission.capture_only && !busy && (
        <p className="text-center text-xs text-zinc-500">Camera only for this mission: no uploads from your camera roll.</p>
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
