import type { MissionRow, SubmissionRow, TeamRow } from "./types";

/** "default" is the host's saved order, shown to people as "Time released". */
export const MISSION_SORTS = ["default", "points", "alpha"] as const;
export type MissionSort = (typeof MISSION_SORTS)[number];

/** Highest points first. Ties keep the host's order (sort_order, then the order given). */
export function sortByPointsDesc<T extends Pick<MissionRow, "points" | "sort_order">>(missions: readonly T[]): T[] {
  return missions
    .map((m, i) => ({ m, i }))
    .sort((a, b) => b.m.points - a.m.points || a.m.sort_order - b.m.sort_order || a.i - b.i)
    .map((x) => x.m);
}

/** A to Z by title, ignoring case, with numbers in number order ("Task 2" before "Task 10"). */
export function sortByTitle<T extends Pick<MissionRow, "title">>(missions: readonly T[]): T[] {
  return missions
    .map((m, i) => ({ m, i }))
    .sort((a, b) => a.m.title.trim().localeCompare(b.m.title.trim(), undefined, { sensitivity: "base", numeric: true }) || a.i - b.i)
    .map((x) => x.m);
}

/** Applies a sort choice. "default" returns the list as given (the host's saved order). */
export function sortMissions<T extends Pick<MissionRow, "title" | "points" | "sort_order">>(missions: readonly T[], sort: MissionSort): readonly T[] {
  return sort === "points" ? sortByPointsDesc(missions) : sort === "alpha" ? sortByTitle(missions) : missions;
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
