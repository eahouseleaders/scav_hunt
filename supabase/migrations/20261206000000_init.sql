-- Scav Hunt: initial schema, RLS, functions and storage.
-- See docs/Scav Hunt Build Plan (Goosechase-style).md → Data model and security.
--
-- Identity: every user column stores auth.jwt()->>'sub'.
--   Clerk players → Clerk user ID (text, "user_…")
--   Guests        → Supabase anonymous user UUID (as text)

create extension if not exists pgcrypto with schema extensions;

-- ─────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────

create or replace function public.uid() returns text
language sql stable
as $$ select nullif(auth.jwt()->>'sub', '') $$;

create or replace function public.is_anonymous_user() returns boolean
language sql stable
as $$ select coalesce((auth.jwt()->>'is_anonymous')::boolean, false) $$;

-- ─────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────

create table public.events (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  join_code   text not null unique check (join_code ~ '^[A-Z0-9]{4,12}$'),
  mode        text not null default 'team' check (mode in ('team', 'solo')),
  starts_at   timestamptz,
  ends_at     timestamptz,
  status      text not null default 'draft' check (status in ('draft', 'live', 'ended')),
  cover_url   text,
  created_by  text not null default public.uid(),
  created_at  timestamptz not null default now()
);

create table public.event_hosts (
  event_id  uuid not null references public.events on delete cascade,
  user_id   text not null,
  role      text not null default 'host' check (role in ('owner', 'host')),
  primary key (event_id, user_id)
);

create table public.teams (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.events on delete cascade,
  name           text not null,
  colour         text not null default '#6366f1',
  password_hash  text not null,
  created_at     timestamptz not null default now(),
  unique (event_id, name)
);

create table public.players (
  event_id      uuid not null references public.events on delete cascade,
  user_id       text not null,
  team_id       uuid not null references public.teams on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 40),
  avatar_url    text,
  is_guest      boolean not null default false,
  joined_at     timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index on public.players (team_id);

create table public.missions (
  id                       uuid primary key default gen_random_uuid(),
  event_id                 uuid not null references public.events on delete cascade,
  title                    text not null,
  description              text not null default '',
  type                     text not null check (type in ('photo', 'video', 'text', 'gps')),
  points                   integer not null default 100 check (points >= 0),
  capture_only             boolean not null default false,
  needs_approval           boolean not null default false,
  release_at               timestamptz,
  unlock_after_mission_id  uuid references public.missions on delete set null,
  unlock_at_points         integer,
  lat                      double precision,
  lng                      double precision,
  radius_m                 integer,
  sort_order               integer not null default 0,
  difficulty               text check (difficulty in ('easy', 'medium', 'hard')),
  created_at               timestamptz not null default now()
);
create index on public.missions (event_id, sort_order);

-- Host-only: correct answers for text missions never reach a phone.
create table public.mission_answers (
  mission_id  uuid primary key references public.missions on delete cascade,
  answers     text[] not null default '{}'
);

create table public.submissions (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events on delete cascade,
  mission_id      uuid not null references public.missions on delete cascade,
  team_id         uuid not null references public.teams on delete cascade,
  user_id         text not null default public.uid(),
  text_answer     text,
  media_type      text check (media_type in ('photo', 'video')),
  media_path      text,
  thumb_path      text,
  duration_s      numeric(5, 2) check (duration_s is null or (duration_s > 0 and duration_s <= 20.5)),
  bytes           integer check (bytes is null or bytes <= 10485760),
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  points_awarded  integer not null default 0,
  host_comment    text,
  hidden          boolean not null default false,
  created_at      timestamptz not null default now(),
  reviewed_at     timestamptz,
  reviewed_by     text
);
-- One live submission per team per mission; a rejection reopens the mission.
create unique index submissions_one_per_team_mission
  on public.submissions (mission_id, team_id) where status <> 'rejected';
create index on public.submissions (event_id, created_at desc);
create index on public.submissions (team_id);

create table public.point_adjustments (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.events on delete cascade,
  team_id        uuid not null references public.teams on delete cascade,
  submission_id  uuid references public.submissions on delete set null,
  delta          integer not null,
  reason         text not null default '',
  created_by     text not null default public.uid(),
  created_at     timestamptz not null default now()
);
create index on public.point_adjustments (team_id);

