"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { keys, useEventContext } from "./event-context";
import { clearAvatar, removeAvatarFile, uploadAvatar } from "@/lib/media/avatar";
import { errorMessage } from "@/lib/format";
import { Avatar } from "./avatar";
import { Spinner } from "./ui";
import { CameraIcon } from "./icons";

/** The player's own avatar on the Me page: tap to choose or take a new photo. */
export function AvatarPicker() {
  const { identity, event, player } = useEventContext();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: keys.player(event.id, identity.uid) }),
      qc.invalidateQueries({ queryKey: keys.players(event.id) }),
    ]);
  }

  async function choose(file: File | undefined) {
    if (!file || !identity.uid) return;
    const old = player.avatar_url;
    const local = URL.createObjectURL(file);
    setPreview(local);
    setBusy(true);
    setError(null);
    try {
      await uploadAvatar(identity.supabase, identity.uid, file);
      await refresh();
      await removeAvatarFile(identity.supabase, old);
    } catch (err) {
      setError(errorMessage(err, "Couldn't save your picture. Try again."));
    } finally {
      URL.revokeObjectURL(local);
      setPreview(null);
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await clearAvatar(identity.supabase, player.avatar_url);
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className="relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        aria-label={player.avatar_url ? "Change profile picture" : "Add a profile picture"}
      >
        <Avatar player={player} url={preview} className="h-16 w-16 text-2xl" />
        <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-white ring-2 ring-white">
          {busy ? <Spinner className="h-3.5 w-3.5" /> : <CameraIcon className="h-3.5 w-3.5" />}
        </span>
      </button>
      {player.avatar_url && !busy && (
        <button type="button" onClick={remove} className="text-xs text-zinc-500 underline">
          Remove
        </button>
      )}
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => choose(e.target.files?.[0])} />
      {error && <p className="max-w-40 text-center text-xs text-red-600">{error}</p>}
    </div>
  );
}
