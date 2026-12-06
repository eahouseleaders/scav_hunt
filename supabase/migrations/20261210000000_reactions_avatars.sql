-- Emoji reactions on feed posts, player profile pictures, and the renamed test event.
-- Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- Reactions: one row per (post, player, emoji). Keep the list in step with
-- REACTION_EMOJIS in src/lib/types.ts.
-- ─────────────────────────────────────────────────────────────

create table if not exists public.reactions (
  submission_id  uuid not null references public.submissions on delete cascade,
  event_id       uuid not null references public.events on delete cascade,
  user_id        text not null default public.uid(),
  emoji          text not null check (emoji in ('😂', '😭', '🫠', '🔥', '💧', '🧠', '🧀', '🦆', '🐸', '🍝')),
  created_at     timestamptz not null default now(),
  primary key (submission_id, user_id, emoji)
);
create index if not exists reactions_event_id_idx on public.reactions (event_id);

alter table public.reactions enable row level security;
revoke all on public.reactions from anon;
revoke insert, update on public.reactions from authenticated;
grant select, delete on public.reactions to authenticated;
grant insert (submission_id, event_id, emoji) on public.reactions to authenticated;

drop policy if exists "players and hosts read reactions" on public.reactions;
create policy "players and hosts read reactions" on public.reactions
  for select to authenticated using (public.is_player(event_id) or public.is_host(event_id));
drop policy if exists "players react to posts in their event" on public.reactions;
create policy "players react to posts in their event" on public.reactions
  for insert to authenticated with check (
    public.is_player(event_id)
    and exists (select 1 from public.submissions s where s.id = submission_id and s.event_id = reactions.event_id)
  );
drop policy if exists "players remove their own reactions" on public.reactions;
create policy "players remove their own reactions" on public.reactions
  for delete to authenticated using (user_id = public.uid() or public.is_host(event_id));

do $$ begin
  alter publication supabase_realtime add table public.reactions;
exception when duplicate_object then null;
end $$;
-- Players too, so a new profile picture shows up for everyone straight away.
do $$ begin
  alter publication supabase_realtime add table public.players;
exception when duplicate_object then null;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Profile pictures: a public bucket, one folder per user ({uid}/{uuid}.jpg).
-- players.avatar_url already exists; players can't update their row directly
-- (only hosts can), so set_my_avatar() sets it on every event they're in.
-- ─────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "users upload their own avatar" on storage.objects;
create policy "users upload their own avatar" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.uid());

drop policy if exists "users list their own avatars" on storage.objects;
create policy "users list their own avatars" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.uid());

drop policy if exists "users delete their own avatars" on storage.objects;
create policy "users delete their own avatars" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.uid());

create or replace function public.set_my_avatar(p_url text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid text := public.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  -- Only pictures from this user's own folder in the avatars bucket.
  if p_url is not null and p_url not like '%/storage/v1/object/public/avatars/' || v_uid || '/%' then
    raise exception 'Invalid avatar';
  end if;
  update public.players set avatar_url = p_url where user_id = v_uid;
end $$;

revoke all on function public.set_my_avatar(text) from public, anon;
grant execute on function public.set_my_avatar(text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Test event: players type five-character codes now.
-- ─────────────────────────────────────────────────────────────

update public.events
set name = 'Tests26', join_code = 'TST26'
where id = '00000000-0000-0000-0000-000000000001';