-- Wrong team-password attempts, for rate limiting join_team().
create table public.join_attempts (
  id          bigint generated always as identity primary key,
  user_id     text not null,
  attempted_at timestamptz not null default now()
);
create index on public.join_attempts (user_id, attempted_at desc);

-- ─────────────────────────────────────────────────────────────
-- Membership helpers (security definer so RLS policies can call them
-- without recursing into the players / event_hosts policies)
-- ─────────────────────────────────────────────────────────────

create or replace function public.is_player(p_event_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.players
    where event_id = p_event_id and user_id = public.uid()
  )
$$;

create or replace function public.is_host(p_event_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.event_hosts
    where event_id = p_event_id and user_id = public.uid()
  )
$$;

create or replace function public.my_team(p_event_id uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select team_id from public.players
  where event_id = p_event_id and user_id = public.uid()
$$;

create or replace function public.event_is_open(p_event_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.events
    where id = p_event_id
      and status = 'live'
      and (starts_at is null or now() >= starts_at)
      and (ends_at is null or now() < ends_at)
  )
$$;

-- ─────────────────────────────────────────────────────────────
-- Triggers
-- ─────────────────────────────────────────────────────────────

-- Whoever creates an event becomes its owner.
create or replace function public.tg_event_owner() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.event_hosts (event_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict do nothing;
  return new;
end $$;

create trigger event_owner after insert on public.events
for each row execute function public.tg_event_owner();

-- Players can't choose their own status, points or identity, and the
-- media must match the mission type. Instant scoring when no approval needed.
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

  -- Text submissions are written by submit_text_answer(), which sets these itself
  -- and never sends media. Anything else with media on a non-media mission is rejected.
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

create trigger submission_defaults before insert on public.submissions
for each row execute function public.tg_submission_defaults();

-- ─────────────────────────────────────────────────────────────
-- Column privileges (on top of RLS)
-- ─────────────────────────────────────────────────────────────

-- Nobody signed-out gets anything.
revoke all on all tables in schema public from anon;

-- Team password hashes are never readable or writable directly.
revoke select, insert, update on public.teams from authenticated;
grant select (id, event_id, name, colour, created_at) on public.teams to authenticated;
grant update (name, colour) on public.teams to authenticated;

-- Players only join through join_team().
revoke insert on public.players from authenticated;
-- Hosts may rename or move players.
revoke update on public.players from authenticated;
grant update (display_name, team_id) on public.players to authenticated;

-- Players insert media submissions with only these columns; the trigger sets the rest.
revoke insert on public.submissions from authenticated;
grant insert (event_id, mission_id, team_id, media_type, media_path, thumb_path, duration_s, bytes)
  on public.submissions to authenticated;

-- Internal table.
revoke all on public.join_attempts from authenticated;

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────

alter table public.events            enable row level security;
alter table public.event_hosts       enable row level security;
alter table public.teams             enable row level security;
alter table public.players           enable row level security;
alter table public.missions          enable row level security;
alter table public.mission_answers   enable row level security;
alter table public.submissions       enable row level security;
alter table public.point_adjustments enable row level security;
alter table public.join_attempts     enable row level security;

-- events
create policy "players and hosts read their events" on public.events
  -- created_by: lets insert … returning work before the owner trigger has run.
  for select to authenticated using (public.is_player(id) or public.is_host(id) or created_by = public.uid());
-- Only signed-in (Clerk) users can create events; guests can't.
create policy "signed-in users create events" on public.events
  for insert to authenticated
  with check (not public.is_anonymous_user() and created_by = public.uid());
create policy "hosts update events" on public.events
  for update to authenticated using (public.is_host(id)) with check (public.is_host(id));
create policy "hosts delete events" on public.events
  for delete to authenticated using (public.is_host(id));

-- event_hosts
create policy "hosts read hosts" on public.event_hosts
  for select to authenticated using (public.is_host(event_id));

-- teams (created through create_team(), so no insert policy)
create policy "players and hosts read teams" on public.teams
  for select to authenticated using (public.is_player(event_id) or public.is_host(event_id));
create policy "hosts update teams" on public.teams
  for update to authenticated using (public.is_host(event_id)) with check (public.is_host(event_id));
create policy "hosts delete teams" on public.teams
  for delete to authenticated using (public.is_host(event_id));

-- players
create policy "players and hosts read players" on public.players
  for select to authenticated using (public.is_player(event_id) or public.is_host(event_id));
create policy "hosts update players" on public.players
  for update to authenticated using (public.is_host(event_id)) with check (public.is_host(event_id));
create policy "hosts remove players" on public.players
  for delete to authenticated using (public.is_host(event_id));

-- missions
create policy "players read released missions" on public.missions
  for select to authenticated using (
    public.is_host(event_id)
    or (public.is_player(event_id) and (release_at is null or release_at <= now()))
  );
create policy "hosts write missions" on public.missions
  for all to authenticated using (public.is_host(event_id)) with check (public.is_host(event_id));

-- mission_answers (host only)
create policy "hosts manage answers" on public.mission_answers
  for all to authenticated
  using (public.is_host((select event_id from public.missions where id = mission_id)))
  with check (public.is_host((select event_id from public.missions where id = mission_id)));

-- submissions
create policy "players read visible submissions" on public.submissions
  for select to authenticated using (
    public.is_host(event_id)
    or (public.is_player(event_id) and (not hidden or team_id = public.my_team(event_id)))
  );
create policy "players submit media for their own team while live" on public.submissions
  for insert to authenticated with check (
    team_id = public.my_team(event_id)
    and public.event_is_open(event_id)
    and media_type in ('photo', 'video')
  );
create policy "hosts review submissions" on public.submissions
  for update to authenticated using (public.is_host(event_id)) with check (public.is_host(event_id));
create policy "hosts delete submissions" on public.submissions
  for delete to authenticated using (public.is_host(event_id));

-- point_adjustments
create policy "players and hosts read adjustments" on public.point_adjustments
  for select to authenticated using (public.is_player(event_id) or public.is_host(event_id));
create policy "hosts write adjustments" on public.point_adjustments
  for all to authenticated using (public.is_host(event_id)) with check (public.is_host(event_id));

-- join_attempts: no policies → no direct access.

-- ─────────────────────────────────────────────────────────────
-- Leaderboard (security_invoker so RLS applies to the caller)
-- ─────────────────────────────────────────────────────────────

create view public.leaderboard with (security_invoker = true) as
select
  t.event_id,
  t.id      as team_id,
  t.name,
  t.colour,
  coalesce(s.points, 0) + coalesce(a.delta, 0) as total,
  coalesce(s.completed, 0)                      as completed,
  s.last_at                                     as last_submission_at
from public.teams t
left join (
  select team_id,
         sum(points_awarded)::integer as points,
         count(*)::integer            as completed,
         max(created_at)              as last_at
  from public.submissions
  where status = 'approved'
  group by team_id
) s on s.team_id = t.id
left join (
  select team_id, sum(delta)::integer as delta
  from public.point_adjustments
  group by team_id
) a on a.team_id = t.id;

grant select on public.leaderboard to authenticated;

-- ─────────────────────────────────────────────────────────────
-- RPC functions
-- ─────────────────────────────────────────────────────────────

-- Join page: look up an event and its teams by join code, before you're a player.
-- Callable by anon too: the join page runs before sign-in. Returns only public info.
create or replace function public.find_event_by_code(p_code text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id,
    'name', e.name,
    'status', e.status,
    'starts_at', e.starts_at,
    'ends_at', e.ends_at,
    'cover_url', e.cover_url,
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'colour', t.colour) order by t.name)
      from public.teams t where t.event_id = e.id
    ), '[]'::jsonb)
  )
  from public.events e
  where e.join_code = upper(trim(p_code)) and e.status <> 'draft'
