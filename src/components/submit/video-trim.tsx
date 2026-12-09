"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui";
import { PlayIcon } from "@/components/icons";
import { clampTrim, VIDEO_MAX_SECONDS, type TrimWindow } from "@/lib/media/video";

/** "0:18". Rounded to the nearest second, so it agrees with the length shown beside it. */
const clock = (s: number) => {
  const whole = Math.round(s);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};
/** "14 s", or "4.5 s" when it isn't a whole number. */
const seconds = (s: number) => `${Math.round(s * 10) / 10} s`;

/**
 * Shown after a player records or picks a video, before it is compressed.
 * A clip longer than the limit must be cut down here: the player drags two handles to
 * pick the part to keep (at most 20 s). A shorter clip can be sent as it is, or trimmed.
 */
export function VideoTrim({
  url,
  durationS,
  onUse,
  onCancel,
}: {
  /** Object URL of the picked file. The caller makes it and revokes it. */
  url: string;
  durationS: number;
  /** The part to keep, or null to send the whole clip. */
  onUse: (trim: TrimWindow | null) => void;
  onCancel: () => void;
}) {
  const tooLong = durationS > VIDEO_MAX_SECONDS;
  const [trimming, setTrimming] = useState(tooLong);
  const [win, setWin] = useState<TrimWindow>(() => clampTrim({ start: 0, end: Math.min(durationS, VIDEO_MAX_SECONDS) }, durationS));
  const [noPreview, setNoPreview] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  // While "Play selection" runs, playback stops at this time.
  const stopAt = useRef<number | null>(null);

  const seek = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    stopAt.current = null;
    v.pause();
    v.currentTime = t;
  };
  const move = (which: "start" | "end", value: number) => {
    const next = clampTrim({ ...win, [which]: value }, durationS, which);
    setWin(next);
    // Show the frame at the handle being dragged.
    seek(which === "start" ? next.start : next.end);
  };
  const playSelection = () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = win.start;
    stopAt.current = win.end;
    void v.play().catch(() => {});
  };

  const length = win.end - win.start;
  const pct = (t: number) => `${(t / durationS) * 100}%`;

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-zinc-800">
        {tooLong
          ? `This video is ${clock(durationS)} long. Pick the ${VIDEO_MAX_SECONDS} seconds to keep.`
          : trimming
            ? "Drag the handles to choose the part to keep."
            : "Check your video, then send it."}
      </p>

      {noPreview ? (
        <p className="rounded-md bg-zinc-100 p-3 text-center text-sm text-zinc-600">
          This phone can&apos;t preview that video here. {trimming ? "You can still choose the part to keep." : "You can still send it."}
        </p>
      ) : (
        <video
          ref={videoRef}
          src={url}
          controls
          playsInline
          preload="metadata"
          className="max-h-[45vh] w-full max-w-full rounded-md bg-black"
          onError={() => setNoPreview(true)}
          onTimeUpdate={(e) => {
            if (stopAt.current !== null && e.currentTarget.currentTime >= stopAt.current) {
              e.currentTarget.pause();
              stopAt.current = null;
            }
          }}
        />
      )}

      {trimming && (
        <>
          <div className="trim-range relative h-11" role="group" aria-label="Part of the video to keep">
            <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-zinc-200" />
            <div
              className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-brand-600"
              style={{ left: pct(win.start), right: `calc(100% - ${pct(win.end)})` }}
            />
            <input
              type="range"
              min={0}
              max={durationS}
              step={0.1}
              value={win.start}
              onChange={(e) => move("start", Number(e.target.value))}
              aria-label="Start"
              aria-valuetext={clock(win.start)}
            />
            <input
              type="range"
              min={0}
              max={durationS}
              step={0.1}
              value={win.end}
              onChange={(e) => move("end", Number(e.target.value))}
              aria-label="End"
              aria-valuetext={clock(win.end)}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm tabular-nums text-zinc-700" aria-live="polite">
              <span className="font-bold">
                {clock(win.start)} – {clock(win.end)}
              </span>{" "}
              ({seconds(length)})
            </p>
            {!noPreview && (
              <Button type="button" variant="ghost" className="px-3 py-2 text-sm" onClick={playSelection}>
                <PlayIcon className="h-4 w-4" /> Play selection
              </Button>
            )}
          </div>
        </>
      )}

      <Button className="w-full py-4 text-lg" onClick={() => onUse(trimming ? win : null)}>
        {trimming ? "Use this clip" : "Send this video"}
      </Button>
      <div className="flex gap-2">
        {!trimming && (
          <Button variant="secondary" className="flex-1" onClick={() => setTrimming(true)}>
            Trim
          </Button>
        )}
        <Button variant="ghost" className="flex-1" onClick={onCancel}>
          Choose another video
        </Button>
      </div>
    </div>
  );
}
