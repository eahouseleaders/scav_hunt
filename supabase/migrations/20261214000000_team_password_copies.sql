-- Hosts can see each team's password (to read it out to a captain who lost it).
--
-- teams.password_hash stays: join_team still checks the bcrypt hash. This adds a readable
-- copy in its own table, because players can read public.teams and must never see it.
-- Passwords set before this migration can't be recovered from the hash: a host sets each
-- one again once (Teams tab) and it shows from then on. Doing that doesn't remove anyone
-- who has already joined.
-- Safe to run more than once.

create table if not exists public.team_passwords (
  team_id     uuid primary key references public.teams on delete cascade,
  password    text not null,
  updated_at  timestamptz not null default now()
);

alter table public.team_passwords enable row level security;

-- Read-only for signed-in users, and only the rows the policy below allows (hosts).
-- No insert, update or delete policies: writes happen only inside the functions below.
revoke all on public.team_passwords from anon, authenticated;
grant select on public.team_passwords to authenticated;

drop policy if exists "hosts read team passwords" on public.team_passwords;
create policy "hosts read team passwords" on public.team_passwords
  for select to authenticated
  using (public.is_host((select t.event_id from public.teams t where t.id = team_id)));

-- Host: create a team with a password. Same checks as before; also keeps the readable copy.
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
  values (p_event_id, trim(p_name), coalesce(p_colour, '#257de0'),
          extensions.crypt(p_password, extensions.gen_salt('bf')))
  returning id into v_id;
  insert into public.team_passwords (team_id, password) values (v_id, p_password);
  return v_id;
end $$;

-- Host: change a team's password. Same checks as before; also keeps the readable copy.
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
  insert into public.team_passwords (team_id, password, updated_at)
  values (p_team_id, p_password, now())
  on conflict (team_id) do update set password = excluded.password, updated_at = excluded.updated_at;
end $$;

-- "create or replace" keeps the existing grants; restated so this file stands on its own.
revoke execute on function
  public.create_team(uuid, text, text, text),
  public.set_team_password(uuid, text)
from public, anon;
grant execute on function
  public.create_team(uuid, text, text, text),
  public.set_team_password(uuid, text)
to authenticated;
