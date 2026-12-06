"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useIdentity } from "@/lib/supabase/client";
import type { PointAdjustmentRow, SubmissionRow, TeamRow } from "@/lib/types";

/**
 * Points over time, one line per team (the CTF-style race graph from scavhunt).
 * Colour = team colour (identity); lines are direct-labelled at their ends and
 * a legend sits above; hover shows a crosshair + tooltip. The ranked list on
 * the leaderboard page is the table view.
 */
export function PointsChart({
  eventId,
  teams,
  submissions,
  startAt,
}: {
  eventId: string;
  teams: TeamRow[];
  submissions: SubmissionRow[];
  startAt: string | null;
}) {
  const { kind, uid, supabase } = useIdentity();
  const adjustments = useQuery({
    queryKey: ["adjustments", eventId, uid],
    enabled: kind === "clerk" || kind === "guest",
    queryFn: async () => {
      const { data, error } = await supabase.from("point_adjustments").select("*").eq("event_id", eventId);
      if (error) throw error;
      return data as PointAdjustmentRow[];
    },
    refetchInterval: 30_000,
  });

  // "Now" ticks every 30 s so the right edge of the chart keeps moving.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const series = useMemo(() => {
    const events: { t: number; team: string; d: number }[] = [];
    for (const s of submissions) if (s.status === "approved" && s.points_awarded) events.push({ t: +new Date(s.created_at), team: s.team_id, d: s.points_awarded });
    for (const a of adjustments.data ?? []) events.push({ t: +new Date(a.created_at), team: a.team_id, d: a.delta });
    events.sort((a, b) => a.t - b.t);
    const t0 = startAt ? +new Date(startAt) : events[0]?.t ?? now;
    const tEnd = Math.max(now, events.at(-1)?.t ?? t0);
    const totals = new Map(teams.map((t) => [t.id, 0]));
    const pts = new Map(teams.map((t) => [t.id, [{ t: t0, v: 0 }]]));
    for (const e of events) {
      if (!totals.has(e.team)) continue;
      const v = (totals.get(e.team) ?? 0) + e.d;
      totals.set(e.team, v);
      pts.get(e.team)!.push({ t: e.t, v });
    }
    for (const t of teams) pts.get(t.id)!.push({ t: tEnd, v: totals.get(t.id) ?? 0 });
    return { t0, tEnd, pts, max: Math.max(1, ...totals.values()) };
  }, [submissions, adjustments.data, teams, startAt, now]);

  const W = 360, H = 180, PL = 36, PR = 64, PT = 8, PB = 22;
  const x = (t: number) => PL + ((t - series.t0) / Math.max(1, series.tEnd - series.t0)) * (W - PL - PR);
  const y = (v: number) => PT + (1 - v / series.max) * (H - PT - PB);
  const [hover, setHover] = useState<number | null>(null); // timestamp

  const path = (id: string) => {
    const p = series.pts.get(id)!;
    // Step line: points only change at a submission.
    return p.map((pt, i) => (i === 0 ? `M${x(pt.t)},${y(pt.v)}` : `H${x(pt.t)}V${y(pt.v)}`)).join(" ");
  };
  const valueAt = (id: string, t: number) => {
    const p = series.pts.get(id)!;
    let v = 0;
    for (const pt of p) if (pt.t <= t) v = pt.v; else break;
    return v;
  };
  const yTicks = [0, 0.5, 1].map((f) => Math.round(series.max * f));
  const fmtTime = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  if (submissions.filter((s) => s.status === "approved").length === 0) return null;

  return (
    <figure className="rounded-md bg-white p-3 shadow-sm ring-1 ring-zinc-300">
      <figcaption className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
        <span className="font-semibold text-zinc-800">Points over time</span>
        {teams.map((t) => (
          <span key={t.id} className="flex items-center gap-1">
            <span className="inline-block h-2 w-3 rounded-sm" style={{ background: t.colour }} /> {t.name}
          </span>
        ))}
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const f = Math.min(1, Math.max(0, (px - PL) / (W - PL - PR)));
          setHover(series.t0 + f * (series.tEnd - series.t0));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} stroke="#e4e4e7" strokeWidth={1} />
            <text x={PL - 4} y={y(v) + 3} textAnchor="end" fontSize={9} fill="#71717a">{v}</text>
          </g>
        ))}
        <text x={PL} y={H - 6} fontSize={9} fill="#71717a">{fmtTime(series.t0)}</text>
        <text x={W - PR} y={H - 6} fontSize={9} fill="#71717a" textAnchor="end">{fmtTime(series.tEnd)}</text>

        {teams.map((t) => (
          <path key={t.id} d={path(t.id)} fill="none" stroke={t.colour} strokeWidth={2} strokeLinejoin="round" />
        ))}
        {teams.length <= 4 &&
          endLabels(teams.map((t) => ({ id: t.id, name: t.name, v: valueAt(t.id, series.tEnd) })), y, PT + 6, H - PB).map((l) => (
            <text key={l.id} x={W - PR + 4} y={l.y} fontSize={9} fill="#3f3f46" fontWeight={600}>
              {l.name} {l.v}
            </text>
          ))}

        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PT} y2={H - PB} stroke="#a1a1aa" strokeWidth={1} strokeDasharray="3 3" />
            {teams.map((t) => (
              <circle key={t.id} cx={x(hover)} cy={y(valueAt(t.id, hover))} r={4} fill={t.colour} stroke="#fff" strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-zinc-700">
          <span className="font-semibold">{fmtTime(hover)}</span>
          {teams.map((t) => (
            <span key={t.id}>{t.name}: {valueAt(t.id, hover)}</span>
          ))}
        </div>
      )}
    </figure>
  );
}

/**
 * End-of-line labels, pushed apart so teams on the same score don't print on top of each other.
 * Highest score first; each label sits at least one line below the one above it.
 */
function endLabels<T extends { v: number }>(items: T[], y: (v: number) => number, top: number, bottom: number): (T & { y: number })[] {
  const GAP = 11;
  const sorted = [...items].sort((a, b) => b.v - a.v).map((it) => ({ ...it, y: y(it.v) + 3 }));
  for (let i = 0; i < sorted.length; i++) {
    const min = i === 0 ? top : sorted[i - 1].y + GAP;
    if (sorted[i].y < min) sorted[i].y = min;
  }
  // If the stack ran off the bottom, shift it back up as a block.
  const overflow = (sorted.at(-1)?.y ?? 0) - bottom;
  if (overflow > 0) for (const l of sorted) l.y -= overflow;
  return sorted;
}
