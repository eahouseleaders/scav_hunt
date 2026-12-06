"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { keys, useEventContext } from "@/components/event-context";
import { errorMessage, timeAgo } from "@/lib/format";
import type { SubmissionRow } from "@/lib/types";
import { Button, ErrorBox, Input, Sheet } from "./ui";

function HeartIcon({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} aria-hidden>
      <path d="M12 21s-7-4.6-9.3-9A5.3 5.3 0 0 1 12 6.3 5.3 5.3 0 0 1 21.3 12C19 16.4 12 21 12 21z" strokeLinejoin="round" />
    </svg>
  );
}
function CommentIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path d="M4 5h16v11H9l-5 4V5z" strokeLinejoin="round" />
    </svg>
  );
}

/** Like + comment controls under a feed post. Counts update live through Realtime. */
export function SocialBar({ submission }: { submission: SubmissionRow }) {
  const { identity, event, likes, comments, isOpen } = useEventContext();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const myLike = likes.some((l) => l.submission_id === submission.id && l.user_id === identity.uid);
  const likeCount = likes.filter((l) => l.submission_id === submission.id).length;
  const commentCount = comments.filter((c) => c.submission_id === submission.id).length;

  async function toggleLike() {
    if (busy) return;
    setBusy(true);
    try {
      if (myLike) {
        await identity.supabase.from("likes").delete().eq("submission_id", submission.id).eq("user_id", identity.uid!);
      } else {
        await identity.supabase.from("likes").insert({ submission_id: submission.id, event_id: event.id });
      }
      qc.invalidateQueries({ queryKey: keys.likes(event.id) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex items-center gap-4 border-t border-zinc-100 px-3 py-2 text-sm text-zinc-600">
        <button onClick={toggleLike} disabled={busy} className={`flex items-center gap-1.5 ${myLike ? "text-brand-600" : ""}`} aria-pressed={myLike} aria-label="Like">
          <HeartIcon filled={myLike} className="h-5 w-5" />
          <span className="tabular-nums">{likeCount}</span>
        </button>
        <button onClick={() => setOpen(true)} className="flex items-center gap-1.5" aria-label="Comments">
          <CommentIcon className="h-5 w-5" />
          <span className="tabular-nums">{commentCount}</span>
        </button>
      </div>
      {open && <CommentsSheet submission={submission} onClose={() => setOpen(false)} canPost={isOpen} />}
    </>
  );
}

function CommentsSheet({ submission, onClose, canPost }: { submission: SubmissionRow; onClose: () => void; canPost: boolean }) {
  const { identity, event, comments, players } = useEventContext();
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = useMemo(() => comments.filter((c) => c.submission_id === submission.id), [comments, submission.id]);
  const nameOf = useMemo(() => new Map(players.map((p) => [p.user_id, p.display_name])), [players]);

  async function post(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { error } = await identity.supabase.from("comments").insert({
        submission_id: submission.id,
        event_id: event.id,
        body: body.trim(),
      });
      if (error) throw error;
      setBody("");
      qc.invalidateQueries({ queryKey: keys.comments(event.id) });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    await identity.supabase.from("comments").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: keys.comments(event.id) });
  }

  return (
    <Sheet open onClose={onClose} title={`Comments (${list.length})`}>
      <ul className="mb-4 max-h-[50vh] space-y-3 overflow-y-auto">
        {list.length === 0 && <li className="text-sm text-zinc-500">No comments yet. Be the first!</li>}
        {list.map((c) => (
          <li key={c.id} className="text-sm">
            <div className="flex items-baseline gap-2">
              <span className="font-semibold">{nameOf.get(c.user_id) ?? "Player"}</span>
              <span className="text-xs text-zinc-400">{timeAgo(c.created_at)}</span>
              {c.user_id === identity.uid && (
                <button onClick={() => remove(c.id)} className="ml-auto text-xs text-zinc-400" aria-label="Delete comment">✕</button>
              )}
            </div>
            <p className="whitespace-pre-wrap text-zinc-700">{c.body}</p>
          </li>
        ))}
      </ul>
      {canPost ? (
        <form onSubmit={post} className="flex gap-2">
          <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Say something nice…" maxLength={300} enterKeyHint="send" />
          <Button type="submit" loading={busy} disabled={!body.trim()}>Post</Button>
        </form>
      ) : (
        <p className="text-center text-sm text-zinc-500">Comments are closed now the hunt has ended.</p>
      )}
      {error && <div className="mt-2"><ErrorBox>{error}</ErrorBox></div>}
    </Sheet>
  );
}
