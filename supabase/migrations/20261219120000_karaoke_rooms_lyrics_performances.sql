-- Melodix karaoke: YouTube backing tracks, synced lyrics, realtime rooms with a shared
-- queue, and scored performances with private recordings.
--
-- Security model (unchanged from the base migration): clients write through the Express
-- API with their own JWT, PostgreSQL RLS is the final boundary, and the few multi-row
-- operations are narrow SECURITY DEFINER RPCs that derive the caller from auth.uid().

-- ---------------------------------------------------------------------------
-- Anonymous guests (Supabase Anonymous Sign-ins) have no email.
-- ---------------------------------------------------------------------------
alter table public.profiles alter column email drop not null;

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    nullif(new.email, ''),
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 100), ''),
    'user'
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Songs: YouTube video id (derived) and synced lyrics
-- ---------------------------------------------------------------------------
create or replace function public.extract_youtube_video_id(url text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when url is null then null
    when url ~ '^[A-Za-z0-9_-]{11}$' then url
    else coalesce(
      (regexp_match(url, '^https?://(?:www\.|m\.|music\.)?youtube(?:-nocookie)?\.com/watch\?(?:[^#]*&)?v=([A-Za-z0-9_-]{11})(?:[&#]|$)'))[1],
      (regexp_match(url, '^https?://(?:www\.|m\.)?youtube(?:-nocookie)?\.com/(?:embed|shorts|live|v)/([A-Za-z0-9_-]{11})(?:[/?#]|$)'))[1],
      (regexp_match(url, '^https?://youtu\.be/([A-Za-z0-9_-]{11})(?:[/?#]|$)'))[1]
    )
  end;
$$;

alter table public.songs
  add column youtube_video_id text generated always as (public.extract_youtube_video_id(youtube_url)) stored,
  add column lyrics_lrc text,
  add column lyrics_offset_ms integer not null default 0,
  add column has_synced_lyrics boolean generated always as (
    coalesce(lyrics_lrc ~ '\[[0-9]{1,3}:[0-9]{1,2}([.:][0-9]{1,3})?\]', false)
  ) stored,
  add constraint songs_lyrics_lrc_length_check check (
    lyrics_lrc is null or char_length(lyrics_lrc) <= 100000
  ),
  add constraint songs_lyrics_offset_check check (lyrics_offset_ms between -30000 and 30000);

-- Before this migration youtube_url accepted any http(s) link. NOT VALID keeps existing rows
-- as they are (a non-video link just leaves the song unplayable) while every new insert or
-- update must use a YouTube video link. After fixing old links, run:
--   alter table public.songs validate constraint songs_youtube_url_is_video_check;
alter table public.songs
  add constraint songs_youtube_url_is_video_check check (
    youtube_url is null or youtube_video_id is not null
  ) not valid;

create index songs_playable_idx on public.songs (created_at desc, id desc) where youtube_video_id is not null;

-- Search RPCs gain youtube_video_id / has_synced_lyrics and a p_playable filter.
drop function public.search_catalog_songs(text, text[], text[], text[], text[], text, integer, integer);
drop function public.search_library_songs(text, text[], text[], text[], text[], text[], boolean, text, integer, integer);
create or replace function public.search_catalog_songs(
  p_query text default null,
  p_genres text[] default null,
  p_languages text[] default null,
  p_difficulties text[] default null,
  p_tags text[] default null,
  p_sort text default 'recently_added',
  p_page integer default 1,
  p_limit integer default 20,
  p_playable boolean default null
)
returns table (
  id bigint,
  title text,
  artist text,
  genre text,
  language text,
  default_key text,
  difficulty text,
  youtube_url text,
  youtube_video_id text,
  has_synced_lyrics boolean,
  created_at timestamptz,
  updated_at timestamptz,
  tags jsonb,
  in_library boolean,
  search_rank real,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_query text := nullif(public.normalize_search_text(coalesce(p_query, '')), '');
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_offset integer;
  v_sort text;
begin
  v_offset := (v_page - 1) * v_limit;
  v_sort := case
    when p_sort in ('recently_added', 'name_asc', 'artist_asc') then p_sort
    else 'recently_added'
  end;

  return query
  with candidates as (
    select
      s.id,
      s.title,
      s.artist,
      s.genre,
      s.language,
      s.default_key,
      s.difficulty,
      s.youtube_url,
      s.youtube_video_id,
      s.has_synced_lyrics,
      s.created_at,
      s.updated_at,
      coalesce(tag_rollup.tags, '[]'::jsonb) as tags,
      exists (
        select 1
        from public.user_songs as own_library
        where own_library.user_id = (select auth.uid())
          and own_library.song_id = s.id
      ) as in_library,
      case
        when v_query is null then 0::real
        when s.normalized_title = v_query then 1000::real
        when s.normalized_title like v_query || '%' then
          (900 + extensions.similarity(s.normalized_title, v_query) * 10)::real
        when s.normalized_title like '%' || v_query || '%' then
          (800 + extensions.similarity(s.normalized_title, v_query) * 10)::real
        when s.normalized_title operator(extensions.%) v_query then
          (700 + extensions.similarity(s.normalized_title, v_query) * 10)::real
        when s.normalized_artist = v_query then 600::real
        when s.normalized_artist like v_query || '%' then
          (550 + extensions.similarity(s.normalized_artist, v_query) * 10)::real
        when s.normalized_artist like '%' || v_query || '%' then
          (500 + extensions.similarity(s.normalized_artist, v_query) * 10)::real
        when s.normalized_artist operator(extensions.%) v_query then
          (450 + extensions.similarity(s.normalized_artist, v_query) * 10)::real
        when coalesce(tag_rollup.has_exact, false) then 400::real
        when coalesce(tag_rollup.has_partial, false) then
          (350 + coalesce(tag_rollup.max_similarity, 0) * 10)::real
        when coalesce(tag_rollup.has_fuzzy, false) then
          (300 + coalesce(tag_rollup.max_similarity, 0) * 10)::real
        when public.normalize_search_text(coalesce(s.genre, '')) = v_query then 250::real
        when public.normalize_search_text(coalesce(s.genre, '')) like '%' || v_query || '%' then 200::real
        else 0::real
      end as search_rank
    from public.songs as s
    left join lateral (
      select
        jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name) as tags,
        bool_or(t.normalized_name = v_query) as has_exact,
        bool_or(t.normalized_name like '%' || v_query || '%') as has_partial,
        bool_or(t.normalized_name operator(extensions.%) v_query) as has_fuzzy,
        max(extensions.similarity(t.normalized_name, v_query)) as max_similarity
      from public.song_tags as st
      join public.tags as t on t.id = st.tag_id
      where st.song_id = s.id
    ) as tag_rollup on true
    where
      (p_playable is not true or s.youtube_video_id is not null)
      and (
        p_genres is null or cardinality(p_genres) = 0
        or lower(s.genre) = any (array(select lower(trim(value)) from unnest(p_genres) as value))
      )
      and (
        p_languages is null or cardinality(p_languages) = 0
        or lower(s.language) = any (array(select lower(trim(value)) from unnest(p_languages) as value))
      )
      and (
        p_difficulties is null or cardinality(p_difficulties) = 0
        or lower(s.difficulty) = any (array(select lower(trim(value)) from unnest(p_difficulties) as value))
      )
      and (
        p_tags is null or cardinality(p_tags) = 0
        or not exists (
          select 1
          from unnest(p_tags) as requested_tag(value)
          where not exists (
            select 1
            from public.song_tags as requested_st
            join public.tags as requested_t on requested_t.id = requested_st.tag_id
            where requested_st.song_id = s.id
              and requested_t.normalized_name = public.normalize_search_text(requested_tag.value)
          )
        )
      )
      and (
        v_query is null
        or s.normalized_title like '%' || v_query || '%'
        or s.normalized_title operator(extensions.%) v_query
        or s.normalized_artist like '%' || v_query || '%'
        or s.normalized_artist operator(extensions.%) v_query
        or exists (
          select 1
          from public.song_tags as search_st
          join public.tags as search_t on search_t.id = search_st.tag_id
          where search_st.song_id = s.id
            and (
              search_t.normalized_name like '%' || v_query || '%'
              or search_t.normalized_name operator(extensions.%) v_query
            )
        )
        or public.normalize_search_text(coalesce(s.genre, '')) like '%' || v_query || '%'
      )
  ),
  counted as (
    select candidates.*, count(*) over () as total_count
    from candidates
  )
  select
    counted.id,
    counted.title,
    counted.artist,
    counted.genre,
    counted.language,
    counted.default_key,
    counted.difficulty,
    counted.youtube_url,
    counted.youtube_video_id,
    counted.has_synced_lyrics,
    counted.created_at,
    counted.updated_at,
    counted.tags,
    counted.in_library,
    counted.search_rank,
    counted.total_count
  from counted
  order by
    case when v_query is not null then counted.search_rank end desc,
    case when v_sort = 'name_asc' then lower(counted.title) end asc,
    case when v_sort = 'artist_asc' then lower(counted.artist) end asc,
    case when v_sort = 'recently_added' then counted.created_at end desc,
    counted.created_at desc,
    counted.id desc
  limit v_limit
  offset v_offset;
end;
$$;

create or replace function public.search_library_songs(
  p_query text default null,
  p_genres text[] default null,
  p_languages text[] default null,
  p_difficulties text[] default null,
  p_keys text[] default null,
  p_tags text[] default null,
  p_favorite boolean default null,
  p_sort text default 'recently_added',
  p_page integer default 1,
  p_limit integer default 20,
  p_playable boolean default null
)
returns table (
  user_song_id bigint,
  song_id bigint,
  title text,
  artist text,
  genre text,
  language text,
  default_key text,
  difficulty text,
  youtube_url text,
  youtube_video_id text,
  has_synced_lyrics boolean,
  favorite boolean,
  preferred_key text,
  personal_note text,
  times_sung integer,
  last_sung_at timestamptz,
  added_at timestamptz,
  updated_at timestamptz,
  tags jsonb,
  search_rank real,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_query text := nullif(public.normalize_search_text(coalesce(p_query, '')), '');
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_offset integer;
  v_sort text;
begin
  v_offset := (v_page - 1) * v_limit;
  v_sort := case
    when p_sort in (
      'recently_added', 'name_asc', 'artist_asc', 'most_sung',
      'recently_sung', 'favorites_first'
    ) then p_sort
    else 'recently_added'
  end;

  return query
  with candidates as (
    select
      us.id as user_song_id,
      s.id as song_id,
      s.title,
      s.artist,
      s.genre,
      s.language,
      s.default_key,
      s.difficulty,
      s.youtube_url,
      s.youtube_video_id,
      s.has_synced_lyrics,
      us.favorite,
      us.preferred_key,
      us.personal_note,
      us.times_sung,
      us.last_sung_at,
      us.added_at,
      us.updated_at,
      coalesce(tag_rollup.tags, '[]'::jsonb) as tags,
      case
        when v_query is null then 0::real
        when s.normalized_title = v_query then 1000::real
        when s.normalized_title like v_query || '%' then
          (900 + extensions.similarity(s.normalized_title, v_query) * 10)::real
        when s.normalized_title like '%' || v_query || '%' then
          (800 + extensions.similarity(s.normalized_title, v_query) * 10)::real
        when s.normalized_title operator(extensions.%) v_query then
          (700 + extensions.similarity(s.normalized_title, v_query) * 10)::real
        when s.normalized_artist = v_query then 600::real
        when s.normalized_artist like v_query || '%' then
          (550 + extensions.similarity(s.normalized_artist, v_query) * 10)::real
        when s.normalized_artist like '%' || v_query || '%' then
          (500 + extensions.similarity(s.normalized_artist, v_query) * 10)::real
        when s.normalized_artist operator(extensions.%) v_query then
          (450 + extensions.similarity(s.normalized_artist, v_query) * 10)::real
        when coalesce(tag_rollup.has_exact, false) then 400::real
        when coalesce(tag_rollup.has_partial, false) then
          (350 + coalesce(tag_rollup.max_similarity, 0) * 10)::real
        when coalesce(tag_rollup.has_fuzzy, false) then
          (300 + coalesce(tag_rollup.max_similarity, 0) * 10)::real
        when public.normalize_search_text(coalesce(s.genre, '')) = v_query then 250::real
        when public.normalize_search_text(coalesce(s.genre, '')) like '%' || v_query || '%' then 200::real
        else 0::real
      end as search_rank
    from public.user_songs as us
    join public.songs as s on s.id = us.song_id
    left join lateral (
      select
        jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name) as tags,
        bool_or(t.normalized_name = v_query) as has_exact,
        bool_or(t.normalized_name like '%' || v_query || '%') as has_partial,
        bool_or(t.normalized_name operator(extensions.%) v_query) as has_fuzzy,
        max(extensions.similarity(t.normalized_name, v_query)) as max_similarity
      from public.song_tags as st
      join public.tags as t on t.id = st.tag_id
      where st.song_id = s.id
    ) as tag_rollup on true
    where
      us.user_id = (select auth.uid())
      and (p_playable is not true or s.youtube_video_id is not null)
      and (p_favorite is null or us.favorite = p_favorite)
      and (
        p_genres is null or cardinality(p_genres) = 0
        or lower(s.genre) = any (array(select lower(trim(value)) from unnest(p_genres) as value))
      )
      and (
        p_languages is null or cardinality(p_languages) = 0
        or lower(s.language) = any (array(select lower(trim(value)) from unnest(p_languages) as value))
      )
      and (
        p_difficulties is null or cardinality(p_difficulties) = 0
        or lower(s.difficulty) = any (array(select lower(trim(value)) from unnest(p_difficulties) as value))
      )
      and (
        p_keys is null or cardinality(p_keys) = 0
        or lower(coalesce(us.preferred_key, s.default_key)) = any (
          array(select lower(trim(value)) from unnest(p_keys) as value)
        )
      )
      and (
        p_tags is null or cardinality(p_tags) = 0
        or not exists (
          select 1
          from unnest(p_tags) as requested_tag(value)
          where not exists (
            select 1
            from public.song_tags as requested_st
            join public.tags as requested_t on requested_t.id = requested_st.tag_id
            where requested_st.song_id = s.id
              and requested_t.normalized_name = public.normalize_search_text(requested_tag.value)
          )
        )
      )
      and (
        v_query is null
        or s.normalized_title like '%' || v_query || '%'
        or s.normalized_title operator(extensions.%) v_query
        or s.normalized_artist like '%' || v_query || '%'
        or s.normalized_artist operator(extensions.%) v_query
        or exists (
          select 1
          from public.song_tags as search_st
          join public.tags as search_t on search_t.id = search_st.tag_id
          where search_st.song_id = s.id
            and (
              search_t.normalized_name like '%' || v_query || '%'
              or search_t.normalized_name operator(extensions.%) v_query
            )
        )
        or public.normalize_search_text(coalesce(s.genre, '')) like '%' || v_query || '%'
      )
  ),
  counted as (
    select candidates.*, count(*) over () as total_count
    from candidates
  )
  select
    counted.user_song_id,
    counted.song_id,
    counted.title,
    counted.artist,
    counted.genre,
    counted.language,
    counted.default_key,
    counted.difficulty,
    counted.youtube_url,
    counted.youtube_video_id,
    counted.has_synced_lyrics,
    counted.favorite,
    counted.preferred_key,
    counted.personal_note,
    counted.times_sung,
    counted.last_sung_at,
    counted.added_at,
    counted.updated_at,
    counted.tags,
    counted.search_rank,
    counted.total_count
  from counted
  order by
    case when v_query is not null then counted.search_rank end desc,
    case when v_sort = 'name_asc' then lower(counted.title) end asc,
    case when v_sort = 'artist_asc' then lower(counted.artist) end asc,
    case when v_sort = 'most_sung' then counted.times_sung end desc,
    case when v_sort = 'recently_sung' then counted.last_sung_at end desc nulls last,
    case when v_sort = 'favorites_first' then counted.favorite::integer end desc,
    case when v_sort = 'favorites_first' then lower(counted.title) end asc,
    case when v_sort = 'recently_added' then counted.added_at end desc,
    counted.added_at desc,
    counted.user_song_id desc
  limit v_limit
  offset v_offset;
end;
$$;

comment on function public.search_catalog_songs(
  text, text[], text[], text[], text[], text, integer, integer, boolean
) is 'Authenticated global catalog search with Vietnamese normalization, trigram ranking, filters, playable filter and pagination.';
comment on function public.search_library_songs(
  text, text[], text[], text[], text[], text[], boolean, text, integer, integer, boolean
) is 'Searches only auth.uid() personal library rows with personal filters and metadata.';

revoke execute on function public.search_catalog_songs(
  text, text[], text[], text[], text[], text, integer, integer, boolean
) from public, anon;
revoke execute on function public.search_library_songs(
  text, text[], text[], text[], text[], text[], boolean, text, integer, integer, boolean
) from public, anon;
grant execute on function public.search_catalog_songs(
  text, text[], text[], text[], text[], text, integer, integer, boolean
) to authenticated, service_role;
grant execute on function public.search_library_songs(
  text, text[], text[], text[], text[], text[], boolean, text, integer, integer, boolean
) to authenticated, service_role;
revoke execute on function public.extract_youtube_video_id(text) from public, anon;
grant execute on function public.extract_youtube_video_id(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Rooms, members and queue
-- ---------------------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  host_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'open',
  now_playing_item_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint rooms_code_format_check check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  constraint rooms_name_length_check check (char_length(name) between 1 and 80),
  constraint rooms_status_check check (status in ('open', 'closed'))
);

create table public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'guest',
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id),
  constraint room_members_display_name_length_check check (char_length(display_name) between 1 and 40),
  constraint room_members_role_check check (role in ('host', 'guest'))
);

