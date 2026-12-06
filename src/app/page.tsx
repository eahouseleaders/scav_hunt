"use client";

import { useSyncExternalStore } from "react";
import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { getLastEventId } from "@/lib/session";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { LinkButton } from "@/components/ui";
import { BrandBar, Hero } from "@/components/brand";

const noop = () => () => {};

export default function Home() {
  // Read from localStorage after hydration; null on the server.
  const lastEvent = useSyncExternalStore(noop, getLastEventId, () => null);

  return (
    <main className="flex flex-1 flex-col">
      <BrandBar>
        <Show when="signed-out">
          <SignInButton mode="modal">
            <button className="text-sm font-semibold text-navy underline-offset-4 hover:underline">Host sign in</button>
          </SignInButton>
        </Show>
        <Show when="signed-in">
          <LinkButton href="/host" variant="secondary" className="px-3 py-2 text-sm">
            Host dashboard
          </LinkButton>
          <UserButton />
        </Show>
      </BrandBar>

      <Hero title={APP_NAME} subtitle={APP_TAGLINE} />

      <section className="mx-auto flex w-full max-w-lg flex-col gap-3 p-5">
        <nav className="mb-2 text-sm text-zinc-600" aria-label="Breadcrumb">
          <span className="underline underline-offset-4">Home</span>
          <span className="mx-2">/</span>
          <span>Play</span>
        </nav>
        {lastEvent && (
          <LinkButton href={`/e/${lastEvent}/missions`} className="w-full py-4 text-lg">
            Back to my hunt
          </LinkButton>
        )}
        <LinkButton href="/join" variant={lastEvent ? "secondary" : "primary"} className="w-full py-4 text-lg">
          Join with a code
        </LinkButton>
        <p className="mt-2 text-sm text-zinc-500">Enter the event code from your host, then pick your team and type the team password.</p>
      </section>
    </main>
  );
}
