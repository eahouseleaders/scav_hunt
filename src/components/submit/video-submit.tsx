"use client";

import { FlipIcon, VideoIcon } from "@/components/icons";
import { useEffect, useRef, useState } from "react";
import type { MissionRow } from "@/lib/types";
import { Button, ErrorBox, ProgressBar } from "@/components/ui";
import { canTranscode, frameToJpeg, pickRecorderMime, VIDEO_BITRATE, VIDEO_MAX_SECONDS } from "@/lib/media/video";
import { useSubmitMedia } from "./use-submit-media";

/**
 * Video missions, 20 s max.
 *  - Choose a clip: transcoded on the phone with Mediabunny (WebCodecs).
 *  - Record in the app: MediaRecorder at 720p / 1.5 Mbps, stops itself at 20 s.
 *    Used for capture-only missions and as the fallback when WebCodecs is missing.
 */
export function VideoSubmit({ mission, onDone }: { mission: MissionRow; onDone: () => void }) {
  const { state, reset, submitVideoFile, submitRecordedClip } = useSubmitMedia(mission);
  const inputRef = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState(false);
  const [webcodecs, setWebcodecs] = useState<boolean | null>(null);

  useEffect(() => {
    canTranscode().then(setWebcodecs);
  }, []);

  const busy = state.stage === "compressing" || state.stage === "uploading" || state.stage === "saving";
  if (state.stage === "done") {
    onDone();
    return null;
  }

  if (recording) {
    return (
      <Recorder
        onCancel={() => setRecording(false)}
        onRecorded={(blob, durationS, poster) => {
          setRecording(false);
          // A clip we recorded ourselves is already at the target size; only
          // re-transcode when the phone can and the clip isn't MP4.
          const alreadyOk = !webcodecs || blob.type.includes("mp4");
          submitRecordedClip(blob, durationS, alreadyOk, poster);
        }}
      />
    );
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
      {busy ? (
        <ProgressBar value={state.progress} label={label} />
      ) : state.stage === "queued" ? (
        <div className="bg-amber-50 p-3 text-center text-sm text-amber-900">
          Saved on this phone. It will upload as soon as you&apos;re back online.
        </div>
      ) : (
        <>
          <Button className="w-full py-4 text-lg" onClick={() => setRecording(true)}>
            <VideoIcon className="h-5 w-5" /> Record ({VIDEO_MAX_SECONDS} s max)
          </Button>
          {!mission.capture_only && webcodecs && (
            <Button variant="secondary" className="w-full" onClick={() => inputRef.current?.click()}>
              Choose a video from your phone
            </Button>
          )}
          {!mission.capture_only && webcodecs === false && (
            <p className="text-center text-xs text-zinc-500">This phone can&apos;t compress existing videos, so record in the app.</p>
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

function Recorder({
  onRecorded,
  onCancel,
}: {
  onRecorded: (blob: Blob, durationS: number, poster: Blob | null) => void;
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const posterRef = useRef<Promise<Blob | null> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");

  useEffect(() => {
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: true,
      })
      .then((stream) => {
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setReady(true);
      })
      .catch(() => setError("Camera or microphone access was refused. Allow it in your browser settings and try again."));
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setReady(false);
    };
  }, [facing]);

  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      const s = (performance.now() - startedAt.current) / 1000;
      setElapsed(s);
      if (s >= VIDEO_MAX_SECONDS) stop();
    }, 100);
    return () => clearInterval(t);
  }, [live]);

  function start() {
    const stream = streamRef.current;
    if (!stream) return;
    const mimeType = pickRecorderMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: VIDEO_BITRATE,
        audioBitsPerSecond: 96_000,
      });
    } catch {
      try {
        rec = new MediaRecorder(stream); // let the browser pick its own format
      } catch {
        setError("This phone can't record video in the browser. Choose a video from your phone instead.");
        return;
      }
    }
    chunksRef.current = [];
    posterRef.current = null;
    rec.ondataavailable = (e) => e.data.size && chunksRef.current.push(e.data);
    rec.onstop = async () => {
      const durationS = Math.min(VIDEO_MAX_SECONDS, (performance.now() - startedAt.current) / 1000);
      const blob = new Blob(chunksRef.current, { type: rec.mimeType || mimeType || "video/webm" });
      if (blob.size === 0) {
        setError("Nothing was recorded. Try again.");
        return;
      }
      const poster = (await posterRef.current?.catch(() => null)) ?? null;
      onRecorded(blob, Math.round(durationS * 100) / 100, poster);
    };
    recRef.current = rec;
    startedAt.current = performance.now();
    try {
      rec.start(250);
    } catch {
      setError("Couldn't start recording. Close other apps using the camera and try again.");
      return;
    }
    setLive(true);
    // The poster comes from the live preview about a second in: reliable on every phone,
    // unlike reading a frame back out of a freshly recorded file.
    setTimeout(() => {
      if (videoRef.current) posterRef.current = frameToJpeg(videoRef.current);
    }, 1000);
  }

  function stop() {
    const rec = recRef.current;
    // A very short clip: take the poster now instead.
    if (!posterRef.current && videoRef.current) posterRef.current = frameToJpeg(videoRef.current);
    if (rec && rec.state !== "inactive") rec.stop();
    setLive(false);
  }

  const remaining = Math.max(0, VIDEO_MAX_SECONDS - elapsed);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <video ref={videoRef} autoPlay muted playsInline className="flex-1 object-cover" />
      <div className="absolute left-0 right-0 top-0 flex items-center justify-between p-4 text-white">
        <button onClick={onCancel} className="rounded-full bg-black/50 px-3 py-1.5">Cancel</button>
        <span className={`rounded-full px-3 py-1.5 font-mono ${live ? "bg-red-600" : "bg-black/50"}`}>
          {live ? `● ${remaining.toFixed(1)} s` : `${VIDEO_MAX_SECONDS} s max`}
        </span>
        {!live && (
          <button onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))} className="rounded-full bg-black/50 px-3 py-1.5">
            <FlipIcon className="h-5 w-5" />
          </button>
        )}
      </div>
      {error && <div className="absolute inset-x-4 top-20"><ErrorBox>{error}</ErrorBox></div>}
      <div className="flex items-center justify-center p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        {live ? (
          <button onClick={stop} className="h-20 w-20 rounded-full border-4 border-white bg-red-600" aria-label="Stop" />
        ) : (
          <span className="flex flex-col items-center gap-2">
            <button
              onClick={start}
              disabled={!!error || !ready}
              className="h-20 w-20 rounded-full border-4 border-white bg-white/30 disabled:opacity-40"
              aria-label="Record"
            />
            {!ready && !error && <span className="text-sm text-white/80">Starting camera…</span>}
          </span>
        )}
      </div>
    </div>
  );
}
