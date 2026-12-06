import { Suspense } from "react";
import { HostSkeleton } from "@/components/skeletons";
import { HostShell } from "./host-shell";

type Params = Promise<{ eventId: string }>;

export default function HostEventLayout({ params, children }: { params: Params; children: React.ReactNode }) {
  return (
    <Suspense fallback={<HostSkeleton />}>
      <Resolved params={params}>{children}</Resolved>
    </Suspense>
  );
}

async function Resolved({ params, children }: { params: Params; children: React.ReactNode }) {
  const { eventId } = await params;
  return <HostShell eventId={eventId}>{children}</HostShell>;
}
