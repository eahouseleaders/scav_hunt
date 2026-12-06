-- Shared mission library: hosts save missions as templates and add them to any event.
-- Run after 20261211000000_answers_and_hosts.sql (uses is_app_host()). Safe to run more than once.

create table if not exists public.mission_templates (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (char_length(title) between 1 and 80),
  description        text not null default '',
  type               text not null check (type in ('photo', 'video', 'text')),
  points             integer not null default 100 check (points >= 0),
  capture_only       boolean not null default false,
  needs_approval     boolean not null default false,
  -- Accepted answers for text missions. Hosts only, like mission_answers.
  answers            text[] not null default '{}',
  -- A copy of the mission's cover in the covers bucket, so it outlives the original.
  cover_url          text,
  source_event_id    uuid references public.events on delete set null,
  source_event_name  text not null default '',
  source_mission_id  uuid references public.missions on delete set null,
  created_by         text not null default public.uid(),
  created_at         timestamptz not null default now()
);
create index if not exists mission_templates_source_event_idx on public.mission_templates (source_event_id);
-- One template per source mission, so saving twice updates instead of duplicating.
create unique index if not exists mission_templates_one_per_mission
  on public.mission_templates (source_mission_id) where source_mission_id is not null;

alter table public.mission_templates enable row level security;
revoke all on public.mission_templates from anon;
grant select, insert, update, delete on public.mission_templates to authenticated;

drop policy if exists "hosts read the library" on public.mission_templates;
create policy "hosts read the library" on public.mission_templates
  for select to authenticated using (public.is_app_host());
drop policy if exists "hosts add to the library" on public.mission_templates;
create policy "hosts add to the library" on public.mission_templates
  for insert to authenticated with check (public.is_app_host() and created_by = public.uid());
drop policy if exists "hosts edit the library" on public.mission_templates;
create policy "hosts edit the library" on public.mission_templates
  for update to authenticated using (public.is_app_host()) with check (public.is_app_host());
drop policy if exists "hosts remove from the library" on public.mission_templates;
create policy "hosts remove from the library" on public.mission_templates
  for delete to authenticated using (public.is_app_host());