create table public.queue_items (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  song_id bigint not null references public.songs(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete cascade,
  singer_name text not null,
  position integer not null,
  status text not null default 'queued',
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  constraint queue_items_singer_name_length_check check (char_length(singer_name) between 1 and 40),
  constraint queue_items_status_check check (status in ('queued', 'playing', 'done', 'skipped'))
);

alter table public.rooms
  add constraint rooms_now_playing_item_fkey
  foreign key (now_playing_item_id) references public.queue_items(id) on delete set null;

create index room_members_user_idx on public.room_members (user_id);
create index rooms_host_idx on public.rooms (host_id, created_at desc);
create index queue_items_room_position_idx on public.queue_items (room_id, status, position);
create index queue_items_song_idx on public.queue_items (song_id);
create index queue_items_requested_by_idx on public.queue_items (requested_by);
create unique index queue_items_one_playing_idx on public.queue_items (room_id) where status = 'playing';

create trigger rooms_set_updated_at
before update on public.rooms
for each row execute function public.set_updated_at();

-- Membership helpers used by RLS. SECURITY DEFINER avoids recursive policy evaluation.
create or replace function private.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_members
    where room_id = p_room_id and user_id = (select auth.uid())
  );
$$;

create or replace function private.is_room_host(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rooms
    where id = p_room_id and host_id = (select auth.uid())
  );
