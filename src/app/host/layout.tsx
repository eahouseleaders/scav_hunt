"use client";

import { RedirectToSignIn, Show, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";
import { useParams } from "next/navigation";
import { useEvent } from "@/components/event-context";
import { APP_NAME, APP_VERSION } from "@/lib/brand";
import { EALogo } from "@/components/brand";

/** Hosts must be Clerk-signed-in (guests can't host). */
export default function HostLayout({ children }: { children: React.ReactNode }) {
  return (
    <Show when="signed-in" fallback={<RedirectToSignIn />}>
      <div className="flex min-h-full flex-1 flex-col">
        <header className="border-b border-zinc-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2 sm:gap-4">
            <Link href="/host" className="shrink-0" aria-label="Your events">
              <EALogo mark className="h-9" />
            </Link>
            {/* Same three rows as the player banner: app name, event name, then role with the version at the right. */}
            {/* Reading the route waits for the request, so it sits behind Suspense (Next prerenders the rest). */}
            <Suspense fallback={<BannerText eventId={null} />}>
              <RouteBannerText />
            </Suspense>
            <Link href="/" className="shrink-0 text-sm text-zinc-600 underline-offset-4 hover:underline">
              {/* Short label on phones so the bar never wraps. */}
              <span className="sm:hidden">Play</span>
              <span className="hidden sm:inline">Player app</span>
            </Link>
            <UserButton />
          </div>
        </header>
        <div className="mx-auto flex w-full min-w-0 max-w-5xl flex-1 flex-col">{children}</div>
      </div>
    </Show>
  );
}

/** The event's name in the banner. Shares its query with the host pages, so it costs no extra request. */
function EventName({ eventId }: { eventId: string }) {
  const event = useEvent(eventId);
  return <h1 className="line-clamp-2 min-w-0 text-base font-bold wrap-anywhere">{event.data?.name ?? "\u00a0"}</h1>;
}

function RouteBannerText() {
  const params = useParams<{ eventId?: string }>();
  return <BannerText eventId={typeof params.eventId === "string" ? params.eventId : null} />;
}

function BannerText({ eventId }: { eventId: string | null }) {
  return (
    <div className="min-w-0 flex-1 leading-tight">
      {eventId ? (
        <>
          <p className="truncate text-[10px] font-bold uppercase tracking-wider text-brand-600">{APP_NAME}</p>
          <EventName eventId={eventId} />
        </>
      ) : (
        <p className="truncate font-heading text-sm font-bold">{APP_NAME}</p>
      )}
      <div className="mt-0.5 flex items-start justify-between gap-3">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">Host</p>
        <p className="shrink-0 text-[11px] text-zinc-400">Version {APP_VERSION}</p>
      </div>
    </div>
  );
}
