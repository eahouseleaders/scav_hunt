-- Cover images: an optional picture per mission (shown on the mission card and
-- in the mission sheet as a reference photo) and per event (events.cover_url
-- already exists from the init migration; it just had no way to be set).
--
-- Covers are not secret, so they live in a separate PUBLIC bucket and the
-- columns store the public URL. Only hosts of the event can write to it.
-- Safe to run more than once.

alter table public.missions add column if not exists cover_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Paths: {event_id}/event-{uuid}.jpg and {event_id}/mission-{uuid}.jpg.
-- Reading needs no policy (public bucket URLs bypass RLS); writing is host-only.
drop policy if exists "hosts upload covers" on storage.objects;
create policy "hosts upload covers" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'covers'
    and public.is_host(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "hosts list covers" on storage.objects;
create policy "hosts list covers" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'covers'
    and public.is_host(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "hosts delete covers" on storage.objects;
create policy "hosts delete covers" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'covers'
    and public.is_host(((storage.foldername(name))[1])::uuid)
  );