$$;

-- Realtime broadcast topics look like `room:<uuid>`. Anything else is denied without
-- raising a cast error, so other private channels are never broken by these policies.
create or replace function private.can_access_room_topic(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_topic is null
     or p_topic !~ '^room:[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$' then
    return false;
  end if;
  return private.is_room_member(substr(p_topic, 6)::uuid);
end;
$$;

grant usage on schema private to authenticated;
revoke execute on function private.is_room_member(uuid) from public, anon;
revoke execute on function private.is_room_host(uuid) from public, anon;
grant execute on function private.is_room_member(uuid) to authenticated;
grant execute on function private.is_room_host(uuid) to authenticated;
revoke execute on function private.can_access_room_topic(text) from public, anon;
grant execute on function private.can_access_room_topic(text) to authenticated;

alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.queue_items enable row level security;

create policy rooms_select_member on public.rooms for select to authenticated
using (host_id = (select auth.uid()) or private.is_room_member(id));
create policy rooms_update_host on public.rooms for update to authenticated
using (host_id = (select auth.uid()))
with check (host_id = (select auth.uid()));

create policy room_members_select_member on public.room_members for select to authenticated
using (private.is_room_member(room_id));
create policy room_members_update_self on public.room_members for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
create policy room_members_delete_self_or_host on public.room_members for delete to authenticated
using (user_id = (select auth.uid()) or private.is_room_host(room_id));

create policy queue_items_select_member on public.queue_items for select to authenticated
using (private.is_room_member(room_id));
-- Rooms and queue items are created only through create_room / enqueue_song.
create policy queue_items_delete_own_or_host on public.queue_items for delete to authenticated
using (
  private.is_room_host(room_id)
  or (requested_by = (select auth.uid()) and status = 'queued')
);

revoke all on table public.rooms, public.room_members, public.queue_items from anon, authenticated;
grant select on table public.rooms, public.room_members, public.queue_items to authenticated;
grant update (name) on table public.rooms to authenticated;
grant update (display_name) on table public.room_members to authenticated;
grant delete on table public.room_members to authenticated;
grant delete on table public.queue_items to authenticated;
grant all privileges on table public.rooms, public.room_members, public.queue_items to service_role;

-- Creates a room with a unique, unambiguous 6-character code and joins the caller as host.
create or replace function public.create_room(p_name text, p_display_name text)
returns public.rooms
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_room public.rooms;
  v_open_rooms integer;
begin
  if v_user is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  select count(*) into v_open_rooms from public.rooms where host_id = v_user and status = 'open';
  if v_open_rooms >= 5 then
    raise exception using errcode = 'P0001', message = 'Too many open rooms; close one first';
  end if;

  for attempt in 1..10 loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::integer, 1);
    end loop;
    begin
      insert into public.rooms (code, name, host_id)
      values (v_code, left(trim(p_name), 80), v_user)
      returning * into v_room;
      exit;
    exception when unique_violation then
      if attempt = 10 then raise; end if;
    end;
  end loop;

  insert into public.room_members (room_id, user_id, display_name, role)
  values (v_room.id, v_user, left(trim(p_display_name), 40), 'host');
  return v_room;
