"use client";

import { useEffect } from "react";
import { SUPPORT_LINE } from "@/lib/format";
import { Button, LinkButton } from "@/components/ui";
import { EmptyArt } from "@/components/illustrations";

/** Route-level error boundary. Never shows the technical error to players. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[scav] route error:", error);
  }, [error]);
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <EmptyArt kind="oops" />
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-zinc-600">{SUPPORT_LINE}</p>
      <div className="flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <LinkButton href="/" variant="secondary">
          Home
        </LinkButton>
      </div>
      {error.digest && <p className="text-xs text-zinc-400">Reference: {error.digest}</p>}
    </main>
  );
}
