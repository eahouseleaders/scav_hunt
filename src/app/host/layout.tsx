"use client";

import { RedirectToSignIn, Show, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";
import { EALogo } from "@/components/brand";

/** Hosts must be Clerk-signed-in (guests can't host). */
export default function HostLayout({ children }: { children: React.ReactNode }) {
  return (
    <Show when="signed-in" fallback={<RedirectToSignIn />}>
      <div className="flex min-h-full flex-1 flex-col">
        <header className="border-b border-zinc-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2 sm:gap-4">
            <Link href="/host" className="flex min-w-0 items-center gap-3">
              <EALogo mark className="h-9 shrink-0" />
              <span className="min-w-0 leading-tight">
                <span className="block truncate font-heading text-sm font-bold">{APP_NAME}</span>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-600">Host</span>
              </span>
            </Link>
            <Link href="/" className="ml-auto shrink-0 text-sm text-zinc-600 underline-offset-4 hover:underline">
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