end;
$$;

-- Joins an open room by code. Re-joining updates the display name.
create or replace function public.join_room(p_code text, p_display_name text)
returns public.rooms
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_room public.rooms;
  v_members integer;
begin
  if v_user is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  select * into v_room from public.rooms where code = upper(trim(p_code));
  if v_room.id is null or v_room.status <> 'open' then
    raise no_data_found using message = 'Room not found or closed';
  end if;

  select count(*) into v_members from public.room_members where room_id = v_room.id;
  if v_members >= 100 and not exists (
    select 1 from public.room_members where room_id = v_room.id and user_id = v_user
  ) then
    raise exception using errcode = 'P0001', message = 'Room is full';
  end if;

  insert into public.room_members (room_id, user_id, display_name, role)
  values (v_room.id, v_user, left(trim(p_display_name), 40), case when v_room.host_id = v_user then 'host' else 'guest' end)
  on conflict (room_id, user_id) do update set display_name = excluded.display_name;
  return v_room;
end;
$$;

-- Adds a song to the end of an open room's queue.
create or replace function public.enqueue_song(p_room_id uuid, p_song_id bigint, p_singer_name text)
returns public.queue_items
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_item public.queue_items;
  v_pending integer;
begin
  if v_user is null or not private.is_room_member(p_room_id) then
    raise insufficient_privilege using message = 'Join the room first';
  end if;
  perform 1 from public.rooms where id = p_room_id and status = 'open' for update;
  if not found then
    raise no_data_found using message = 'Room not found or closed';
  end if;
  if not exists (select 1 from public.songs where id = p_song_id and youtube_video_id is not null) then
    raise no_data_found using message = 'Song is not available for karaoke';
  end if;

  select count(*) into v_pending from public.queue_items
  where room_id = p_room_id and requested_by = v_user and status = 'queued';
  if v_pending >= 10 and not private.is_room_host(p_room_id) then
    raise exception using errcode = 'P0001', message = 'You already have 10 songs in the queue';
  end if;

  insert into public.queue_items (room_id, song_id, requested_by, singer_name, position)
  values (
    p_room_id, p_song_id, v_user, left(trim(p_singer_name), 40),
    coalesce((select max(position) from public.queue_items where room_id = p_room_id), 0) + 1
  )
  returning * into v_item;
  return v_item;
