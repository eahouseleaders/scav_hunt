"use client";

import { useMemo, useState } from "react";
import { useEventContext } from "@/components/event-context";
import { MissionSheet } from "@/components/mission-sheet";
import { Badge, Empty, cx } from "@/components/ui";
import type { MissionRow } from "@/lib/types";
import { CameraIcon, MapPinIcon, PencilIcon, VideoIcon } from "@/components/icons";

const typeIcon: Record<MissionRow["type"], React.ComponentType<{ className?: string }>> = {
  photo: CameraIcon,
  video: VideoIcon,
  text: PencilIcon,
  gps: MapPinIcon,
};

export default function MissionsPage() {
  const { missions, mySubmissionByMission, isOpen } = useEventContext();
  const [tab, setTab] = useState<"remaining" | "completed">("remaining");
  const [open, setOpen] = useState<MissionRow | null>(null);

  const { remaining, completed, points } = useMemo(() => {
    const remaining: MissionRow[] = [];
    const completed: MissionRow[] = [];
    let points = 0;
    for (const m of missions) {
      const s = mySubmissionByMission.get(m.id);
      if (s) {
        completed.push(m);
        points += s.points_awarded;
      } else remaining.push(m);
    }
    return { remaining, completed, points };
  }, [missions, mySubmissionByMission]);

  const list = tab === "remaining" ? remaining : completed;

  return (
    <main className="flex flex-1 flex-col">
      <div className="flex gap-2 px-4 pt-3">
        {(["remaining", "completed"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cx(
              "flex-1 rounded-md py-2 text-sm font-bold",
              tab === t ? "bg-brand-600 text-white" : "bg-white text-zinc-600 ring-1 ring-zinc-200",
            )}
          >
            {t === "remaining" ? `Remaining (${remaining.length})` : `Completed (${completed.length})`}
          </button>
        ))}
      </div>
      <p className="px-4 pt-2 text-xs text-zinc-500">Your team has {points} pts from {completed.length} missions.</p>

      {list.length === 0 ? (
        <Empty
          title={tab === "remaining" ? "All done!" : "Nothing yet"}
          body={tab === "remaining" ? "Your team has completed every mission." : "Complete a mission and it shows up here."}
        />
      ) : (
        <ul className="space-y-2 p-4">
          {list.map((m) => {
            const s = mySubmissionByMission.get(m.id);
            return (
              <li key={m.id}>
                <button
                  onClick={() => setOpen(m)}
                  className="flex w-full items-center gap-3 rounded-md bg-white p-4 text-left shadow-sm ring-1 ring-zinc-300 active:bg-zinc-50"
                >
                  <TypeIcon type={m.type} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{m.title}</span>
                    <span className="block truncate text-sm text-zinc-500">{m.description}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <Badge tone={s ? (s.status === "approved" ? "green" : "amber") : "brand"}>
                      {s ? (s.status === "approved" ? `+${s.points_awarded}` : "Pending") : `${m.points} pts`}
                    </Badge>
                    {m.needs_approval && !s && <span className="text-[10px] text-zinc-400">host reviews</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <MissionSheet mission={open} onClose={() => setOpen(null)} canSubmit={isOpen} />
    </main>
  );
}

function TypeIcon({ type }: { type: MissionRow["type"] }) {
  const Icon = typeIcon[type];
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
      <Icon className="h-5 w-5" />
    </span>
  );
}
