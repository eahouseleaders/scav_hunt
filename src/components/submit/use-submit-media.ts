"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateEvent, useEventContext } from "@/components/event-context";
import { mediaPath, thumbPath } from "@/lib/supabase/storage";
import { compressPhoto, makeThumbnail } from "@/lib/media/photo";
import { compressVideo, prepareVideoFile, wrapRecordedClip, type CompressedVideo, type TrimWindow } from "@/lib/media/video";
import { isRetryable, performUpload, queue, supported, type QueuedUpload } from "@/lib/media/queue";
import { errorMessage, UserError } from "@/lib/format";
import type { MissionRow } from "@/lib/types";

export type SubmitStage = "idle" | "compressing" | "uploading" | "saving" | "done" | "queued" | "error";

export interface SubmitState {
  stage: SubmitStage;
  progress: number;
  error: string | null;
}

interface Compressed {
  full: Blob;
  thumb: Blob;
  ext: "jpg" | "mp4" | "webm";
  contentType: string;
  durationS?: number;
}

/**
 * Compress → queue (IndexedDB) → upload → insert → dequeue.
 * - Lost signal / closed tab: the item stays queued and useUploadQueue
 *   retries when the app is back online ("queued" stage).
 * - Teammate got there first: the unique index rejects the insert, files are
 *   deleted, and the player sees a friendly message.
 */
export function useSubmitMedia(mission: MissionRow) {
  const { identity, event, team, mySubmissionByMission } = useEventContext();
  const qc = useQueryClient();
  const [state, setState] = useState<SubmitState>({ stage: "idle", progress: 0, error: null });

  const reset = useCallback(() => setState({ stage: "idle", progress: 0, error: null }), []);

  const run = useCallback(
    async (job: (onProgress: (pct: number) => void) => Promise<Compressed>) => {
      const id = crypto.randomUUID();
      let item: QueuedUpload | null = null;
      try {
        if (mySubmissionByMission.has(mission.id)) {
          throw new UserError("Your team already completed this one. See it in the feed!");
        }

        setState({ stage: "compressing", progress: 0, error: null });
        const out = await job((p) => setState((s) => ({ ...s, progress: p })));

        item = {
          id,
          eventId: event.id,
          missionId: mission.id,
          missionTitle: mission.title,
          teamId: team.id,
          mediaType: mission.type === "video" ? "video" : "photo",
          mainPath: mediaPath(event.id, team.id, id, out.ext),
          thumbPath: thumbPath(event.id, team.id, id),
          full: out.full,
          thumb: out.thumb,
          contentType: out.contentType,
          durationS: out.durationS ?? null,
          createdAt: Date.now(),
          attempts: 0,
        };
        if (supported()) await queue.add(item).catch(() => {});

        setState({ stage: "uploading", progress: 0, error: null });
        await performUpload(identity, item, (p) => setState((s) => ({ ...s, progress: p })));

        if (supported()) await queue.remove(id).catch(() => {});
        invalidateEvent(qc, event.id);
        setState({ stage: "done", progress: 100, error: null });
      } catch (err) {
        if (item && isRetryable(err)) {
          // Keep it queued; the app retries when back online.
          setState({ stage: "queued", progress: 0, error: null });
          return;
        }
        if (item && supported()) await queue.remove(id).catch(() => {});
        setState({ stage: "error", progress: 0, error: errorMessage(err) });
      }
    },
    [identity, event.id, team.id, mission, mySubmissionByMission, qc],
  );

  const submitPhoto = useCallback(
    (file: File | Blob) =>
      run(async (onProgress) => {
        const c = await compressPhoto(file, onProgress);
        return { full: c.full, thumb: c.thumb, ext: "jpg", contentType: "image/jpeg" };
      }),
    [run],
  );

  const submitVideoFile = useCallback(
    // Trimming and compressing both finish before the clip is queued, so the offline queue only ever holds the final clip.
    (file: File | Blob, trim?: TrimWindow) => run(async (onProgress) => videoOut(await prepareVideoFile(file, onProgress, trim))),
    [run],
  );

  const submitRecordedClip = useCallback(
    (blob: Blob, durationS: number, alreadyCompressed: boolean, poster?: Blob | null) =>
      run(async (onProgress) =>
        videoOut(
          alreadyCompressed
            ? await wrapRecordedClip(blob, durationS, poster)
            : await compressVideo(blob, onProgress, poster),
        ),
      ),
    [run],
  );

  return { state, reset, submitPhoto, submitVideoFile, submitRecordedClip };
}

async function videoOut(c: CompressedVideo): Promise<Compressed> {
  return {
    full: c.video,
    thumb: await makeThumbnail(c.poster),
    ext: c.ext,
    contentType: c.ext === "mp4" ? "video/mp4" : "video/webm",
    durationS: Math.round(c.durationS * 100) / 100,
  };
}
