"use client";

import { DownloadIcon, XIcon } from "@/components/icons";
import { useState } from "react";
import { useSupabase } from "@/lib/supabase/client";
import { BUCKET } from "@/lib/supabase/storage";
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
  // Sign this one path ourselves only when the parent's batch doesn't have it yet (or failed).
  const batched = path ? urls?.[path] : undefined;
  const own = useSignedUrls(batched ? [] : [path]);
  const src = batched ?? (path ? own.data?.[path] : undefined);
  if (!src) {
    const failed = own.isError || (own.isSuccess && !!path && !own.data?.[path]);
    return (
      <div className={cx("flex items-center justify-center bg-zinc-100 text-zinc-400", className)}>
        {failed ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              own.refetch();
            }}
            className="rounded-md bg-white/80 px-3 py-1.5 text-xs font-semibold text-zinc-600"
          >
            Tap to retry
          </button>
        ) : (
          <Spinner className="h-5 w-5" />
        )}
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
export function MediaViewer({
  submission,
  onClose,
  filename,
}: {
  submission: SubmissionRow | null;
  onClose: () => void;
  /** Suggested download name, without extension. */
  filename?: string;
}) {
  const supabase = useSupabase();
  const path = submission?.media_path ?? null;
  const { data } = useSignedUrls([path]);
  const src = path ? data?.[path] : undefined;
  const [downloading, setDownloading] = useState(false);
  if (!submission) return null;

  async function download(e: React.MouseEvent) {
    e.stopPropagation();
    if (!path || downloading) return;
    setDownloading(true);
    try {
      // A signed URL with `download` makes the browser save the file instead of opening it.
      const ext = path.split(".").pop() ?? "jpg";
      const name = `${(filename ?? "submission").replace(/[^\w.-]+/g, "_")}.${ext}`;
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300, { download: name });
      if (error || !data) throw error ?? new Error("no url");
      const a = document.createElement("a");
      a.href = data.signedUrl;
      a.download = name;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      console.error("[scav] download failed:", err);
      alert("Couldn't download that file. Please contact your house leader to resolve the issue.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black" onClick={onClose}>
      <div className="absolute right-3 top-3 z-10 flex gap-2">
        {path && (
          <button onClick={download} disabled={downloading} className="bg-black/60 px-3 py-1.5 text-white disabled:opacity-50" aria-label="Download">
            {downloading ? "…" : <span className="inline-flex items-center gap-1"><DownloadIcon className="h-4 w-4" /> Save</span>}
          </button>
        )}
        <button className="bg-black/60 px-3 py-1.5 text-white" aria-label="Close"><XIcon className="h-5 w-5" /></button>
      </div>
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
