// Row types matching supabase/migrations/20261206000000_init.sql.

export type EventStatus = "draft" | "live" | "ended";
export type MissionType = "photo" | "video" | "text";
export type SubmissionStatus = "pending" | "approved" | "rejected";
export type MediaType = "photo" | "video";

export interface EventRow {
  id: string;
  name: string;
  join_code: string;
  mode: "team" | "solo";
  starts_at: string | null;
  ends_at: string | null;
  status: EventStatus;
  cover_url: string | null;
  created_by: string;
  created_at: string;
}

export interface TeamRow {
  id: string;
  event_id: string;
  name: string;
  colour: string;
  created_at: string;
}

export interface PlayerRow {
  event_id: string;
  user_id: string;
  team_id: string;
  display_name: string;
  avatar_url: string | null;
  is_guest: boolean;
  joined_at: string;
}

export interface MissionRow {
  id: string;
  event_id: string;
  title: string;
  description: string;
  type: MissionType;
  points: number;
  capture_only: boolean;
  needs_approval: boolean;
  release_at: string | null;
  unlock_after_mission_id: string | null;
  unlock_at_points: number | null;
  lat: number | null;
  lng: number | null;
  radius_m: number | null;
  sort_order: number;
  difficulty: "easy" | "medium" | "hard" | null;
  /** Optional host-chosen picture (public URL). Absent until the covers migration is applied. */
  cover_url?: string | null;
  created_at: string;
}

export interface MissionAnswerRow {
  mission_id: string;
  answers: string[];
}

export interface SubmissionRow {
  id: string;
  event_id: string;
  mission_id: string;
  team_id: string;
  user_id: string;
  text_answer: string | null;
  media_type: MediaType | null;
  media_path: string | null;
  thumb_path: string | null;
  duration_s: number | null;
  bytes: number | null;
  status: SubmissionStatus;
  points_awarded: number;
  host_comment: string | null;
  hidden: boolean;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
}

export interface PointAdjustmentRow {
  id: string;
  event_id: string;
  team_id: string;
  submission_id: string | null;
  delta: number;
  reason: string;
  created_by: string;
  created_at: string;
}

export interface LeaderboardRow {
  event_id: string;
  team_id: string;
  name: string;
  colour: string;
  total: number;
  completed: number;
  last_submission_at: string | null;
}

export interface BroadcastRow {
  id: string;
  event_id: string;
  message: string;
  created_by: string;
  created_at: string;
}

export interface LikeRow {
  submission_id: string;
  event_id: string;
  user_id: string;
  created_at: string;
}

export interface CommentRow {
  id: string;
  submission_id: string;
  event_id: string;
  user_id: string;
  body: string;
  created_at: string;
}

/** Shape returned by find_event_by_code(). */
export interface PublicEvent {
  id: string;
  name: string;
  status: EventStatus;
  starts_at: string | null;
  ends_at: string | null;
  cover_url: string | null;
  teams: Pick<TeamRow, "id" | "name" | "colour">[];
}

export type JoinResult = "joined" | "wrong_password" | "too_many_attempts";
/** "accepted": the mission has no set answer, so any answer counts. */
export type TextAnswerResult = "correct" | "accepted" | "pending" | "wrong" | "already_completed";

/** Feed reactions. Keep in step with the check constraint on public.reactions. */
export const REACTION_EMOJIS = ["😂", "😭", "🫠", "🔥", "💧", "🧠", "🧀", "🦆", "🐸", "🍝"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export interface ReactionRow {
  submission_id: string;
  event_id: string;
  user_id: string;
  emoji: ReactionEmoji;
  created_at: string;
}

/** A teammate asking a host to clear a submission so the team can redo the mission. */
export interface OverrideRequestRow {
  id: string;
  submission_id: string | null;
  event_id: string;
  team_id: string;
  mission_id: string;
  requested_by: string;
  reason: string;
  status: "pending" | "approved" | "denied";
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

/** A mission saved to the shared library, ready to add to any event. */
export interface MissionTemplateRow {
  id: string;
  title: string;
  description: string;
  type: MissionType;
  points: number;
  capture_only: boolean;
  needs_approval: boolean;
  answers: string[];
  cover_url: string | null;
  source_event_id: string | null;
  source_event_name: string;
  source_mission_id: string | null;
  created_by: string;
  created_at: string;
}
