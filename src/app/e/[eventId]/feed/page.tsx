"use client";

import { useMemo, useState } from "react";
import { useEventContext } from "@/components/event-context";
import { MediaViewer, useViewer } from "@/components/media";
import { SubmissionCard } from "@/components/submission-card";
import { SocialBar } from "@/components/social";
import { Button, Empty } from "@/components/ui";
import { useSignedUrls } from "@/lib/supabase/storage";

const PAGE = 20;

export default function FeedPage() {
  const { submissions, missions, teams, team } = useEventContext();
  const [limit, setLimit] = useState(PAGE);
  const viewer = useViewer();

  const visible = useMemo(
    () => submissions.filter((s) => !s.hidden && s.status !== "rejected").slice(0, limit),
    [submissions, limit],
  );
  const { data: urls } = useSignedUrls(visible.map((s) => s.thumb_path));
  const missionById = useMemo(() => new Map(missions.map((m) => [m.id, m])), [missions]);
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const total = submissions.filter((s) => !s.hidden && s.status !== "rejected").length;

  return (
    <main className="flex flex-1 flex-col">
      {visible.length === 0 ? (
        <Empty title="No posts yet" body="Be the first: complete a mission and it lands here for everyone." />
      ) : (
        <ul className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((s) => (
            <li key={s.id}>
              <SubmissionCard
                submission={s}
                mission={missionById.get(s.mission_id)}
                team={teamById.get(s.team_id)}
                urls={urls}
                onOpen={viewer.open}
                highlight={s.team_id === team.id}
              >
                <SocialBar submission={s} />
              </SubmissionCard>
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
      <MediaViewer submission={viewer.current} onClose={viewer.close} />
    </main>
  );
}
