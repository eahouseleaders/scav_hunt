"use client";

import { useState } from "react";
import { useEventContext } from "@/components/event-context";
import { MediaViewer, useViewer } from "@/components/media";
import { SubmissionCard } from "@/components/submission-card";
import { PhotoSubmit } from "@/components/submit/photo-submit";
import { VideoSubmit } from "@/components/submit/video-submit";
import { TextSubmit } from "@/components/submit/text-submit";
import { Badge, Sheet, Toast } from "@/components/ui";
import { Confetti } from "@/components/confetti";
import { LockIcon } from "@/components/icons";
import { AnswerActions } from "@/components/answer-actions";
import type { MissionRow } from "@/lib/types";

/** Mission detail + the right submit control for its type. */
export function MissionSheet({
  mission,
  onClose,
  canSubmit,
  lockedReason,
}: {
  mission: MissionRow | null;
  onClose: () => void;
  canSubmit: boolean;
  lockedReason?: string | null;
}) {
  const { mySubmissionByMission, team } = useEventContext();
  const viewer = useViewer();
  const [toast, setToast] = useState<string | null>(null);
  const [burst, setBurst] = useState<number | null>(null);

  if (!mission) return null;
  const mine = mySubmissionByMission.get(mission.id);

  const done = () => {
    setToast(mission.needs_approval ? "Sent for review ✅" : `+${mission.points} pts 🎉`);
    if (!mission.needs_approval) setBurst(Date.now());
    setTimeout(onClose, 600);
  };

  return (
    <>
      <Sheet open onClose={onClose} title={mission.title}>
        {mission.cover_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mission.cover_url} alt="" className="-mx-5 mb-4 aspect-[16/9] w-[calc(100%+2.5rem)] max-w-none object-cover" />
        )}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone="brand">{mission.points} pts</Badge>
          <Badge>{mission.type}</Badge>
          {mission.needs_approval && <Badge tone="amber">Host reviews</Badge>}
          {mission.capture_only && <Badge>Camera only</Badge>}
        </div>
        <p className="mb-5 whitespace-pre-wrap text-zinc-700">{mission.description}</p>

        {mine ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-green-700">Your team completed this mission.</p>
            <SubmissionCard submission={mine} mission={mission} team={team} onOpen={viewer.open} />
            {canSubmit && <AnswerActions submission={mine} onDeleted={onClose} />}
          </div>
        ) : lockedReason ? (
          <p className="flex items-center justify-center gap-2 rounded-md bg-zinc-100 p-3 text-center text-sm text-zinc-600">
            <LockIcon className="h-4 w-4 shrink-0" /> {lockedReason}
          </p>
        ) : !canSubmit ? (
          <p className="rounded-md bg-zinc-100 p-3 text-center text-sm text-zinc-600">Submissions are closed right now.</p>
        ) : mission.type === "photo" ? (
          <PhotoSubmit mission={mission} onDone={done} />
        ) : mission.type === "video" ? (
          <VideoSubmit mission={mission} onDone={done} />
        ) : (
          <TextSubmit mission={mission} onDone={done} />
        )}
      </Sheet>
      <MediaViewer submission={viewer.current} onClose={viewer.close} />
      <Toast message={toast} tone="green" />
      <Confetti fire={burst} />
    </>
  );
}
