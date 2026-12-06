import { Suspense } from "react";
import { Loading } from "@/components/ui";
import { EventShell } from "./event-shell";

type Params = Promise<{ eventId: string }>;

export default function EventLayout({ params, children }: { params: Params; children: React.ReactNode }) {
  // The whole route is runtime data (params + the player's own session),
  // so everything streams in under one Suspense boundary.
  return (
    <Suspense fallback={<Loading label="Loading your hunt…" />}>
      <Resolved params={params}>{children}</Resolved>
    </Suspense>
  );
}

async function Resolved({ params, children }: { params: Params; children: React.ReactNode }) {
  const { eventId } = await params;
  return <EventShell eventId={eventId}>{children}</EventShell>;
}
