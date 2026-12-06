-- Likes and comments on feed posts, and server-side enforcement of
-- unlockable missions (unlock_after_mission_id / unlock_at_points).

-- ─────────────────────────────────────────────────────────────
-- Likes
-- ─────────────────────────────────────────────────────────────

create table public.likes (
  submission_id  uuid not null references public.submissions on delete cascade,
  event_id       uuid not null references public.events on delete cascade,
  user_id        text not null default public.uid(),
  created_at     timestamptz not null default now(),
  primary key (submission_id, user_id)
);
create index on public.likes (event_id);

alter table public.likes enable row level security;
revoke all on public.likes from anon;
revoke insert on public.likes from authenticated;
grant insert (submission_id, event_id) on public.likes to authenticated;

create policy "players and hosts read likes" on public.likes
  for select to authenticated using (public.is_player(event_id) or public.is_host(event_id));
create policy "players like posts in their event" on public.likes
  for insert to authenticated with check (
    public.is_player(event_id)
    and exists (select 1 from public.submissions s where s.id = submission_id and s.event_id = likes.event_id)
  );
create policy "players unlike their own" on public.likes
  for delete to authenticated using (user_id = public.uid() or public.is_host(event_id));

-- ─────────────────────────────────────────────────────────────
-- Comments
-- ─────────────────────────────────────────────────────────────

create table public.comments (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references public.submissions on delete cascade,
  event_id       uuid not null references public.events on delete cascade,
  user_id        text not null default public.uid(),
  body           text not null check (char_length(body) between 1 and 300),
  created_at     timestamptz not null default now()
);
create index on public.comments (submission_id, created_at);
create index on public.comments (event_id);

alter table public.comments enable row level security;
revoke all on public.comments from anon;
revoke insert on public.comments from authenticated;
grant insert (submission_id, event_id, body) on public.comments to authenticated;

create policy "players and hosts read comments" on public.comments
  for select to authenticated using (public.is_player(event_id) or public.is_host(event_id));
create policy "players comment in their event" on public.comments
  for insert to authenticated with check (
    (public.is_player(event_id) or public.is_host(event_id))
    and public.event_is_open(event_id)
    and exists (select 1 from public.submissions s where s.id = submission_id and s.event_id = comments.event_id)
  );
create policy "own or host deletes comments" on public.comments
  for delete to authenticated using (user_id = public.uid() or public.is_host(event_id));

alter publication supabase_realtime add table public.likes, public.comments;

-- ─────────────────────────────────────────────────────────────
-- Unlockable missions: enforced on the server, not just hidden in the UI
-- ─────────────────────────────────────────────────────────────

create or replace function public.mission_unlocked(p_mission_id uuid, p_team_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    (m.unlock_after_mission_id is null
      or exists (select 1 from public.submissions s
                 where s.mission_id = m.unlock_after_mission_id and s.team_id = p_team_id and s.status <> 'rejected'))
    and
    (m.unlock_at_points is null
      or coalesce((select total from public.leaderboard l where l.team_id = p_team_id), 0) >= m.unlock_at_points)
  from public.missions m
  where m.id = p_mission_id
$$;
revoke execute on function public.mission_unlocked(uuid, uuid) from public, anon;
grant execute on function public.mission_unlocked(uuid, uuid) to authenticated;

-- Media submissions: block locked missions in the insert trigger.
create or replace function public.tg_submission_defaults() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  m public.missions;
begin
  select * into m from public.missions where id = new.mission_id;
  if m.id is null or m.event_id <> new.event_id then
    raise exception 'Mission does not belong to this event';
  end if;

  if m.type not in ('photo', 'video') and new.media_type is not null then
    raise exception 'This mission does not take photos or videos';
  end if;
  if m.type in ('photo', 'video') then
    if new.media_type is distinct from m.type or new.media_path is null then
      raise exception 'This mission needs a %', m.type;
    end if;
    if m.type = 'video' and new.duration_s is null then
      raise exception 'Video duration is required';
    end if;
    if m.release_at is not null and m.release_at > now() then
      raise exception 'Mission not released yet';
    end if;
    if not public.mission_unlocked(m.id, new.team_id) then
      raise exception 'Mission is locked';
    end if;
    new.user_id        := public.uid();
    new.text_answer    := null;
    new.host_comment   := null;
    new.hidden         := false;
    new.reviewed_at    := null;
    new.reviewed_by    := null;
    if m.needs_approval then
      new.status := 'pending';
      new.points_awarded := 0;
    else
      new.status := 'approved';
      new.points_awarded := m.points;
    end if;
  end if;
  return new;
end $$;

-- Text answers: same check.
create or replace function public.submit_text_answer(p_mission_id uuid, p_answer text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m       public.missions;
  v_team  uuid;
  v_norm  text := lower(trim(regexp_replace(coalesce(p_answer, ''), '\s+', ' ', 'g')));
  v_ok    boolean;
begin
  select * into m from public.missions where id = p_mission_id;
  if m.id is null or m.type <> 'text' then
    raise exception 'Not a text mission';
  end if;

  v_team := public.my_team(m.event_id);
  if v_team is null then
    raise exception 'Not a player in this event';
  end if;
  if not public.event_is_open(m.event_id) then
    raise exception 'The event is not open';
  end if;
  if m.release_at is not null and m.release_at > now() then
    raise exception 'Mission not released yet';
  end if;
  if not public.mission_unlocked(m.id, v_team) then
    raise exception 'Mission is locked';
  end if;

  if exists (select 1 from public.submissions
             where mission_id = m.id and team_id = v_team and status <> 'rejected') then
    return 'already_completed';
  end if;

  select exists (
    select 1 from public.mission_answers a, unnest(a.answers) ans
    where a.mission_id = m.id
      and lower(trim(regexp_replace(ans, '\s+', ' ', 'g'))) = v_norm
  ) into v_ok;

  if not v_ok then
    return 'wrong';
  end if;

  insert into public.submissions
    (event_id, mission_id, team_id, user_id, text_answer, status, points_awarded)
  values
    (m.event_id, m.id, v_team, public.uid(), trim(p_answer),
     case when m.needs_approval then 'pending' else 'approved' end,
     case when m.needs_approval then 0 else m.points end)
  on conflict do nothing;

  if not found then
    return 'already_completed';
  end if;
  return case when m.needs_approval then 'pending' else 'correct' end;
end $$;
