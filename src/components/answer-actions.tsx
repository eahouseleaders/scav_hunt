"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { keys, useEventContext } from "./event-context";
import { removeFiles } from "@/lib/supabase/storage";
import { errorMessage } from "@/lib/format";
import type { SubmissionRow } from "@/lib/types";
import { Button, ErrorBox } from "./ui";
import { ClockIcon } from "./icons";

/**
 * Under a completed mission: the person who posted it can change or delete it;
 * a teammate can ask a host to clear it so the team can redo it.
 */
export function AnswerActions({ submission, onDeleted }: { submission: SubmissionRow; onDeleted: () => void }) {
  const { identity, event, overrides } = useEventContext();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<"change" | "delete" | "request" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");

  const mine = submission.user_id === identity.uid;
  const pending = overrides.find((r) => r.submission_id === submission.id && r.status === "pending");
  const denied = overrides.find((r) => r.submission_id === submission.id && r.status === "denied");

  async function refresh() {
    await Promise.all(
      [keys.submissions, keys.leaderboard, keys.overrides].map((k) => qc.invalidateQueries({ queryKey: k(event.id) })),
    );
  }

  async function withdraw(kind: "change" | "delete") {
    const text =
      kind === "change"
        ? "Replace your answer? The current one and its points are removed, then you can submit a new one."
        : "Delete your answer? Its points are removed and the mission reopens for your team.";
    if (!confirm(text)) return;
    setBusy(kind);
    setError(null);
    try {
      const { data, error } = await identity.supabase.rpc("withdraw_submission", { p_submission_id: submission.id });
      if (error) throw error;
      const paths = (data ?? {}) as { media_path?: string | null; thumb_path?: string | null };
      await removeFiles(identity.supabase, [paths.media_path ?? null, paths.thumb_path ?? null]).catch(() => {});
      await refresh();
      if (kind === "delete") onDeleted();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function request(e: React.FormEvent) {
    e.preventDefault();
    setBusy("request");
    setError(null);
    try {
      const { error } = await identity.supabase.rpc("request_override", { p_submission_id: submission.id, p_reason: reason });
      if (error) throw error;
      setAsking(false);
      setReason("");
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      {mine ? (
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1 py-2 text-sm" loading={busy === "change"} disabled={!!busy} onClick={() => withdraw("change")}>
            Change answer
          </Button>
          <Button variant="ghost" className="flex-1 py-2 text-sm text-red-600" loading={busy === "delete"} disabled={!!busy} onClick={() => withdraw("delete")}>
            Delete
          </Button>
        </div>
      ) : pending ? (
        <p className="flex items-center gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          <ClockIcon className="h-4 w-4 shrink-0" /> You&apos;ve asked to replace this. A host will review it.
        </p>
      ) : asking ? (
        <form onSubmit={request} className="space-y-2 rounded-md border border-zinc-200 p-3">
          <label className="block text-sm font-semibold" htmlFor="replace-reason">
            Why should this be replaced? <span className="font-normal text-zinc-500">(optional)</span>
          </label>
          <textarea
            id="replace-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            rows={2}
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
            placeholder="e.g. Blurry photo, we've got a better one"
          />
          <div className="flex gap-2">
            <Button type="submit" className="flex-1 py-2 text-sm" loading={busy === "request"}>Send to host</Button>
            <Button type="button" variant="ghost" className="py-2 text-sm" onClick={() => setAsking(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <>
          <Button variant="secondary" className="w-full py-2 text-sm" onClick={() => setAsking(true)}>
            Ask a host to replace this
          </Button>
          <p className="text-center text-xs text-zinc-500">
            {denied ? "A host kept this answer last time. You can ask again." : "Only the person who posted it can change it straight away."}
          </p>
        </>
      )}
      {error && <ErrorBox>{error}</ErrorBox>}
    </div>
  );
}