end;
$$;

-- Host-only: moves a queued item to a new 1-based place among queued items.
create or replace function public.reorder_queue(p_room_id uuid, p_item_id uuid, p_new_index integer)
returns setof public.queue_items
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
  v_index integer;
begin
  if not private.is_room_host(p_room_id) then
    raise insufficient_privilege using message = 'Only the host can reorder the queue';
  end if;
  perform 1 from public.rooms where id = p_room_id for update;

  select array_agg(id order by position, created_at) into v_ids
  from public.queue_items
  where room_id = p_room_id and status = 'queued' and id <> p_item_id;

  if not exists (select 1 from public.queue_items where id = p_item_id and room_id = p_room_id and status = 'queued') then
    raise no_data_found using message = 'Queue item not found';
  end if;

  v_ids := coalesce(v_ids, array[]::uuid[]);
  v_index := least(greatest(coalesce(p_new_index, 1), 1), cardinality(v_ids) + 1);
  v_ids := v_ids[1:v_index - 1] || p_item_id || v_ids[v_index:];

  update public.queue_items q
  set position = ordered.ordinality::integer
    + coalesce((select max(position) from public.queue_items where room_id = p_room_id and status <> 'queued'), 0)
  from unnest(v_ids) with ordinality as ordered(id, ordinality)
  where q.id = ordered.id;

  return query select * from public.queue_items where room_id = p_room_id and status = 'queued' order by position;
