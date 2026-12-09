"use client";

import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useHost } from "@/components/host-context";
import { errorMessage } from "@/lib/format";
import type { MissionRow, MissionTemplateRow, MissionType } from "@/lib/types";
import { MissionLibrary } from "@/components/mission-library";
import { libraryKey, saveToLibrary, useLibrary } from "@/lib/library";
import { Badge, Button, Card, ErrorBox, Input, Label, Sheet, Toast, cx } from "@/components/ui";
import { CoverPicker } from "@/components/cover-picker";
import { ImageIcon, LockIcon } from "@/components/icons";
import { copyCover, removeCover } from "@/lib/media/cover";
import { doneByAllTeams, sortByPointsDesc } from "@/lib/missions";

type Draft = {
  title: string;
  description: string;
  type: MissionType;
  points: number;
  capture_only: boolean;
  needs_approval: boolean;
  release_at: string;
  unlock_after_mission_id: string;
  unlock_at_points: string;
  answers: string;
  cover_url: string;
};

const blank: Draft = {
  title: "",
  description: "",
  type: "photo",
  points: 100,
  capture_only: false,
  needs_approval: false,
  release_at: "",
  unlock_after_mission_id: "",
  unlock_at_points: "",
  answers: "",
  cover_url: "",
};

export default function HostMissions() {
  const { identity, event, missions, submissions, teams, refresh } = useHost();
  // View options only: they never change the saved order (sort_order).
  const [byPoints, setByPoints] = useState(false);
  const [onlyAllDone, setOnlyAllDone] = useState(false);
  const allDone = useMemo(() => doneByAllTeams(missions, submissions, teams), [missions, submissions, teams]);
  const shown = useMemo(() => {
    const list = onlyAllDone ? missions.filter((m) => allDone.has(m.id)) : missions;
    return byPoints ? sortByPointsDesc(list) : list;
  }, [missions, allDone, onlyAllDone, byPoints]);
  // Moving a mission up or down only makes sense in the saved order with nothing filtered out.
  const canReorder = !byPoints && !onlyAllDone;
  const [editing, setEditing] = useState<MissionRow | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const qc = useQueryClient();
  const library = useLibrary(identity);
  const inLibrary = useMemo(
    () => new Set((library.data ?? []).map((t) => t.source_mission_id).filter(Boolean) as string[]),
    [library.data],
  );

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function saveSelected() {
    setSaving(true);
    setError(null);
    try {
      const r = await saveToLibrary(identity.supabase, event, missions.filter((m) => selected.has(m.id)));
      await qc.invalidateQueries({ queryKey: libraryKey });
      setSelected(new Set());
      const msg = [r.added && `${r.added} added`, r.updated && `${r.updated} updated`].filter(Boolean).join(", ");
      setToast(`Library: ${msg}`);
      setTimeout(() => setToast(null), 3000);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const countFor = (id: string) => submissions.filter((s) => s.mission_id === id && s.status !== "rejected").length;

  async function move(m: MissionRow, dir: -1 | 1) {
    const idx = missions.findIndex((x) => x.id === m.id);
    const other = missions[idx + dir];
    if (!other) return;
    // Swap sort orders (fall back to index when equal).
    const a = m.sort_order === other.sort_order ? idx : m.sort_order;
    const b = m.sort_order === other.sort_order ? idx + dir : other.sort_order;
    const { error } = await identity.supabase.from("missions").upsert([
      { ...m, sort_order: b },
      { ...other, sort_order: a },
    ]);
    if (error) setError(errorMessage(error));
    refresh();
  }

  async function remove(m: MissionRow) {
    if (!confirm(`Delete "${m.title}"? Its submissions are deleted too.`)) return;
    const { error } = await identity.supabase.from("missions").delete().eq("id", m.id);
    if (error) setError(errorMessage(error));
    refresh();
  }

  return (
    <main className="p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-bold">{missions.length} missions · {missions.reduce((a, m) => a + m.points, 0)} pts total</h2>
        <Button variant="secondary" className="px-3 py-2 text-sm" onClick={() => setShowLibrary(true)}>Library</Button>
        <Button className="px-3 py-2 text-sm" onClick={() => setEditing("new")}>+ Add mission</Button>
      </div>
      {missions.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md bg-zinc-100 px-3 py-2 text-sm">
          <label className="flex items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={selected.size === missions.length}
              onChange={(e) => setSelected(e.target.checked ? new Set(missions.map((m) => m.id)) : new Set())}
            />
            {selected.size ? `${selected.size} selected` : "Select missions to save to the shared library"}
          </label>
          {selected.size > 0 && (
            <Button className="ml-auto px-3 py-1.5 text-sm" loading={saving} onClick={saveSelected}>
              Save to library
            </Button>
          )}
        </div>
      )}
      {missions.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-sm">
          <div className="flex overflow-hidden rounded-md ring-1 ring-zinc-300" role="group" aria-label="Mission order">
            {(
              [
                [false, "Default order"],
                [true, "Most points"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={label}
                onClick={() => setByPoints(value)}
                aria-pressed={byPoints === value}
                className={cx("px-3 py-1.5 font-bold", byPoints === value ? "bg-navy text-white" : "bg-white text-zinc-600")}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={() => setOnlyAllDone((v) => !v)}
            aria-pressed={onlyAllDone}
            className={cx("rounded-md px-3 py-1.5 font-bold", onlyAllDone ? "bg-navy text-white" : "bg-white text-zinc-600 ring-1 ring-zinc-200")}
          >
            Done by all teams ({allDone.size})
          </button>
        </div>
      )}
      {error && <ErrorBox>{error}</ErrorBox>}
      {missions.length > 0 && shown.length === 0 && (
        <p className="py-6 text-center text-sm text-zinc-500">No mission has been done by every team yet.</p>
      )}
      <ul className="space-y-2">
        {shown.map((m) => (
          <li key={m.id}>
            {/* Phones: Edit and Delete drop to their own line so the title keeps the width. */}
            <Card className="flex flex-wrap items-center gap-3">
              <input
                type="checkbox"
                checked={selected.has(m.id)}
                onChange={() => toggle(m.id)}
                aria-label={`Select ${m.title}`}
                className="h-4 w-4 shrink-0"
              />
              {canReorder && (
                <div className="flex flex-col text-zinc-400">
                  <button onClick={() => move(m, -1)} disabled={m.id === missions[0]?.id} aria-label={`Move ${m.title} up`} className="disabled:opacity-20">▲</button>
                  <button onClick={() => move(m, 1)} disabled={m.id === missions[missions.length - 1]?.id} aria-label={`Move ${m.title} down`} className="disabled:opacity-20">▼</button>
                </div>
              )}
              <div className="hidden aspect-[16/9] w-24 shrink-0 items-center justify-center overflow-hidden rounded-md bg-zinc-100 text-zinc-400 sm:flex">
                {m.cover_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.cover_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon className="h-6 w-6" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{m.title}</p>
                <p className="truncate text-sm text-zinc-500">{m.description}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge>{m.type}</Badge>
                  <Badge tone="brand">{m.points} pts</Badge>
                  {m.needs_approval && <Badge tone="amber">review</Badge>}
                  {m.capture_only && <Badge>camera only</Badge>}
                  {m.release_at && new Date(m.release_at) > new Date() && <Badge tone="zinc">scheduled</Badge>}
                  {(m.unlock_after_mission_id || m.unlock_at_points != null) && <Badge tone="zinc"><span className="inline-flex items-center gap-1"><LockIcon className="h-3 w-3" /> unlockable</span></Badge>}
                  <Badge tone="green">{allDone.has(m.id) ? "all teams done" : `${countFor(m.id)} done`}</Badge>
                  {inLibrary.has(m.id) && <Badge tone="brand">in library</Badge>}
                </div>
              </div>
              <div className="flex w-full justify-end gap-2 sm:w-auto">
                <Button variant="secondary" className="px-3 py-2 text-sm" onClick={() => setEditing(m)}>Edit</Button>
                <Button variant="ghost" className="px-3 py-2 text-sm text-red-600" onClick={() => remove(m)}>Delete</Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {editing && (
        <MissionEditor
          mission={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
          nextSort={missions.length ? Math.max(...missions.map((m) => m.sort_order)) + 1 : 1}
          eventId={event.id}
        />
      )}
      {showLibrary && (
        <Sheet open onClose={() => setShowLibrary(false)} title="Mission library">
          <p className="mb-3 text-sm text-zinc-500">
            Missions saved by any host. Add one to this event with “+ Add mission”, then “Start from the library”.
          </p>
          <MissionLibrary identity={identity} mode="manage" />
        </Sheet>
      )}
      <Toast message={toast} tone="green" />
    </main>
  );
}

function MissionEditor({
  mission,
  onClose,
  onSaved,
  nextSort,
  eventId,
}: {
  mission: MissionRow | null;
  onClose: () => void;
  onSaved: () => void;
  nextSort: number;
  eventId: string;
}) {
  const { identity, missions } = useHost();
  const [d, setD] = useState<Draft>(blank);
  const [picking, setPicking] = useState(false);
  const [fromTemplate, setFromTemplate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!mission) return setD(blank);
      const { data } = await identity.supabase.from("mission_answers").select("answers").eq("mission_id", mission.id).maybeSingle();
      if (cancelled) return;
      setD({
        title: mission.title,
        description: mission.description,
        type: mission.type,
        points: mission.points,
        capture_only: mission.capture_only,
        needs_approval: mission.needs_approval,
        release_at: mission.release_at ? mission.release_at.slice(0, 16) : "",
        unlock_after_mission_id: mission.unlock_after_mission_id ?? "",
        unlock_at_points: mission.unlock_at_points != null ? String(mission.unlock_at_points) : "",
        answers: (data?.answers ?? []).join("\n"),
        cover_url: mission.cover_url ?? "",
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [mission, identity.supabase]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const originalCover = mission?.cover_url ?? "";

  // Fill the form from a library template. Its cover is copied into this event's folder.
  async function applyTemplate(t: MissionTemplateRow) {
    const cover = t.cover_url ? await copyCover(identity.supabase, t.cover_url, eventId, "mission") : "";
    if (d.cover_url && d.cover_url !== originalCover) void removeCover(identity.supabase, d.cover_url);
    setD({
      ...blank,
      title: t.title,
      description: t.description,
      type: t.type,
      points: t.points,
      capture_only: t.capture_only,
      needs_approval: t.needs_approval,
      answers: t.answers.join("\n"),
      cover_url: cover,
    });
    setFromTemplate(t.title);
    setPicking(false);
  }

  // Closing without saving: delete a cover that was uploaded but never saved.
  function cancel() {
    if (d.cover_url && d.cover_url !== originalCover) void removeCover(identity.supabase, d.cover_url);
    onClose();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const coverChanged = d.cover_url !== originalCover;
      const row = {
        event_id: eventId,
        title: d.title.trim(),
        description: d.description.trim(),
        type: d.type,
        points: d.points,
        capture_only: d.type === "text" ? false : d.capture_only,
        needs_approval: d.needs_approval,
        release_at: d.release_at ? new Date(d.release_at).toISOString() : null,
        unlock_after_mission_id: d.unlock_after_mission_id || null,
        unlock_at_points: d.unlock_at_points.trim() ? Number(d.unlock_at_points) : null,
        // Only sent when it changed, so editing still works before the covers migration is applied.
        ...(coverChanged ? { cover_url: d.cover_url || null } : {}),
      };
      let id = mission?.id;
      if (id) {
        const { error } = await identity.supabase.from("missions").update(row).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await identity.supabase
          .from("missions")
          .insert({ ...row, sort_order: nextSort })
          .select("id")
          .single();
        if (error) throw error;
        id = data.id as string;
      }
      if (d.type === "text") {
        // Optional: with no accepted answers, any answer counts (or goes to review if it needs approval).
        const answers = d.answers.split("\n").map((a) => a.trim()).filter(Boolean);
        const { error } = await identity.supabase.from("mission_answers").upsert({ mission_id: id, answers });
        if (error) throw error;
      }
      if (coverChanged && originalCover) await removeCover(identity.supabase, originalCover);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={cancel} title={mission ? "Edit mission" : picking ? "Choose a saved mission" : "New mission"}>
      {!mission && picking ? (
        <div className="space-y-3">
          <MissionLibrary identity={identity} mode="pick" onPick={applyTemplate} />
          <Button variant="ghost" className="w-full" onClick={() => setPicking(false)}>Back to the form</Button>
        </div>
      ) : (
      <form onSubmit={save} className="space-y-3">
        {!mission && (
          <div className="flex items-center gap-2 rounded-md bg-brand-50 px-3 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate">
              {fromTemplate ? <>From the library: <span className="font-semibold">{fromTemplate}</span></> : "Reuse a mission saved by any host."}
            </span>
            <Button type="button" variant="secondary" className="shrink-0 px-3 py-1.5 text-sm" onClick={() => setPicking(true)}>
              {fromTemplate ? "Pick another" : "Start from the library"}
            </Button>
          </div>
        )}
        <div>
          <Label>Title</Label>
          <Input value={d.title} onChange={(e) => set("title", e.target.value)} required maxLength={80} />
        </div>
        <div>
          <Label>Description</Label>
          <textarea
            value={d.description}
            onChange={(e) => set("description", e.target.value)}
            rows={3}
            className="w-full rounded-md border border-zinc-300 px-4 py-3 outline-none focus:border-navy"
          />
        </div>
        <CoverPicker
          supabase={identity.supabase}
          eventId={eventId}
          kind="mission"
          value={d.cover_url}
          onChange={(url) => set("cover_url", url)}
          hint="Shown on the mission card and as a reference photo when players open the mission."
        />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Type</Label>
            <div className="flex gap-1">
              {(["photo", "video", "text"] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => set("type", t)}
                  className={cx("flex-1 rounded-md py-2 text-sm font-semibold", d.type === t ? "bg-brand-600 text-white" : "bg-zinc-100")}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label>Points</Label>
            <Input type="number" min={0} step={10} value={d.points} onChange={(e) => set("points", Number(e.target.value))} />
          </div>
        </div>
        {d.type === "video" && <p className="text-xs text-zinc-500">Videos are capped at 20 s and compressed on the phone.</p>}
        {d.type === "text" && (
          <div>
            <Label>Accepted answers (optional; one per line, case and spacing ignored)</Label>
            <textarea
              value={d.answers}
              onChange={(e) => set("answers", e.target.value)}
              rows={3}
              className="w-full rounded-md border border-zinc-300 px-4 py-3 font-mono text-sm outline-none focus:border-navy"
            />
            <p className="mt-1 text-xs text-zinc-500">
              {d.answers.trim()
                ? "Only these answers score."
                : d.needs_approval
                  ? "No answers set: every answer goes to you for review."
                  : "No answers set: any answer scores straight away. Tick “Needs host approval” to check them first."}
            </p>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={d.needs_approval} onChange={(e) => set("needs_approval", e.target.checked)} />
          Needs host approval before points are awarded
        </label>
        {d.type !== "text" && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={d.capture_only} onChange={(e) => set("capture_only", e.target.checked)} />
            Camera only (no uploads from the camera roll)
          </label>
        )}
        <div>
          <Label>Release at (optional: hidden from players until then)</Label>
          <Input type="datetime-local" value={d.release_at} onChange={(e) => set("release_at", e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Unlocks after mission (optional)</Label>
            <select
              value={d.unlock_after_mission_id}
              onChange={(e) => set("unlock_after_mission_id", e.target.value)}
              className="w-full border border-zinc-300 px-3 py-3 text-sm"
            >
              <option value="">— none —</option>
              {missions.filter((x) => x.id !== mission?.id).map((x) => (
                <option key={x.id} value={x.id}>{x.title}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>Unlocks at team points (optional)</Label>
            <Input type="number" min={0} step={10} value={d.unlock_at_points} onChange={(e) => set("unlock_at_points", e.target.value)} placeholder="e.g. 500" />
          </div>
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
        <Button type="submit" className="w-full" loading={busy}>Save</Button>
      </form>
      )}
    </Sheet>
  );
}
