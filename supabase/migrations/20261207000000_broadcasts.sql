-- Host broadcasts: short messages pushed to every player's phone.

create table public.broadcasts (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.events on delete cascade,
  message     text not null check (char_length(message) between 1 and 500),
  created_by  text not null default public.uid(),
  created_at  timestamptz not null default now()
);
create index on public.broadcasts (event_id, created_at desc);

alter table public.broadcasts enable row level security;

create policy "players and hosts read broadcasts" on public.broadcasts
  for select to authenticated using (public.is_player(event_id) or public.is_host(event_id));
create policy "hosts send broadcasts" on public.broadcasts
  for insert to authenticated with check (public.is_host(event_id) and created_by = public.uid());
create policy "hosts delete broadcasts" on public.broadcasts
  for delete to authenticated using (public.is_host(event_id));

revoke all on public.broadcasts from anon;

alter publication supabase_realtime add table public.broadcasts;