end;
$$;

-- Host-only: finishes the current item (done or skipped) and starts the next queued one.
-- p_from_item_id guards against double advances from two screens: if the current item is
-- no longer the one the caller saw, nothing changes.
create or replace function public.advance_queue(p_room_id uuid, p_from_item_id uuid default null, p_skip boolean default false)
returns public.queue_items
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_next public.queue_items;
begin
  if not private.is_room_host(p_room_id) then
    raise insufficient_privilege using message = 'Only the host can control playback';
  end if;
  select * into v_room from public.rooms where id = p_room_id for update;

  if p_from_item_id is not null and v_room.now_playing_item_id is distinct from p_from_item_id then
    select * into v_next from public.queue_items where id = v_room.now_playing_item_id;
    return v_next;
  end if;

  update public.queue_items
  set status = case when p_skip then 'skipped' else 'done' end, finished_at = now()
  where room_id = p_room_id and status = 'playing';

  select * into v_next from public.queue_items
  where room_id = p_room_id and status = 'queued'
  order by position, created_at
  limit 1
  for update;

  if v_next.id is not null then
    update public.queue_items set status = 'playing', started_at = now()
    where id = v_next.id
    returning * into v_next;
  end if;

  update public.rooms set now_playing_item_id = v_next.id where id = p_room_id;
  return v_next;
