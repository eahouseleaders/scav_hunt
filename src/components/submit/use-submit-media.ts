"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateEvent, useEventContext } from "@/components/event-context";
import { mediaPath, thumbPath, removeFiles } from "@/lib/supabase/storage";
import { uploadResumable, uploadSmall } from "@/lib/media/upload";
import { compressPhoto } from "@/lib/media/photo";
import { compressVideo, wrapRecordedClip, type CompressedVideo } from "@/lib/media/video";
import { errorMessage, isUniqueViolation } from "@/lib/format";
import type { MissionRow } from "@/lib/types";

export type SubmitStage = "idle" | "compressing" | "uploading" | "saving" | "done" | "error";

export interface SubmitState {
  stage: SubmitStage;
  progress: number;
  error: string | null;
}

/**
 * Compress → upload → insert, for photo and video missions.
 * Handles the "a teammate got there first" race: the unique index rejects
 * the insert, we delete the orphaned files and show a friendly message.
 */
export function useSubmitMedia(mission: MissionRow) {
  const { identity, event, team, mySubmissionByMission } = useEventContext();
  const qc = useQueryClient();
  const [state, setState] = useState<SubmitState>({ stage: "idle", progress: 0, error: null });

  const reset = useCallback(() => setState({ stage: "idle", progress: 0, error: null }), []);

  const run = useCallback(
    async (job: (onProgress: (pct: number) => void) => Promise<{
      full: Blob;
      thumb: Blob;
      ext: "jpg" | "mp4" | "webm";
      contentType: string;
      durationS?: number;
    }>) => {
      const { supabase, getAccessToken } = identity;
      const id = crypto.randomUUID();
      const main = mediaPath(event.id, team.id, id, "jpg");
      let mainPath = main;
      const thumb = thumbPath(event.id, team.id, id);

      try {
        if (mySubmissionByMission.has(mission.id)) {
          throw new Error("Your team already completed this one. See it in the feed!");
        }

        setState({ stage: "compressing", progress: 0, error: null });
        const out = await job((p) => setState((s) => ({ ...s, progress: p })));
        mainPath = mediaPath(event.id, team.id, id, out.ext);

        setState({ stage: "uploading", progress: 0, error: null });
        await uploadSmall(supabase, thumb, out.thumb, "image/jpeg");
        if (out.ext === "jpg") {
          await uploadSmall(supabase, mainPath, out.full, out.contentType);
        } else {
          const token = await getAccessToken();
          if (!token) throw new Error("Not signed in");
          await uploadResumable(token, mainPath, out.full, out.contentType, {
            onProgress: (p) => setState((s) => ({ ...s, progress: p })),
          });
        }

        setState({ stage: "saving", progress: 100, error: null });
        const { error } = await supabase.from("submissions").insert({
          event_id: event.id,
          mission_id: mission.id,
          team_id: team.id,
          media_type: mission.type,
          media_path: mainPath,
          thumb_path: thumb,
          duration_s: out.durationS ?? null,
          bytes: out.full.size,
        });
        if (error) {
          await removeFiles(supabase, [mainPath, thumb]);
          if (isUniqueViolation(error)) {
            throw new Error("A teammate just completed this mission. See it in the feed!");
          }
          throw error;
        }
        invalidateEvent(qc, event.id);
        setState({ stage: "done", progress: 100, error: null });
      } catch (err) {
        if ((err as DOMException)?.name !== "AbortError") {
          await removeFiles(supabase, [mainPath, thumb]).catch(() => {});
        }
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
    (file: File | Blob) =>
      run(async (onProgress) => {
        const c = await compressVideo(file, onProgress);
        return videoOut(c);
      }),
    [run],
  );

  const submitRecordedClip = useCallback(
    (blob: Blob, durationS: number, alreadyCompressed: boolean) =>
      run(async (onProgress) => {
        const c = alreadyCompressed ? await wrapRecordedClip(blob, durationS) : await compressVideo(blob, onProgress);
        return videoOut(c);
      }),
    [run],
  );

  return { state, reset, submitPhoto, submitVideoFile, submitRecordedClip };
}

async function videoOut(c: CompressedVideo) {
  const { makeThumbnail } = await import("@/lib/media/photo");
  const thumb = await makeThumbnail(c.poster);
  return {
    full: c.video,
    thumb,
    ext: c.ext,
    contentType: c.ext === "mp4" ? "video/mp4" : "video/webm",
    durationS: Math.round(c.durationS * 100) / 100,
  };
}
