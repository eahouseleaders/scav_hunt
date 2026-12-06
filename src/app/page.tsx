"use client";

import { useSyncExternalStore } from "react";
import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { getLastEventId } from "@/lib/session";
import { LinkButton } from "@/components/ui";

const noop = () => () => {};

export default function Home() {
  // Read from localStorage after hydration; null on the server.
  const lastEvent = useSyncExternalStore(noop, getLastEventId, () => null);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="text-6xl">🎯</div>
      <h1 className="text-4xl font-black tracking-tight">Scav Hunt</h1>
      <p className="text-zinc-500">Missions, photos, videos and a live leaderboard.</p>

      <div className="flex w-full flex-col gap-3">
        {lastEvent && (
          <LinkButton href={`/e/${lastEvent}/missions`} className="w-full py-4 text-lg">
            Back to my hunt
          </LinkButton>
        )}
        <LinkButton href="/join" variant={lastEvent ? "secondary" : "primary"} className="w-full py-4 text-lg">
          Join with a code
        </LinkButton>
      </div>

      <div className="mt-8 flex items-center gap-3 text-sm text-zinc-500">
        <Show when="signed-out">
          <SignInButton mode="modal">
            <button className="underline">Host sign in</button>
          </SignInButton>
        </Show>
        <Show when="signed-in">
          <LinkButton href="/host" variant="ghost">Host dashboard</LinkButton>
          <UserButton />
        </Show>
      </div>
    </main>
  );
}
