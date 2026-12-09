"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { keys, useEventContext } from "@/components/event-context";
import { MediaViewer, SignedImage, useViewer } from "@/components/media";
import { SubmissionCard } from "@/components/submission-card";
import { SocialBar, useLike } from "@/components/social";
import { PullToRefresh } from "@/components/pull-to-refresh";
import { Button, Empty, Sheet, cx } from "@/components/ui";
import { GridIcon, HeartIcon, ListIcon, PlayIcon } from "@/components/icons";
import { useSignedUrls } from "@/lib/supabase/storage";
import type { SubmissionRow } from "@/lib/types";

const PAGE = 24;

export default function FeedPage() {
  const { event, submissions, missions, teams, team, likes, players } = useEventContext();
  const qc = useQueryClient();
  const [limit, setLimit] = useState(PAGE);
  const [view, setView] = useState<"list" | "grid">("list");
  const [focus, setFocus] = useState<SubmissionRow | null>(null);
  const viewer = useViewer();

  const visible = useMemo(
    () => submissions.filter((s) => !s.hidden && s.status !== "rejected").slice(0, limit),
    [submissions, limit],
  );
  const { data: urls } = useSignedUrls(visible.map((s) => s.thumb_path));
  const missionById = useMemo(() => new Map(missions.map((m) => [m.id, m])), [missions]);
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const playerById = useMemo(() => new Map(players.map((p) => [p.user_id, p])), [players]);
  const total = submissions.filter((s) => !s.hidden && s.status !== "rejected").length;
  const likeCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of likes) m.set(l.submission_id, (m.get(l.submission_id) ?? 0) + 1);
    return m;
  }, [likes]);

  const refresh = () =>
    Promise.all(
      [keys.submissions, keys.likes, keys.comments, keys.reactions, keys.leaderboard].map((k) => qc.invalidateQueries({ queryKey: k(event.id) })),
    );

  const common = (s: SubmissionRow) => ({
    submission: s,
    mission: missionById.get(s.mission_id),
    team: teamById.get(s.team_id),
    author: playerById.get(s.user_id),
    urls,
    onOpen: viewer.open,
    highlight: s.team_id === team.id,
  });

  return (
    <PullToRefresh onRefresh={refresh}>
      <main className="flex flex-1 flex-col">
        {total > 0 && (
          <div className="flex items-center gap-2 px-4 pt-3">
            <p className="text-sm text-zinc-500">
              {total} post{total === 1 ? "" : "s"}
            </p>
            <div className="ml-auto flex overflow-hidden rounded-md ring-1 ring-zinc-300" role="group" aria-label="Feed layout">
              {(
                [
                  ["list", ListIcon, "List"],
                  ["grid", GridIcon, "Grid"],
                ] as const
              ).map(([v, Icon, label]) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  aria-pressed={view === v}
                  aria-label={label}
                  className={cx("px-3 py-1.5", view === v ? "bg-brand-600 text-white" : "bg-white text-zinc-600")}
                >
                  <Icon className="h-5 w-5" />
                </button>
              ))}
            </div>
          </div>
        )}

        {visible.length === 0 ? (
          <Empty art="camera" title="No posts yet" body="Be the first: complete a mission and it lands here for everyone." />
        ) : view === "list" ? (
          <ul className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((s) => (
              <li key={s.id}>
                <FeedPost {...common(s)} />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-3 gap-0.5 p-0.5 sm:grid-cols-4 lg:grid-cols-6">
            {visible.map((s) => (
              <li key={s.id} className="relative aspect-square bg-navy-50">
                <button onClick={() => setFocus(s)} className="absolute inset-0 text-left" aria-label={missionById.get(s.mission_id)?.title ?? "Open post"}>
                  {s.media_type ? (
                    <SignedImage path={s.thumb_path} alt="" urls={urls} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full flex-col justify-center bg-navy p-2 text-white">
                      <span className="line-clamp-4 text-xs font-bold">{s.text_answer}</span>
                    </span>
                  )}
                  {s.media_type === "video" && (
                    <PlayIcon className="absolute right-1.5 top-1.5 h-4 w-4 text-white drop-shadow" />
                  )}
                  {(likeCount.get(s.id) ?? 0) > 0 && (
                    <span className="absolute bottom-1 left-1 flex items-center gap-1 bg-black/60 px-1.5 py-0.5 text-[11px] font-bold text-white">
                      <HeartIcon filled className="h-3 w-3" /> {likeCount.get(s.id)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}

        {visible.length < total && (
          <div className="px-4 pb-4">
            <Button variant="secondary" className="w-full" onClick={() => setLimit((l) => l + PAGE)}>
              Load more
            </Button>
          </div>
        )}

        {focus && (
          <Sheet open onClose={() => setFocus(null)} title={missionById.get(focus.mission_id)?.title}>
            <FeedPost {...common(focus)} />
          </Sheet>
        )}
        <MediaViewer submission={viewer.current} onClose={viewer.close} />
      </main>
    </PullToRefresh>
  );
}

/** A post with like and comment controls; double-tapping the photo likes it. */
function FeedPost(props: React.ComponentProps<typeof SubmissionCard>) {
  const like = useLike(props.submission);
  return (
    <SubmissionCard {...props} onDoubleTap={like.like}>
      <SocialBar submission={props.submission} />
    </SubmissionCard>
  );
}
