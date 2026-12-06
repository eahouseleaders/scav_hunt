"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useIdentity } from "@/lib/supabase/client";
import { useAppHost, useMyEvents } from "@/components/host-context";
import { BecomeHost, HostPasswordCard } from "@/components/host-password";
import { errorMessage, randomJoinCode } from "@/lib/format";
import { Badge, Button, Card, ErrorBox, Input, Label } from "@/components/ui";
import { HostHomeSkeleton } from "@/components/skeletons";

export default function HostHome() {
  const identity = useIdentity();
  const appHost = useAppHost(identity);
  const events = useMyEvents(identity, appHost.data === true);
  const qc = useQueryClient();
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data, error } = await identity.supabase
        .from("events")
        .insert({ name: name.trim(), join_code: randomJoinCode() })
        .select("id")
        .single();
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["my-events"] });
      router.push(`/host/${data.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (identity.kind === "loading" || appHost.isPending) return <HostHomeSkeleton />;
  if (!appHost.data) {
    return (
      <main className="p-4 pt-10">
        <BecomeHost
          identity={identity}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["app-host"] });
            qc.invalidateQueries({ queryKey: ["is-host"] });
          }}
        />
      </main>
    );
  }
  if (events.isPending) return <HostHomeSkeleton />;

  return (
    <main className="grid gap-6 p-4 md:grid-cols-[1fr_320px]">
      <section>
        <h1 className="mb-3 text-2xl font-black">Your events</h1>
        {events.data?.length === 0 && <p className="text-zinc-500">No events yet. Create one on the right.</p>}
        <ul className="space-y-2">
          {events.data?.map((ev) => (
            <li key={ev.id}>
              <Link href={`/host/${ev.id}`} className="block">
                <Card className="flex items-center gap-3 hover:ring-brand-300">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{ev.name}</span>
                    <span className="font-mono text-sm text-zinc-500">{ev.join_code}</span>
                  </span>
                  <Badge tone={ev.status === "live" ? "green" : ev.status === "ended" ? "zinc" : "amber"}>{ev.status}</Badge>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <aside className="space-y-4">
        <Card>
          <h2 className="mb-3 font-bold">New event</h2>
          <form onSubmit={create} className="space-y-3">
            <div>
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="EA Young Engineers Hunt" required />
            </div>
            {error && <ErrorBox>{error}</ErrorBox>}
            <Button type="submit" className="w-full" loading={busy} disabled={!name.trim()}>Create</Button>
          </form>
        </Card>
        <HostPasswordCard identity={identity} />
      </aside>
    </main>
  );
}
