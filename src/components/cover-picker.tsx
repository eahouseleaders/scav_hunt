"use client";

import { useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { removeCover, uploadCover } from "@/lib/media/cover";
import { errorMessage } from "@/lib/format";
import { Button, ErrorBox, Spinner } from "./ui";
import { ImageIcon } from "./icons";

/**
 * Optional cover image for a mission or event. Uploads as soon as a file is
 * chosen and reports the public URL; the parent decides when to save it.
 * Files uploaded here and then replaced or removed before saving are cleaned up.
 */
export function CoverPicker({
  supabase,
  eventId,
  kind,
  value,
  onChange,
  label = "Cover image (optional)",
  hint,
}: {
  supabase: SupabaseClient;
  eventId: string;
  kind: "event" | "mission";
  value: string;
  onChange: (url: string) => void;
  label?: string;
  hint?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const uploaded = useRef<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function drop(url: string) {
    // Only delete files this picker uploaded in this session; saved covers are the parent's to clean up.
    if (uploaded.current.delete(url)) await removeCover(supabase, url);
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const url = await uploadCover(supabase, eventId, kind, file);
      uploaded.current.add(url);
      if (value) await drop(value);
      onChange(url);
    } catch (err) {
      setError(errorMessage(err, "Couldn't upload that image. Try a different one."));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-bold text-zinc-700">{label}</span>
      <div className="flex items-center gap-3">
        <div className="relative flex aspect-video w-36 shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed border-zinc-400 bg-zinc-50 text-zinc-400">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="Cover preview" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-7 w-7" />
          )}
          {busy && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-brand-600">
              <Spinner />
            </div>
          )}
        </div>
        <div className="flex flex-col items-start gap-2">
          <Button type="button" variant="secondary" className="px-3 py-2 text-sm" disabled={busy} onClick={() => input.current?.click()}>
            {value ? "Replace image" : "Choose image"}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              className="px-3 py-1.5 text-sm"
              disabled={busy}
              onClick={async () => {
                await drop(value);
                onChange("");
              }}
            >
              Remove
            </Button>
          )}
        </div>
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {hint && <p className="mt-1 text-xs text-zinc-500">{hint}</p>}
      {error && (
        <div className="mt-2">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}
    </div>
  );
}
