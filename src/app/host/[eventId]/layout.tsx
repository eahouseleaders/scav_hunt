import { Suspense } from "react";
import { Loading } from "@/components/ui";
import { HostShell } from "./host-shell";

type Params = Promise<{ eventId: string }>;

export default function HostEventLayout({ params, children }: { params: Params; children: React.ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <Resolved params={params}>{children}</Resolved>
    </Suspense>
  );
}

async function Resolved({ params, children }: { params: Params; children: React.ReactNode }) {
  const { eventId } = await params;
  return <HostShell eventId={eventId}>{children}</HostShell>;
}