$$;

-- Join (or switch to) a team with its password. Everyone needs the password.
-- Returns 'joined', 'wrong_password' or 'too_many_attempts'.
-- Wrong attempts return instead of raising, so the attempt row is kept.
create or replace function public.join_team(
  p_event_id uuid, p_team_id uuid, p_password text, p_display_name text
) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid  text := public.uid();
  v_hash text;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  if (select count(*) from public.join_attempts
      where user_id = v_uid and attempted_at > now() - interval '1 minute') >= 5 then
    return 'too_many_attempts';
  end if;

  select t.password_hash into v_hash
  from public.teams t
  join public.events e on e.id = t.event_id
  where t.id = p_team_id and t.event_id = p_event_id and e.status <> 'ended';
  if v_hash is null then
    raise exception 'Team not found or event has ended';
  end if;

  if extensions.crypt(p_password, v_hash) <> v_hash then
    insert into public.join_attempts (user_id) values (v_uid);
    return 'wrong_password';
  end if;

  insert into public.players (event_id, user_id, team_id, display_name, is_guest)
  values (p_event_id, v_uid, p_team_id, trim(p_display_name), public.is_anonymous_user())
  on conflict (event_id, user_id)
  do update set team_id = excluded.team_id, display_name = excluded.display_name;

  return 'joined';
