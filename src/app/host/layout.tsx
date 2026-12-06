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
          <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-2">
            <Link href="/host" className="flex items-center gap-3">
              <EALogo mark className="h-9" />
              <span className="leading-tight">
                <span className="block font-heading text-sm font-bold">{APP_NAME}</span>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-600">Host</span>
              </span>
            </Link>
            <Link href="/" className="text-sm text-zinc-600 underline-offset-4 hover:underline">Player app</Link>
            <span className="ml-auto" />
            <UserButton />
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col">{children}</div>
      </div>
    </Show>
  );
}
