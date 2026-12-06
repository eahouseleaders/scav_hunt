"use client";

import { useRef } from "react";
import type { MissionRow } from "@/lib/types";
import { Button, ErrorBox, ProgressBar } from "@/components/ui";
import { useSubmitMedia } from "./use-submit-media";

export function PhotoSubmit({ mission, onDone }: { mission: MissionRow; onDone: () => void }) {
  const { state, reset, submitPhoto } = useSubmitMedia(mission);
  const inputRef = useRef<HTMLInputElement>(null);

  const busy = state.stage === "compressing" || state.stage === "uploading" || state.stage === "saving";
  if (state.stage === "done") {
    onDone();
    return null;
  }

  return (
    <div className="space-y-3">
      {/* capture="environment" opens the camera on phones; for capture-only
          missions the browser still shows only the camera, no gallery. */}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        {...(mission.capture_only ? { capture: "environment" as const } : {})}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) submitPhoto(f);
        }}
      />
      {busy ? (
        <ProgressBar
          value={state.progress}
          label={state.stage === "compressing" ? "Compressing photo…" : state.stage === "uploading" ? "Uploading…" : "Saving…"}
        />
      ) : (
        <Button className="w-full py-4 text-lg" onClick={() => inputRef.current?.click()}>
          📷 {mission.capture_only ? "Snap evidence" : "Snap or choose a photo"}
        </Button>
      )}
      {mission.capture_only && <p className="text-center text-xs text-zinc-500">Camera only for this mission: no uploads from your camera roll.</p>}
      {state.stage === "error" && (
        <>
          <ErrorBox>{state.error}</ErrorBox>
          <Button variant="secondary" className="w-full" onClick={reset}>Try again</Button>
        </>
      )}
    </div>
  );
}
