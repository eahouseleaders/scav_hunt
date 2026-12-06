"use client";

import { useEffect, useState } from "react";
import { useHost } from "@/components/host-context";
import { errorMessage, UserError } from "@/lib/format";
import type { MissionRow, MissionType } from "@/lib/types";
import { Badge, Button, Card, ErrorBox, Input, Label, Sheet, cx } from "@/components/ui";
import { CoverPicker } from "@/components/cover-picker";
import { ImageIcon, LockIcon } from "@/components/icons";
import { removeCover } from "@/lib/media/cover";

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
  const { identity, event, missions, submissions, refresh } = useHost();
  const [editing, setEditing] = useState<MissionRow | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      <div className="mb-3 flex items-center gap-3">
        <h2 className="font-bold">{missions.length} missions · {missions.reduce((a, m) => a + m.points, 0)} pts total</h2>
        <Button className="ml-auto" onClick={() => setEditing("new")}>+ Add mission</Button>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <ul className="space-y-2">
        {missions.map((m, i) => (
          <li key={m.id}>
            <Card className="flex items-center gap-3">
              <div className="flex flex-col text-zinc-400">
                <button onClick={() => move(m, -1)} disabled={i === 0} className="disabled:opacity-20">▲</button>
                <button onClick={() => move(m, 1)} disabled={i === missions.length - 1} className="disabled:opacity-20">▼</button>
              </div>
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
                  <Badge tone="green">{countFor(m.id)} done</Badge>
                </div>
              </div>
              <Button variant="secondary" className="px-3 py-2 text-sm" onClick={() => setEditing(m)}>Edit</Button>
              <Button variant="ghost" className="px-3 py-2 text-sm text-red-600" onClick={() => remove(m)}>Delete</Button>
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
        const answers = d.answers.split("\n").map((a) => a.trim()).filter(Boolean);
        if (answers.length === 0) throw new UserError("Add at least one accepted answer");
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
    <Sheet open onClose={cancel} title={mission ? "Edit mission" : "New mission"}>
      <form onSubmit={save} className="space-y-3">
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
            <Label>Accepted answers (one per line; case and spacing ignored)</Label>
            <textarea
              value={d.answers}
              onChange={(e) => set("answers", e.target.value)}
              rows={3}
              className="w-full rounded-md border border-zinc-300 px-4 py-3 font-mono text-sm outline-none focus:border-navy"
            />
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
    </Sheet>
  );
}
