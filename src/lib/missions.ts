import type { MissionRow, SubmissionRow, TeamRow } from "./types";

export type MissionSort = "default" | "points";

/** Highest points first. Ties keep the host's order (sort_order, then the order given). */
export function sortByPointsDesc<T extends Pick<MissionRow, "points" | "sort_order">>(missions: readonly T[]): T[] {
  return missions
    .map((m, i) => ({ m, i }))
    .sort((a, b) => b.m.points - a.m.points || a.m.sort_order - b.m.sort_order || a.i - b.i)
    .map((x) => x.m);
}

/**
 * Does this submission count as the team having done the mission?
 * Pending counts, the same as what players see as completed (mySubmissionByMission in
 * event-shell.tsx). To count approved only, change this one line.
 */
export function countsAsDone(s: Pick<SubmissionRow, "status">): boolean {
  return s.status !== "rejected";
}

/** IDs of the missions that every team has done. Empty when the event has no teams. */
export function doneByAllTeams(
  missions: readonly Pick<MissionRow, "id">[],
  submissions: readonly Pick<SubmissionRow, "mission_id" | "team_id" | "status">[],
  teams: readonly Pick<TeamRow, "id">[],
): Set<string> {
  const done = new Set<string>();
  if (teams.length === 0) return done;
  const teamIds = new Set(teams.map((t) => t.id));
  const teamsByMission = new Map<string, Set<string>>();
  for (const s of submissions) {
    if (!countsAsDone(s) || !teamIds.has(s.team_id)) continue;
    let set = teamsByMission.get(s.mission_id);
    if (!set) teamsByMission.set(s.mission_id, (set = new Set()));
    set.add(s.team_id);
  }
  for (const m of missions) {
    if ((teamsByMission.get(m.id)?.size ?? 0) === teamIds.size) done.add(m.id);
  }
  return done;
}
