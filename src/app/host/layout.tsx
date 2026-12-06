"use client";

import { RedirectToSignIn, Show, UserButton } from "@clerk/nextjs";
import Link from "next/link";

/** Hosts must be Clerk-signed-in (guests can't host). */
export default function HostLayout({ children }: { children: React.ReactNode }) {
  return (
    <Show when="signed-in" fallback={<RedirectToSignIn />}>
      <div className="flex min-h-full flex-1 flex-col">
        <header className="border-b border-zinc-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
            <Link href="/host" className="font-black">🎯 Host</Link>
            <Link href="/" className="text-sm text-zinc-500 hover:underline">Player app</Link>
            <span className="ml-auto" />
            <UserButton />
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col">{children}</div>
      </div>
    </Show>
  );
}
