"use client";

import { useEffect } from "react";
import Link from "next/link";
import { SUPPORT_LINE } from "@/lib/format";

/** Route-level error boundary. Never shows the technical error to players. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[scav] route error:", error);
  }, [error]);
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-5xl">😬</p>
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-zinc-600">{SUPPORT_LINE}</p>
      <div className="flex gap-2">
        <button onClick={reset} className="bg-brand-600 px-5 py-3 font-semibold text-white">Try again</button>
        <Link href="/" className="border-2 border-brand-600 px-5 py-3 font-semibold text-brand-600">Home</Link>
      </div>
      {error.digest && <p className="text-xs text-zinc-400">Reference: {error.digest}</p>}
    </main>
  );
}
