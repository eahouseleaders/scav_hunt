-- Text missions: accepted answers are optional. With no accepted answers set, any
-- non-empty answer counts (host review first if the mission needs approval), which
-- suits open questions like "Write a haiku about bridges". Returns 'accepted' then.
-- Safe to run more than once.

create or replace function public.submit_text_answer(p_mission_id uuid, p_answer text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m       public.missions;
  v_team  uuid;
  v_norm  text := lower(trim(regexp_replace(coalesce(p_answer, ''), '\s+', ' ', 'g')));
  v_ok    boolean;
  v_open  boolean;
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

  -- No accepted answers set: any non-empty answer counts.
  v_open := not exists (
    select 1 from public.mission_answers a, unnest(a.answers) ans
    where a.mission_id = m.id and trim(ans) <> ''
  );

  if v_norm = '' then
    return 'wrong';
  end if;

  if v_open then
    v_ok := true;
  else
    select exists (
      select 1 from public.mission_answers a, unnest(a.answers) ans
      where a.mission_id = m.id
        and lower(trim(regexp_replace(ans, '\s+', ' ', 'g'))) = v_norm
    ) into v_ok;
  end if;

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
  return case when m.needs_approval then 'pending' when v_open then 'accepted' else 'correct' end;
end $$;
