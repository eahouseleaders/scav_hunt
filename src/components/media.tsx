"use client";

import { useState } from "react";
import { useSignedUrls } from "@/lib/supabase/storage";
import type { SubmissionRow } from "@/lib/types";
import { cx, Spinner } from "./ui";

/** An image from the private bucket, via a signed URL. */
export function SignedImage({
  path,
  alt,
  className,
  urls,
}: {
  path: string | null;
  alt: string;
  className?: string;
  /** Pre-signed map from useSignedUrls, when the parent batched them. */
  urls?: Record<string, string>;
}) {
  const own = useSignedUrls(urls ? [] : [path]);
  const src = path ? (urls ?? own.data ?? {})[path] : undefined;
  if (!src) {
    return (
      <div className={cx("flex items-center justify-center bg-zinc-100 text-zinc-400", className)}>
        <Spinner className="h-5 w-5" />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} loading="lazy" />;
}

/**
 * Full-screen viewer: loads the full photo, or plays the video, only on tap.
 * This is what keeps bandwidth down (see the plan's Cost section).
 */
export function MediaViewer({ submission, onClose }: { submission: SubmissionRow | null; onClose: () => void }) {
  const path = submission?.media_path ?? null;
  const { data } = useSignedUrls([path]);
  const src = path ? data?.[path] : undefined;
  if (!submission) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black" onClick={onClose}>
      <button className="absolute right-3 top-3 z-10 rounded-full bg-black/60 px-3 py-1.5 text-white" aria-label="Close">
        ✕
      </button>
      <div className="flex flex-1 items-center justify-center" onClick={(e) => e.stopPropagation()}>
        {!src ? (
          <Spinner className="h-8 w-8 text-white" />
        ) : submission.media_type === "video" ? (
          <video src={src} controls autoPlay playsInline className="max-h-full max-w-full" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="max-h-full max-w-full object-contain" />
        )}
      </div>
      {submission.text_answer && (
        <p className="bg-black/70 p-4 text-center text-white">{submission.text_answer}</p>
      )}
    </div>
  );
}

export function useViewer() {
  const [current, setCurrent] = useState<SubmissionRow | null>(null);
  return { current, open: setCurrent, close: () => setCurrent(null) };
}