end;
$$;

-- Host-only: closes the room; remaining queued items are skipped.
create or replace function public.close_room(p_room_id uuid)
returns public.rooms
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
begin
  if not private.is_room_host(p_room_id) then
    raise insufficient_privilege using message = 'Only the host can close the room';
  end if;
  update public.queue_items set status = 'skipped', finished_at = now()
  where room_id = p_room_id and status in ('queued', 'playing');
  update public.rooms set status = 'closed', closed_at = now(), now_playing_item_id = null
  where id = p_room_id
  returning * into v_room;
  return v_room;
end;
$$;

revoke execute on function public.create_room(text, text) from public, anon;
revoke execute on function public.join_room(text, text) from public, anon;
revoke execute on function public.enqueue_song(uuid, bigint, text) from public, anon;
revoke execute on function public.reorder_queue(uuid, uuid, integer) from public, anon;
revoke execute on function public.advance_queue(uuid, uuid, boolean) from public, anon;
revoke execute on function public.close_room(uuid) from public, anon;
grant execute on function public.create_room(text, text) to authenticated;
grant execute on function public.join_room(text, text) to authenticated;
grant execute on function public.enqueue_song(uuid, bigint, text) to authenticated;
grant execute on function public.reorder_queue(uuid, uuid, integer) to authenticated;
grant execute on function public.advance_queue(uuid, uuid, boolean) to authenticated;
grant execute on function public.close_room(uuid) to authenticated;

