-- 1. Players can withdraw (delete or replace) a submission they posted.
-- 2. Teammates can ask a host to clear someone else's submission so it can be redone.
-- 3. Hosts need a shared host password. Hosts can read and change it; every host
--    can run every event (there was no other way to add co-hosts).
-- Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- Host accounts and the host password
-- ─────────────────────────────────────────────────────────────

create table if not exists public.app_hosts (
  user_id   text primary key,
  added_at  timestamptz not null default now()
);
create table if not exists public.app_settings (
  key    text primary key,
  value  text not null
);
-- No policies: only the security-definer functions below touch these tables.
alter table public.app_hosts enable row level security;
alter table public.app_settings enable row level security;
revoke all on public.app_hosts, public.app_settings from anon, authenticated;

insert into public.app_settings (key, value) values ('host_password', 'EAHOUSELEADERSONLY')
on conflict (key) do nothing;

-- Everyone who already hosts an event stays a host.
insert into public.app_hosts (user_id)
select distinct user_id from public.event_hosts
on conflict do nothing;

create or replace function public.is_app_host() returns boolean
language sql stable security definer set search_path = ''
as $$
  select not public.is_anonymous_user()
     and exists (select 1 from public.app_hosts where user_id = public.uid())
$$;

-- Hosts run every event; event_hosts still records who created what.
create or replace function public.is_host(p_event_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_app_host() or exists (
    select 1 from public.event_hosts
    where event_id = p_event_id and user_id = public.uid()
  )
$$;

-- Returns 'ok', 'wrong_password', 'too_many_attempts' or 'sign_in_required'.
create or replace function public.become_host(p_password text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid text := public.uid();
begin
  if v_uid is null or public.is_anonymous_user() then
    return 'sign_in_required';
  end if;
  if (select count(*) from public.join_attempts
      where user_id = v_uid and attempted_at > now() - interval '1 minute') >= 5 then
    return 'too_many_attempts';
  end if;
  if p_password is distinct from (select value from public.app_settings where key = 'host_password') then
    insert into public.join_attempts (user_id) values (v_uid);
    return 'wrong_password';
  end if;
  insert into public.app_hosts (user_id) values (v_uid) on conflict do nothing;
  return 'ok';
end $$;

create or replace function public.get_host_password() returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_app_host() then
    raise exception 'Hosts only';
  end if;
  return (select value from public.app_settings where key = 'host_password');
end $$;

create or replace function public.set_host_password(p_password text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.is_app_host() then
    raise exception 'Hosts only';
  end if;
  if char_length(coalesce(trim(p_password), '')) < 8 then
    raise exception 'Host password must be at least 8 characters';
  end if;
  update public.app_settings set value = trim(p_password) where key = 'host_password';
end $$;

-- Only hosts create events now.
drop policy if exists "signed-in users create events" on public.events;
create policy "signed-in users create events" on public.events
  for insert to authenticated
  with check (public.is_app_host() and created_by = public.uid());

-- ─────────────────────────────────────────────────────────────
-- Withdrawing your own submission (delete, or delete then resubmit)
-- ─────────────────────────────────────────────────────────────

-- Returns the storage paths so the caller can delete the files.
create or replace function public.withdraw_submission(p_submission_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.submissions;
begin
  select * into s from public.submissions where id = p_submission_id;
  if s.id is null then
    raise exception 'Submission not found';
  end if;
  if s.user_id is distinct from public.uid() then
    raise exception 'Only the person who posted this can change it';
  end if;
  if not public.event_is_open(s.event_id) then
    raise exception 'The event is not open';
  end if;
  delete from public.point_adjustments where submission_id = s.id;
  delete from public.submissions where id = s.id;
  return jsonb_build_object('media_path', s.media_path, 'thumb_path', s.thumb_path);
end $$;

-- ─────────────────────────────────────────────────────────────
-- Replace requests: a teammate flags a submission, a host clears it
-- ─────────────────────────────────────────────────────────────

create table if not exists public.override_requests (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid references public.submissions on delete set null,
  event_id       uuid not null references public.events on delete cascade,
  team_id        uuid not null references public.teams on delete cascade,
  mission_id     uuid not null references public.missions on delete cascade,
  requested_by   text not null default public.uid(),
  reason         text not null default '' check (char_length(reason) <= 300),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at     timestamptz not null default now(),
  resolved_at    timestamptz,
  resolved_by    text
);
create unique index if not exists override_requests_one_pending
  on public.override_requests (submission_id) where status = 'pending';
create index if not exists override_requests_event_idx on public.override_requests (event_id, created_at desc);

alter table public.override_requests enable row level security;
revoke all on public.override_requests from anon;
revoke insert, update, delete on public.override_requests from authenticated;
grant select on public.override_requests to authenticated;

drop policy if exists "team and hosts read replace requests" on public.override_requests;
create policy "team and hosts read replace requests" on public.override_requests
  for select to authenticated
  using (public.is_host(event_id) or team_id = public.my_team(event_id));

create or replace function public.request_override(p_submission_id uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s public.submissions;
begin
  select * into s from public.submissions where id = p_submission_id;
  if s.id is null or s.team_id is distinct from public.my_team(s.event_id) then
    raise exception 'Submission not found';
  end if;
  if not public.event_is_open(s.event_id) then
    raise exception 'The event is not open';
  end if;
  insert into public.override_requests (submission_id, event_id, team_id, mission_id, reason)
  values (s.id, s.event_id, s.team_id, s.mission_id, left(coalesce(trim(p_reason), ''), 300))
  on conflict (submission_id) where status = 'pending' do nothing;
end $$;

-- Approve: deletes the submission (the mission reopens for the team) and returns
-- its storage paths for the host to delete. Deny: just closes the request.
create or replace function public.resolve_override(p_request_id uuid, p_approve boolean) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r public.override_requests;
  s public.submissions;
begin
  select * into r from public.override_requests where id = p_request_id;
  if r.id is null or not public.is_host(r.event_id) then
    raise exception 'Hosts only';
  end if;
  update public.override_requests
  set status = case when p_approve then 'approved' else 'denied' end,
      resolved_at = now(), resolved_by = public.uid()
  where id = r.id;
  if p_approve and r.submission_id is not null then
    select * into s from public.submissions where id = r.submission_id;
    delete from public.point_adjustments where submission_id = r.submission_id;
    delete from public.submissions where id = r.submission_id;
    return jsonb_build_object('media_path', s.media_path, 'thumb_path', s.thumb_path);
  end if;
  return '{}'::jsonb;
end $$;

revoke all on function
  public.is_app_host(), public.become_host(text), public.get_host_password(), public.set_host_password(text),
  public.withdraw_submission(uuid), public.request_override(uuid, text), public.resolve_override(uuid, boolean)
from public, anon;
grant execute on function
  public.is_app_host(), public.become_host(text), public.get_host_password(), public.set_host_password(text),
  public.withdraw_submission(uuid), public.request_override(uuid, text), public.resolve_override(uuid, boolean)
to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.override_requests;
exception when duplicate_object then null;
end $$;
