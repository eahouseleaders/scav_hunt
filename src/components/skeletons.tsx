// Skeleton loading screens. No hooks or "use client" so they can be used from
// loading.tsx files and Suspense fallbacks on the server as well as the client.
// Don't import helpers from ./ui here: it's a client module, and calling its
// functions from a Server Component fails.

/** A single pulsing placeholder block. Size and shape come from className. */
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-zinc-200 motion-reduce:animate-none ${className}`}
    />
  );
}

function SkeletonRoot({ label, className = "", children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

function CardRow({ lines = 2, trailing = true }: { lines?: number; trailing?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-md border border-zinc-300 bg-white p-4">
      <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-2/3" />
        {lines > 1 && <Skeleton className="h-3 w-1/3" />}
      </div>
      {trailing && <Skeleton className="h-6 w-10 shrink-0" />}
    </div>
  );
}

/** Stacked card placeholders: missions, leaderboard rows, event lists. */
export function ListSkeleton({ rows = 5, label = "Loading…" }: { rows?: number; label?: string }) {
  return (
    <SkeletonRoot label={label} className="space-y-2 p-4">
      {Array.from({ length: rows }, (_, i) => (
        <CardRow key={i} />
      ))}
    </SkeletonRoot>
  );
}

/** The player app: sticky header, mission cards and the bottom tab bar. */
export function PlayerSkeleton({ label = "Loading your hunt…" }: { label?: string }) {
  return (
    <SkeletonRoot label={label} className="mx-auto flex w-full max-w-lg flex-1 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] md:max-w-3xl">
      <div className="flex items-center gap-3 border-b border-zinc-200 bg-white px-4 py-2">
        <Skeleton className="h-9 w-9 shrink-0" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-4 w-40" />
        </div>
        <Skeleton className="h-4 w-20 shrink-0" />
      </div>
      <div className="space-y-2 p-4">
        {Array.from({ length: 5 }, (_, i) => (
          <CardRow key={i} />
        ))}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-lg">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1.5 py-2.5">
              <Skeleton className="h-6 w-6" />
              <Skeleton className="h-2.5 w-10" />
            </div>
          ))}
        </div>
      </div>
    </SkeletonRoot>
  );
}

/** The host console: event title, section pills and a couple of cards. */
export function HostSkeleton({ label = "Loading…" }: { label?: string }) {
  return (
    <SkeletonRoot label={label}>
      <div className="flex items-center gap-3 px-4 pt-4">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-5 w-12" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="flex gap-1 overflow-hidden px-4 pt-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-20 shrink-0" />
        ))}
      </div>
      <div className="space-y-3 p-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    </SkeletonRoot>
  );
}

/** The host's event list plus the "New event" form. */
export function HostHomeSkeleton({ label = "Loading your events…" }: { label?: string }) {
  return (
    <SkeletonRoot label={label} className="grid grid-cols-1 gap-6 p-4 md:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <Skeleton className="mb-3 h-8 w-40" />
        <div className="space-y-2">
          {Array.from({ length: 3 }, (_, i) => (
            <CardRow key={i} />
          ))}
        </div>
      </div>
      <Skeleton className="h-44 w-full" />
    </SkeletonRoot>
  );
}

/** The join form card, under the brand bar. */
export function JoinSkeleton({ label = "Loading…" }: { label?: string }) {
  return (
    <SkeletonRoot label={label} className="mx-auto w-full max-w-lg p-5">
      <div className="space-y-4 rounded-md border border-zinc-300 bg-white p-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </SkeletonRoot>
  );
}
