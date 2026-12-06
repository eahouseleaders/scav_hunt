"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { keys, useEventContext } from "@/components/event-context";
import { errorMessage, timeAgo } from "@/lib/format";
import { REACTION_EMOJIS, type ReactionEmoji, type SubmissionRow } from "@/lib/types";
import { Button, ErrorBox, Input, Sheet, cx } from "./ui";
import { CommentIcon, HeartIcon, SmilePlusIcon, XIcon } from "./icons";
import { Avatar } from "./avatar";

/** Like state and actions for one post. Used by the like button and by double-tap on the photo. */
export function useLike(submission: SubmissionRow) {
  const { identity, event, likes } = useEventContext();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  const liked = likes.some((l) => l.submission_id === submission.id && l.user_id === identity.uid);
  const count = likes.filter((l) => l.submission_id === submission.id).length;

  async function set(next: boolean) {
    if (busy || next === liked) return;
    setBusy(true);
    try {
      if (next) {
        await identity.supabase.from("likes").insert({ submission_id: submission.id, event_id: event.id });
      } else {
        await identity.supabase.from("likes").delete().eq("submission_id", submission.id).eq("user_id", identity.uid!);
      }
      qc.invalidateQueries({ queryKey: keys.likes(event.id) });
    } finally {
      setBusy(false);
    }
  }

  return { liked, count, busy, like: () => set(true), toggle: () => set(!liked) };
}

/** Emoji reactions on one post: counts per emoji, which ones I've used, and a toggle. */
export function useReactionsFor(submission: SubmissionRow) {
  const { identity, event, reactions } = useEventContext();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<ReactionEmoji | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { counts, mine } = useMemo(() => {
    const counts = new Map<ReactionEmoji, number>();
    const mine = new Set<ReactionEmoji>();
    for (const r of reactions) {
      if (r.submission_id !== submission.id) continue;
      counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
      if (r.user_id === identity.uid) mine.add(r.emoji);
    }
    return { counts, mine };
  }, [reactions, submission.id, identity.uid]);

  async function toggle(emoji: ReactionEmoji) {
    if (busy) return;
    setBusy(emoji);
    setError(null);
    try {
      const { error } = mine.has(emoji)
        ? await identity.supabase
            .from("reactions")
            .delete()
            .eq("submission_id", submission.id)
            .eq("user_id", identity.uid!)
            .eq("emoji", emoji)
        : await identity.supabase.from("reactions").insert({ submission_id: submission.id, event_id: event.id, emoji });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: keys.reactions(event.id) });
    } catch (err) {
      setError(errorMessage(err, "Couldn't save your reaction. Try again."));
    } finally {
      setBusy(null);
    }
  }

  return { counts, mine, busy, error, toggle };
}

/** Like, comment and emoji-reaction controls under a feed post. Counts update live through Realtime. */
export function SocialBar({ submission }: { submission: SubmissionRow }) {
  const { comments, isOpen } = useEventContext();
  const [open, setOpen] = useState(false);
  const like = useLike(submission);
  const react = useReactionsFor(submission);
  const [picking, setPicking] = useState(false);
  const commentCount = comments.filter((c) => c.submission_id === submission.id).length;
  const used = REACTION_EMOJIS.filter((e) => (react.counts.get(e) ?? 0) > 0);

  return (
    <>
      <div className="flex items-center gap-4 border-t border-zinc-100 px-3 py-2 text-sm text-zinc-600">
        <button
          onClick={like.toggle}
          disabled={like.busy}
          className={`flex items-center gap-1.5 ${like.liked ? "text-brand-600" : ""}`}
          aria-pressed={like.liked}
          aria-label="Like"
        >
          <HeartIcon filled={like.liked} className="h-5 w-5" />
          <span className="tabular-nums">{like.count}</span>
        </button>
        <button onClick={() => setOpen(true)} className="flex items-center gap-1.5" aria-label="Comments">
          <CommentIcon className="h-5 w-5" />
          <span className="tabular-nums">{commentCount}</span>
        </button>
        <button
          onClick={() => setPicking((v) => !v)}
          className={cx("ml-auto flex items-center gap-1.5", picking && "text-brand-600")}
          aria-expanded={picking}
          aria-label="Add a reaction"
        >
          <SmilePlusIcon className="h-5 w-5" />
        </button>
      </div>
      {used.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-3 pb-2">
          {used.map((e) => (
            <button
              key={e}
              onClick={() => react.toggle(e)}
              disabled={react.busy !== null}
              aria-pressed={react.mine.has(e)}
              aria-label={`${e} reaction, ${react.counts.get(e)}`}
              className={cx(
                "flex items-center gap-1 rounded-full px-2 py-0.5 text-sm ring-1",
                react.mine.has(e) ? "bg-brand-50 text-brand-700 ring-brand-300" : "bg-zinc-50 text-zinc-600 ring-zinc-200",
              )}
            >
              <span className="text-base leading-none">{e}</span>
              <span className="text-xs font-semibold tabular-nums">{react.counts.get(e)}</span>
            </button>
          ))}
        </div>
      )}
      {picking && (
        <div className="grid grid-cols-5 gap-1 border-t border-zinc-100 px-3 py-2 sm:grid-cols-10" role="group" aria-label="Pick a reaction">
          {REACTION_EMOJIS.map((e) => (
            <button
              key={e}
              onClick={() => {
                react.toggle(e);
                setPicking(false);
              }}
              aria-pressed={react.mine.has(e)}
              aria-label={`React with ${e}`}
              className={cx(
                "flex h-10 items-center justify-center rounded-md text-2xl transition-transform active:scale-90",
                react.mine.has(e) ? "bg-brand-50 ring-1 ring-brand-300" : "hover:bg-zinc-100",
              )}
            >
              {e}
            </button>
          ))}
        </div>
      )}
      {react.error && <p className="px-3 pb-2 text-xs text-red-600">{react.error}</p>}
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
  const playerOf = useMemo(() => new Map(players.map((p) => [p.user_id, p])), [players]);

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
          <li key={c.id} className="flex gap-2.5 text-sm">
            <Avatar player={playerOf.get(c.user_id)} className="mt-0.5 h-8 w-8 text-sm" />
            <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="font-semibold">{playerOf.get(c.user_id)?.display_name ?? "Player"}</span>
              <span className="text-xs text-zinc-400">{timeAgo(c.created_at)}</span>
              {c.user_id === identity.uid && (
                <button onClick={() => remove(c.id)} className="ml-auto text-zinc-400 hover:text-zinc-700" aria-label="Delete comment"><XIcon className="h-4 w-4" /></button>
              )}
            </div>
            <p className="whitespace-pre-wrap break-words text-zinc-700">{c.body}</p>
            </div>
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
