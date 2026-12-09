"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { keys, useOverrideRequests } from "@/components/event-context";
import { useHost } from "@/components/host-context";
import { SubmissionCard } from "@/components/submission-card";
import { removeFiles } from "@/lib/supabase/storage";
import { errorMessage, timeAgo } from "@/lib/format";
import type { SubmissionRow } from "@/lib/types";
import { Button, ErrorBox } from "@/components/ui";
import { CommentIcon } from "@/components/icons";

/**
 * Teammates asking for someone else's submission to be cleared so they can redo
 * the mission. Approve deletes the submission (and its points); Deny keeps it.
 */
export function ReplaceRequests({
  teamId,
  urls,
  onOpen,
}: {
  teamId: string | null;
  urls?: Record<string, string>;
  onOpen: (s: SubmissionRow) => void;
}) {
  const { identity, event, submissions, missions, teams, players, refresh } = useHost();
  const requests = useOverrideRequests(event.id);
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pending = useMemo(
    () => (requests.data ?? []).filter((r) => r.status === "pending" && (!teamId || r.team_id === teamId)),
    [requests.data, teamId],
  );
  if (pending.length === 0) return null;

  const nameOf = (uid: string) => players.find((p) => p.user_id === uid)?.display_name ?? "A player";

  async function resolve(id: string, approve: boolean) {
    setBusy(id);
    setError(null);
    try {
      const { data, error } = await identity.supabase.rpc("resolve_override", { p_request_id: id, p_approve: approve });
      if (error) throw error;
      const paths = (data ?? {}) as { media_path?: string | null; thumb_path?: string | null };
      if (approve) await removeFiles(identity.supabase, [paths.media_path ?? null, paths.thumb_path ?? null]).catch(() => {});
      await qc.invalidateQueries({ queryKey: keys.overrides(event.id) });
      refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mb-5">
      <h2 className="mb-2 font-bold">
        Replace requests <span className="text-sm font-normal text-zinc-500">({pending.length})</span>
      </h2>
      {error && <div className="mb-2"><ErrorBox>{error}</ErrorBox></div>}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pending.map((r) => {
          const s = submissions.find((x) => x.id === r.submission_id);
          const mission = missions.find((m) => m.id === r.mission_id);
          return (
            <li key={r.id}>
              {s ? (
                <SubmissionCard
                  submission={s}
                  mission={mission}
                  team={teams.find((t) => t.id === r.team_id)}
                  author={players.find((p) => p.user_id === s.user_id)}
                  urls={urls}
                  onOpen={onOpen}
                >
                  <RequestBody
                    who={nameOf(r.requested_by)}
                    when={timeAgo(r.created_at)}
                    reason={r.reason}
                    busy={busy === r.id}
                    onApprove={() => resolve(r.id, true)}
                    onDeny={() => resolve(r.id, false)}
                  />
                </SubmissionCard>
              ) : (
                <div className="rounded-md bg-white p-3 ring-1 ring-zinc-300">
                  <p className="text-sm text-zinc-500">{mission?.title ?? "Mission"}: the submission was already removed.</p>
                  <Button variant="ghost" className="mt-2 px-3 py-1.5 text-sm" onClick={() => resolve(r.id, false)}>Dismiss</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RequestBody({
  who,
  when,
  reason,
  busy,
  onApprove,
  onDeny,
}: {
  who: string;
  when: string;
  reason: string;
  busy: boolean;
  onApprove: () => void;
  onDeny: () => void;
}) {
  return (
    <div className="space-y-2 border-t border-amber-200 bg-amber-50 px-3 py-2">
      <p className="text-sm text-amber-900">
        <span className="font-semibold">{who}</span> wants to replace this · {when}
      </p>
      {reason && (
        <p className="flex items-start gap-2 text-sm text-zinc-700">
          <CommentIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> {reason}
        </p>
      )}
      <div className="flex gap-2">
        <Button className="flex-1 py-2 text-sm" loading={busy} onClick={onApprove}>Allow re-upload</Button>
        <Button variant="secondary" className="flex-1 py-2 text-sm" disabled={busy} onClick={onDeny}>Keep it</Button>
      </div>
      <p className="text-xs text-zinc-500">Allowing deletes this submission and its points; the team can then submit again.</p>
    </div>
  );
}
