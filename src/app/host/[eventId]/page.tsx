"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useHost } from "@/components/host-context";
import { useLeaderboard } from "@/components/event-context";
import { JOIN_CODE_LENGTH, errorMessage, randomJoinCode } from "@/lib/format";
import { removeCover } from "@/lib/media/cover";
import type { EventStatus } from "@/lib/types";
import { Button, Card, ErrorBox, Input, Label, Toast } from "@/components/ui";
import { CoverPicker } from "@/components/cover-picker";
import { JoinShare } from "@/components/qr";
import { MonitorIcon } from "@/components/icons";
import { BroadcastCard } from "./broadcast-card";

const BUCKET_MIN = 15;
const BUCKETS = 12; // 3 hours of 15-minute bars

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
  const { identity, event, refresh, players, submissions, teams } = useHost();
  const [name, setName] = useState(event.name);
  const [code, setCode] = useState(event.join_code);
  const [startsAt, setStartsAt] = useState(toLocalInput(event.starts_at));
  const [endsAt, setEndsAt] = useState(toLocalInput(event.ends_at));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const coverUrl = event.cover_url ?? "";

  async function save(patch: Record<string, unknown>, msg = "Saved"): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const { error } = await identity.supabase.from("events").update(patch).eq("id", event.id);
      if (error) throw error;
      refresh();
      // Trailing space alternates so the same message re-shows.
      setToast((prev) => (prev === msg ? msg + " " : msg));
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function setCover(url: string) {
    const old = event.cover_url;
    const ok = await save({ cover_url: url || null }, url ? "Cover saved" : "Cover removed");
    if (ok && old && old !== url) await removeCover(identity.supabase, old);
  }

  const setStatus = (status: EventStatus) =>
    save({ status }, status === "live" ? "Event is live" : status === "ended" ? "Event ended" : "Back to draft");

  return (
    <main className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
      <Stats />

      <Card>
        <h2 className="mb-3 font-bold">Status</h2>
        <p className="mb-3 text-sm text-zinc-600">
          {teams.length} teams · {players.length} players · {submissions.length} submissions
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
        <JoinShare code={event.join_code} eventName={event.name} onMessage={(m) => setToast((p) => (p === m ? m + " " : m))} />
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" className="px-3 py-2 text-sm" onClick={() => { const c = randomJoinCode(); setCode(c); save({ join_code: c }, "New code"); }}>
            New code
          </Button>
          <Link
            href={`/host/${event.id}/screen`}
            className="inline-flex items-center justify-center gap-2 rounded-md border-2 border-brand-600 bg-white px-3 py-2 text-sm font-bold text-brand-600 hover:bg-brand-50"
          >
            <MonitorIcon className="h-4 w-4" /> Open projector
          </Link>
        </div>
        <p className="mt-3 text-xs text-zinc-500">
          Put the QR code or link on a slide, or open the projector view, which shows the QR code next to the leaderboard. Team passwords go to the team captains, not on the slide.
        </p>
      </Card>

      <BroadcastCard onSent={() => setToast((p) => (p === "Sent" ? "Sent " : "Sent"))} />

      <Card>
        <h2 className="mb-3 font-bold">Event cover</h2>
        <CoverPicker
          supabase={identity.supabase}
          eventId={event.id}
          kind="event"
          value={coverUrl}
          onChange={setCover}
          label="Cover photo (optional)"
          hint="Shown beside the heading when players join and at the top of their missions page."
        />
      </Card>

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
          className="grid grid-cols-1 gap-3 md:grid-cols-2"
        >
          <div>
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <Label>Join code (5 letters/digits)</Label>
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, JOIN_CODE_LENGTH))} minLength={JOIN_CODE_LENGTH} maxLength={JOIN_CODE_LENGTH} className="font-mono" required />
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
      <p className="text-left text-xs text-zinc-400 md:col-span-2">Created by Victor Lim ESS2026</p>
      <Toast message={toast} tone="green" />
    </main>
  );
}

/** Live numbers for the host: who's playing, what's waiting, and how busy the last few hours were. */
function Stats() {
  const { event, submissions, players, teams } = useHost();
  const lb = useLeaderboard(event.id);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const { pending, lastHour, busiest, bars, peak } = useMemo(() => {
    const live = submissions.filter((s) => s.status !== "rejected");
    const pending = submissions.filter((s) => s.status === "pending").length;
    const lastHour = live.filter((s) => now - new Date(s.created_at).getTime() < 3_600_000).length;
    const perTeam = new Map<string, number>();
    for (const s of live) perTeam.set(s.team_id, (perTeam.get(s.team_id) ?? 0) + 1);
    const top = [...perTeam.entries()].sort((a, b) => b[1] - a[1])[0];
    const busiest = top ? { name: teams.find((t) => t.id === top[0])?.name ?? "Unknown", count: top[1] } : null;
    const bars = Array<number>(BUCKETS).fill(0);
    for (const s of live) {
      const ago = Math.floor((now - new Date(s.created_at).getTime()) / (BUCKET_MIN * 60_000));
      if (ago >= 0 && ago < BUCKETS) bars[BUCKETS - 1 - ago]++;
    }
    return { pending, lastHour, busiest, bars, peak: Math.max(1, ...bars) };
  }, [submissions, teams, now]);

  const leader = lb.data?.[0];
  return (
    <section className="md:col-span-2" aria-label="Event stats">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Players" value={players.length} sub={`${teams.length} teams`} />
        <Tile label="Waiting for review" value={pending} sub={pending ? "Open the review queue" : "All caught up"} href={`/host/${event.id}/review`} hot={pending > 0} />
        <Tile label="Posts in the last hour" value={lastHour} sub={`${submissions.length} in total`} />
        <Tile
          label={leader && leader.total > 0 ? "In the lead" : "Most active team"}
          value={leader && leader.total > 0 ? leader.name : (busiest?.name ?? "–")}
          sub={leader && leader.total > 0 ? `${leader.total} pts` : busiest ? `${busiest.count} posts` : "No posts yet"}
          text
        />
      </div>
      <Card className="mt-3">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-bold">Activity</h2>
          <span className="text-xs text-zinc-500">Posts per {BUCKET_MIN} min, last {(BUCKETS * BUCKET_MIN) / 60} h</span>
        </div>
        <div className="flex h-20 items-end gap-1" role="img" aria-label={`Posts per ${BUCKET_MIN} minutes over the last 3 hours: ${bars.join(", ")}`}>
          {bars.map((n, i) => (
            <div key={i} className="flex h-full flex-1 flex-col justify-end" title={`${n} post${n === 1 ? "" : "s"}`}>
              <div className={n ? "bg-brand-600" : "bg-zinc-200"} style={{ height: n ? `${Math.max(8, (n / peak) * 100)}%` : "3px" }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-zinc-400">
          <span>3 h ago</span>
          <span>now</span>
        </div>
      </Card>
    </section>
  );
}

function Tile({ label, value, sub, href, hot, text }: { label: string; value: string | number; sub?: string; href?: string; hot?: boolean; text?: boolean }) {
  const body = (
    <div className={`h-full border p-4 ${hot ? "border-brand-600 bg-brand-50" : "border-zinc-300 bg-white"} rounded-md`}>
      <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">{label}</p>
      <p className={`mt-1 truncate font-black ${text ? "text-xl" : "text-3xl tabular-nums"} ${hot ? "text-brand-700" : "text-navy"}`}>{value}</p>
      {sub && <p className="truncate text-xs text-zinc-500">{sub}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}
