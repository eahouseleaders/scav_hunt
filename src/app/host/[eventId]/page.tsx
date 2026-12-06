"use client";

import { useState } from "react";
import { useHost } from "@/components/host-context";
import { errorMessage, randomJoinCode } from "@/lib/format";
import type { EventStatus } from "@/lib/types";
import { Button, Card, ErrorBox, Input, Label, Toast } from "@/components/ui";
import { BroadcastCard } from "./broadcast-card";

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v: string) {
  return v ? new Date(v).toISOString() : null;
}

export default function HostSettings() {
  const { identity, event, refresh, players, submissions } = useHost();
  const [name, setName] = useState(event.name);
  const [code, setCode] = useState(event.join_code);
  const [startsAt, setStartsAt] = useState(toLocalInput(event.starts_at));
  const [endsAt, setEndsAt] = useState(toLocalInput(event.ends_at));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const joinUrl = typeof window !== "undefined" ? `${window.location.origin}/join?code=${event.join_code}` : "";

  async function save(patch: Record<string, unknown>, msg = "Saved") {
    setBusy(true);
    setError(null);
    try {
      const { error } = await identity.supabase.from("events").update(patch).eq("id", event.id);
      if (error) throw error;
      refresh();
      // Trailing space alternates so the same message re-shows.
      setToast((prev) => (prev === msg ? msg + " " : msg));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const setStatus = (status: EventStatus) =>
    save({ status }, status === "live" ? "Event is live" : status === "ended" ? "Event ended" : "Back to draft");

  return (
    <main className="grid gap-4 p-4 md:grid-cols-2">
      <Card>
        <h2 className="mb-3 font-bold">Status</h2>
        <p className="mb-3 text-sm text-zinc-600">
          {players.length} players · {submissions.length} submissions
        </p>
        <div className="flex flex-wrap gap-2">
          {event.status !== "live" && (
            <Button onClick={() => setStatus("live")} loading={busy}>Open event</Button>
          )}
          {event.status === "live" && (
            <Button variant="danger" onClick={() => confirm("End the event? Submissions will close.") && setStatus("ended")} loading={busy}>
              End event
            </Button>
          )}
          {event.status === "ended" && (
            <Button variant="secondary" onClick={() => setStatus("live")} loading={busy}>Reopen</Button>
          )}
          {event.status === "live" && (
            <Button variant="secondary" onClick={() => setStatus("draft")} loading={busy}>Back to draft</Button>
          )}
        </div>
        <p className="mt-3 text-xs text-zinc-500">
          Draft: hidden from the join page. Live: players can join and submit (within the start/end times, if set). Ended: read-only with final standings.
        </p>
      </Card>

      <Card>
        <h2 className="mb-3 font-bold">Join</h2>
        <p className="font-mono text-3xl font-black tracking-widest">{event.join_code}</p>
        <p className="mt-1 break-all text-sm text-zinc-600">{joinUrl}</p>
        <div className="mt-3 flex gap-2">
          <Button variant="secondary" onClick={() => navigator.clipboard.writeText(joinUrl).then(() => setToast("Link copied "))}>
            Copy link
          </Button>
          <Button variant="secondary" onClick={() => { const c = randomJoinCode(); setCode(c); save({ join_code: c }, "New code"); }}>
            New code
          </Button>
        </div>
        <p className="mt-3 text-xs text-zinc-500">Put the link or code on a slide. Team passwords go to the team captains, not on the slide.</p>
      </Card>

      <BroadcastCard onSent={() => setToast((p) => (p === "Sent" ? "Sent " : "Sent"))} />

      <Card className="md:col-span-2">
        <h2 className="mb-3 font-bold">Details</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({
              name: name.trim(),
              join_code: code.trim().toUpperCase(),
              starts_at: fromLocalInput(startsAt),
              ends_at: fromLocalInput(endsAt),
            });
          }}
          className="grid gap-3 md:grid-cols-2"
        >
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <Label>Join code (4–12 letters/digits)</Label>
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} className="font-mono" required />
          </div>
          <div>
            <Label>Starts at (optional)</Label>
            <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </div>
          <div>
            <Label>Ends at (optional; submissions lock)</Label>
            <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </div>
          {error && <div className="md:col-span-2"><ErrorBox>{error}</ErrorBox></div>}
          <div className="md:col-span-2">
            <Button type="submit" loading={busy}>Save details</Button>
          </div>
        </form>
      </Card>
      <Toast message={toast} tone="green" />
    </main>
  );
}