-- Realtime: members subscribe to queue and room changes (RLS applies to postgres_changes).
alter table public.queue_items replica identity full;
alter table public.rooms replica identity full;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.queue_items, public.rooms, public.room_members;
  end if;
end;
$$;

-- Broadcast authorization for the `room:{id}` control channel (private channels).
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $policy$
      create policy room_members_receive_broadcast on realtime.messages for select to authenticated
      using (
        realtime.messages.extension = 'broadcast'
        and private.can_access_room_topic((select realtime.topic()))
      )
    $policy$;
    execute $policy$
      create policy room_members_send_broadcast on realtime.messages for insert to authenticated
      with check (
        realtime.messages.extension = 'broadcast'
        and private.can_access_room_topic((select realtime.topic()))
      )
    $policy$;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Performances (score + optional private recording)
-- ---------------------------------------------------------------------------
create table public.performances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  song_id bigint not null references public.songs(id) on delete cascade,
  room_id uuid references public.rooms(id) on delete set null,
  score integer not null,
  score_breakdown jsonb not null default '{}'::jsonb,
  duration_ms integer not null,
  recording_path text,
  created_at timestamptz not null default now(),
  constraint performances_score_check check (score between 0 and 100),
  constraint performances_duration_check check (duration_ms between 0 and 1800000),
  constraint performances_recording_path_check check (
    recording_path is null or recording_path like user_id::text || '/%'
  )
);

create index performances_user_created_idx on public.performances (user_id, created_at desc);
create index performances_song_idx on public.performances (song_id);
create index performances_room_idx on public.performances (room_id) where room_id is not null;

alter table public.performances enable row level security;

create policy performances_select_own on public.performances for select to authenticated
using (user_id = (select auth.uid()));
create policy performances_insert_own on public.performances for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (room_id is null or private.is_room_member(room_id))
);
create policy performances_delete_own on public.performances for delete to authenticated
using (user_id = (select auth.uid()));

revoke all on table public.performances from anon, authenticated;
grant select, delete on table public.performances to authenticated;
grant insert (user_id, song_id, room_id, score, score_breakdown, duration_ms, recording_path)
on table public.performances to authenticated;
grant all privileges on table public.performances to service_role;

-- Saving a performance also counts as singing the song when it is in the user's library.
create or replace function private.handle_performance_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.user_songs
  set times_sung = times_sung + 1, last_sung_at = new.created_at
  where user_id = new.user_id and song_id = new.song_id;
  return new;
end;
$$;
revoke execute on function private.handle_performance_created() from public, anon, authenticated;

create trigger performances_count_sung
after insert on public.performances
for each row execute function private.handle_performance_created();

-- Private recordings bucket: recordings/{user_id}/{performance_id}.webm
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recordings', 'recordings', false, 52428800,
  array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'audio/wav'])
on conflict (id) do nothing;

create policy recordings_select_own on storage.objects for select to authenticated
using (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy recordings_insert_own on storage.objects for insert to authenticated
with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy recordings_delete_own on storage.objects for delete to authenticated
using (bucket_id = 'recordings' and (storage.foldername(name))[1] = (select auth.uid())::text);