end $$;

-- Text missions: checked server-side against mission_answers.
-- Returns 'correct', 'pending' (needs approval), 'wrong' or 'already_completed'.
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

-- Host: create a team with a password.
create or replace function public.create_team(
  p_event_id uuid, p_name text, p_colour text, p_password text
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if not public.is_host(p_event_id) then
    raise exception 'Hosts only';
  end if;
  if char_length(coalesce(p_password, '')) < 4 then
    raise exception 'Team password must be at least 4 characters';
  end if;
  insert into public.teams (event_id, name, colour, password_hash)
  values (p_event_id, trim(p_name), coalesce(p_colour, '#6366f1'),
          extensions.crypt(p_password, extensions.gen_salt('bf')))
  returning id into v_id;
  return v_id;
end $$;

-- Host: change a team's password.
create or replace function public.set_team_password(p_team_id uuid, p_password text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_host((select event_id from public.teams where id = p_team_id)) then
    raise exception 'Hosts only';
  end if;
  if char_length(coalesce(p_password, '')) < 4 then
    raise exception 'Team password must be at least 4 characters';
  end if;
  update public.teams
  set password_hash = extensions.crypt(p_password, extensions.gen_salt('bf'))
  where id = p_team_id;
end $$;

-- Lock down function execution to signed-in users.
revoke execute on function
  public.find_event_by_code(text),
  public.join_team(uuid, uuid, text, text),
  public.submit_text_answer(uuid, text),
  public.create_team(uuid, text, text, text),
  public.set_team_password(uuid, text)
from public, anon;
grant execute on function
  public.find_event_by_code(text),
  public.join_team(uuid, uuid, text, text),
  public.submit_text_answer(uuid, text),
  public.create_team(uuid, text, text, text),
  public.set_team_password(uuid, text)
to authenticated;
grant execute on function public.find_event_by_code(text) to anon;

-- ─────────────────────────────────────────────────────────────
-- Realtime: live feed, mission completion and leaderboard
-- ─────────────────────────────────────────────────────────────

alter publication supabase_realtime add table public.submissions, public.point_adjustments;

-- ─────────────────────────────────────────────────────────────
-- Storage: one private bucket, compressed media only
-- Paths: events/{event_id}/{team_id}/{uuid}.jpg|.mp4 (+ _thumb.jpg)
-- ─────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('submissions', 'submissions', false, 10485760,
        array['image/jpeg', 'video/mp4', 'video/webm'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "players upload to own team folder while live" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = 'events'
    and public.my_team(((storage.foldername(name))[2])::uuid)::text = (storage.foldername(name))[3]
    and public.event_is_open(((storage.foldername(name))[2])::uuid)
  );

create policy "players and hosts read event media" on storage.objects
  for select to authenticated using (
    bucket_id = 'submissions'
    and (storage.foldername(name))[1] = 'events'
    and (public.is_player(((storage.foldername(name))[2])::uuid)
         or public.is_host(((storage.foldername(name))[2])::uuid))
  );

-- Uploaders can delete their own orphaned files (lost the race to a teammate);
-- hosts can delete anything in their event.
create policy "uploader or host deletes media" on storage.objects
  for delete to authenticated using (
    bucket_id = 'submissions'
    and (owner_id = public.uid()
         or public.is_host(((storage.foldername(name))[2])::uuid))
  );
