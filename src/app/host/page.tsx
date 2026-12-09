"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useIdentity } from "@/lib/supabase/client";
import { useAppHost, useMyEvents } from "@/components/host-context";
import { BecomeHost, HostPasswordCard } from "@/components/host-password";
import { JOIN_CODE_LENGTH, errorMessage, randomJoinCode } from "@/lib/format";
import { Badge, Button, Card, ErrorBox, Input, Label, Sheet } from "@/components/ui";
import { HostHomeSkeleton } from "@/components/skeletons";
import { TrashIcon } from "@/components/icons";
import { removeFiles } from "@/lib/supabase/storage";
import type { EventRow } from "@/lib/types";

export default function HostHome() {
  const identity = useIdentity();
  const appHost = useAppHost(identity);
  const events = useMyEvents(identity, appHost.data === true);
  const qc = useQueryClient();
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<EventRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data, error } = await identity.supabase
        .from("events")
        // Blank code: generate one. A typed code is already sanitised to A–Z/0–9.
        .insert({ name: name.trim(), join_code: code || randomJoinCode() })
        .select("id")
        .single();
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["my-events"] });
      router.push(`/host/${data.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function deleteEvent(ev: EventRow) {
    setDeleting(true);
    setDeleteError(null);
    try {
      // Collect the media paths first: the database cascade removes the rows
      // but not the files in storage.
      const paths: string[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await identity.supabase
          .from("submissions")
          .select("media_path, thumb_path")
          .eq("event_id", ev.id)
          .range(from, from + 999);
        if (error) throw error;
        for (const s of data) paths.push(s.media_path, s.thumb_path);
        if (data.length < 1000) break;
      }

      // Everything else (teams, players, missions, submissions, ...) cascades.
      const { data: deleted, error } = await identity.supabase.from("events").delete().eq("id", ev.id).select("id");
      if (error) throw error;
      if (!deleted?.length) throw new Error("You don't have permission to delete this event.");

      // Best effort: the event is already gone, so don't fail on leftover files.
      for (let i = 0; i < paths.length; i += 100) {
        await removeFiles(identity.supabase, paths.slice(i, i + 100)).catch(() => {});
      }

      setToDelete(null);
      qc.invalidateQueries({ queryKey: ["my-events"] });
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  if (identity.kind === "loading" || appHost.isPending) return <HostHomeSkeleton />;
  if (!appHost.data) {
    return (
      <main className="p-4 pt-10">
        <BecomeHost
          identity={identity}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["app-host"] });
            qc.invalidateQueries({ queryKey: ["is-host"] });
          }}
        />
      </main>
    );
  }
  if (events.isPending) return <HostHomeSkeleton />;

  return (
    <main className="grid grid-cols-1 gap-6 p-4 md:grid-cols-[minmax(0,1fr)_320px]">
      <section>
        <h1 className="mb-3 text-2xl font-black">Your events</h1>
        {events.data?.length === 0 && <p className="text-zinc-500">No events yet. Create one on the right.</p>}
        <ul className="space-y-2">
          {events.data?.map((ev) => (
            <li key={ev.id} className="flex items-stretch gap-2">
              <Link href={`/host/${ev.id}`} className="block min-w-0 flex-1">
                <Card className="flex items-center gap-3 hover:ring-brand-300">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{ev.name}</span>
                    <span className="font-mono text-sm text-zinc-500">{ev.join_code}</span>
                  </span>
                  <Badge tone={ev.status === "live" ? "green" : ev.status === "ended" ? "zinc" : "amber"}>{ev.status}</Badge>
                </Card>
              </Link>
              {/* Past and draft events can be deleted; end a live event first. */}
              {ev.status !== "live" && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setToDelete(ev);
                  }}
                  className="rounded-md border border-zinc-300 bg-white px-3 text-zinc-500 hover:border-brand-600 hover:text-brand-600"
                  aria-label={`Delete ${ev.name}`}
                >
                  <TrashIcon className="h-5 w-5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <aside className="space-y-4">
        <Card>
          <h2 className="mb-3 font-bold">New event</h2>
          <form onSubmit={create} className="space-y-3">
            <div>
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="EA Young Engineers Hunt" required />
            </div>
            <div>
              <Label>Join code (optional)</Label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, JOIN_CODE_LENGTH))}
                placeholder="Leave blank to generate"
                autoCapitalize="characters"
                autoComplete="off"
                className="font-mono"
              />
              <p className="mt-1 text-xs text-zinc-500">{JOIN_CODE_LENGTH} letters or digits, e.g. ESS26.</p>
            </div>
            {error && <ErrorBox>{error}</ErrorBox>}
            <Button type="submit" className="w-full" loading={busy} disabled={!name.trim() || (code.length > 0 && code.length < JOIN_CODE_LENGTH)}>Create</Button>
          </form>
        </Card>
        <HostPasswordCard identity={identity} />
      </aside>
      <Sheet open={!!toDelete} onClose={() => !deleting && setToDelete(null)} title="Delete this event?">
        {toDelete && (
          <div className="space-y-4">
            <p className="text-sm text-zinc-700">
              <span className="font-bold">{toDelete.name}</span> ({toDelete.join_code}) and everything in it will be
              permanently deleted: teams, players, missions, submissions, photos and videos, comments and the leaderboard.
              This can&apos;t be undone.
            </p>
            {deleteError && <ErrorBox>{deleteError}</ErrorBox>}
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setToDelete(null)} disabled={deleting}>
                Cancel
              </Button>
              <Button variant="danger" className="flex-1" onClick={() => deleteEvent(toDelete)} loading={deleting}>
                Delete event
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </main>
  );
}
