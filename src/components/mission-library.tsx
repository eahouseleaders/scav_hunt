"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Identity } from "@/lib/supabase/client";
import type { MissionTemplateRow } from "@/lib/types";
import { deleteTemplate, libraryKey, sourceLabel, useLibrary } from "@/lib/library";
import { errorMessage } from "@/lib/format";
import { Badge, Button, Empty, ErrorBox, Input, Spinner } from "./ui";
import { ImageIcon } from "./icons";

/**
 * The shared mission library. In "pick" mode each template has a Use button;
 * in "manage" mode it has Remove. Filter by the event a template came from, or search.
 */
export function MissionLibrary({
  identity,
  mode,
  onPick,
}: {
  identity: Identity;
  mode: "pick" | "manage";
  onPick?: (t: MissionTemplateRow) => void | Promise<void>;
}) {
  const library = useLibrary(identity);
  const qc = useQueryClient();
  const [source, setSource] = useState<string>("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sources = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of library.data ?? []) counts.set(sourceLabel(t), (counts.get(sourceLabel(t)) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [library.data]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (library.data ?? []).filter(
      (t) =>
        (!source || sourceLabel(t) === source) &&
        (!needle || t.title.toLowerCase().includes(needle) || t.description.toLowerCase().includes(needle)),
    );
  }, [library.data, source, q]);

  async function act(t: MissionTemplateRow) {
    setBusy(t.id);
    setError(null);
    try {
      if (mode === "pick") await onPick?.(t);
      else {
        if (!confirm(`Remove "${t.title}" from the library? Missions already added to events stay.`)) return;
        await deleteTemplate(identity.supabase, t);
        await qc.invalidateQueries({ queryKey: libraryKey });
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  if (library.isPending) {
    return (
      <div className="flex justify-center py-8">
        <Spinner />
      </div>
    );
  }
  if (library.isError) return <ErrorBox>{errorMessage(library.error)}</ErrorBox>;
  if ((library.data ?? []).length === 0) {
    return (
      <Empty
        art="missions"
        title="The library is empty"
        body="On any event's Missions tab, tick missions and choose “Save to library”. They'll show up here for every host."
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          aria-label="From event"
          className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All events ({library.data?.length})</option>
          {sources.map(([name, n]) => (
            <option key={name} value={name}>
              {name} ({n})
            </option>
          ))}
        </select>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="min-w-0 flex-1 py-2" />
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {list.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500">No saved missions match.</p>
      ) : (
        <ul className="max-h-[55vh] space-y-2 overflow-y-auto">
          {list.map((t) => (
            <li key={t.id} className="flex items-center gap-3 rounded-md bg-white p-3 ring-1 ring-zinc-300">
              <span className="flex aspect-[16/9] w-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-zinc-100 text-zinc-400">
                {t.cover_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.cover_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon className="h-5 w-5" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{t.title}</span>
                <span className="block truncate text-sm text-zinc-500">{t.description}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  <Badge>{t.type}</Badge>
                  <Badge tone="brand">{t.points} pts</Badge>
                  {t.needs_approval && <Badge tone="amber">review</Badge>}
                  <span className="truncate text-xs text-zinc-500">from {sourceLabel(t)}</span>
                </span>
              </span>
              {mode === "pick" ? (
                <Button className="shrink-0 px-3 py-2 text-sm" loading={busy === t.id} disabled={!!busy} onClick={() => act(t)}>
                  Use
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  className="shrink-0 px-3 py-2 text-sm text-red-600"
                  loading={busy === t.id}
                  disabled={!!busy}
                  onClick={() => act(t)}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
