create table if not exists public.message_video_thumbnails (
  message_id uuid primary key references public.messages(id) on delete cascade,
  trip_id uuid references public.trips(id) on delete cascade not null,
  thumbnail_url text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.message_video_thumbnails enable row level security;
grant select, insert, update on public.message_video_thumbnails to authenticated;

drop policy if exists "Trip members can read video thumbnails" on public.message_video_thumbnails;
create policy "Trip members can read video thumbnails" on public.message_video_thumbnails
  for select to authenticated
  using (public.is_trip_member(trip_id));

drop policy if exists "Trip members can add video thumbnails" on public.message_video_thumbnails;
create policy "Trip members can add video thumbnails" on public.message_video_thumbnails
  for insert to authenticated
  with check (
    public.is_trip_member(trip_id)
    and exists (
      select 1
      from public.messages m
      where m.id = message_id
        and m.trip_id = message_video_thumbnails.trip_id
        and m.type = 'video'
    )
  );

drop policy if exists "Trip members can update video thumbnails" on public.message_video_thumbnails;
create policy "Trip members can update video thumbnails" on public.message_video_thumbnails
  for update to authenticated
  using (
    public.is_trip_member(trip_id)
    and exists (
      select 1
      from public.messages m
      where m.id = message_id
        and m.trip_id = message_video_thumbnails.trip_id
        and m.type = 'video'
    )
  )
  with check (
    public.is_trip_member(trip_id)
    and exists (
      select 1
      from public.messages m
      where m.id = message_id
        and m.trip_id = message_video_thumbnails.trip_id
        and m.type = 'video'
    )
  );
