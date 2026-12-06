"use client";

import { MegaphoneIcon } from "@/components/icons";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import { useEventContext } from "@/components/event-context";
import { MediaViewer, useViewer } from "@/components/media";
import { SubmissionCard } from "@/components/submission-card";
import { Button, Card, Empty, LinkButton, TeamDot } from "@/components/ui";
import { useSignedUrls } from "@/lib/supabase/storage";
import { BroadcastList } from "@/components/broadcasts";
import { getGuestSupabase } from "@/lib/supabase/client";
import { setLastEventId } from "@/lib/session";
import { AvatarPicker } from "@/components/avatar-picker";
import { useAppHost, useIsHost } from "@/components/host-context";
import { HostPasswordCard } from "@/components/host-password";

export default function MePage() {
  const { identity, event, player, team, teams, submissions, missions, broadcasts } = useEventContext();
  const router = useRouter();
  const viewer = useViewer();
  const isHost = useIsHost(event.id, identity);
  const appHost = useAppHost(identity);

  const mine = useMemo(() => submissions.filter((s) => s.team_id === team.id), [submissions, team.id]);
  const byMe = mine.filter((s) => s.user_id === player.user_id);
  const { data: urls } = useSignedUrls(mine.map((s) => s.thumb_path));
  const missionById = useMemo(() => new Map(missions.map((m) => [m.id, m])), [missions]);
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  async function logOutGuest() {
    if (
      !confirm(
        "Log out of this phone? You'll join again as a new guest, with the event code and a team password. To move team instead, use Change team.",
      )
    )
      return;
    await getGuestSupabase().auth.signOut();
    setLastEventId(null);
    router.replace("/join");
  }

  return (
    <main className="flex flex-1 flex-col gap-4 p-4">
      <Card className="space-y-3">
        <div className="flex items-center gap-3">
        <AvatarPicker />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{player.display_name}</p>
          <p className="flex items-center gap-1.5 text-sm text-zinc-500">
            <TeamDot colour={team.colour} /> {team.name} · {player.is_guest ? "guest" : "signed in"}
          </p>
        </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-3">
          <LinkButton href={`/join?code=${encodeURIComponent(event.join_code)}&switch=1`} variant="secondary" className="px-3 py-2 text-sm">
            Change team
          </LinkButton>
          <LinkButton href="/join?new=1" variant="ghost" className="px-3 py-2 text-sm">
            Join another hunt
          </LinkButton>
          {identity.kind === "clerk" ? (
            <SignOutButton redirectUrl="/">
              <Button variant="ghost" className="ml-auto px-3 py-2 text-sm">Log out</Button>
            </SignOutButton>
          ) : (
            <Button variant="ghost" className="ml-auto px-3 py-2 text-sm" onClick={logOutGuest}>Log out</Button>
          )}
        </div>
      </Card>

      {isHost.data && (
        <div className="flex items-center gap-3 rounded-md border border-brand-300 bg-brand-50 p-4">
          <div className="min-w-0 flex-1">
            <p className="font-bold">You&apos;re a host of this hunt</p>
            <p className="text-sm text-zinc-600">Review submissions, manage teams and send messages.</p>
          </div>
          <LinkButton href={`/host/${event.id}`} className="shrink-0 px-3 py-2 text-sm">
            Switch to host mode
          </LinkButton>
        </div>
      )}
      {appHost.data && <HostPasswordCard identity={identity} />}

      <section>
        <h2 className="mb-2 flex items-center gap-2 font-bold"><MegaphoneIcon className="h-5 w-5 text-brand-600" /> Host messages</h2>
        <BroadcastList broadcasts={broadcasts} />
      </section>

      <section>
        <h2 className="mb-2 font-bold">
          Team submissions <span className="text-sm font-normal text-zinc-500">({byMe.length} by you)</span>
        </h2>
        {mine.length === 0 ? (
          <Empty art="camera" title="Nothing yet" body="Your team's submissions, including rejected ones, show up here." />
        ) : (
          <ul className="space-y-3">
            {mine.map((s) => (
              <li key={s.id}>
                <SubmissionCard
                  submission={s}
                  mission={missionById.get(s.mission_id)}
                  team={teamById.get(s.team_id)}
                  urls={urls}
                  onOpen={viewer.open}
                  highlight={s.user_id === player.user_id}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
      <MediaViewer submission={viewer.current} onClose={viewer.close} />
    </main>
  );
}
