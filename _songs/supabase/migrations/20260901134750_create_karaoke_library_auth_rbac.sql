-- My Karaoke Library: global catalog, Supabase Auth profiles, personal libraries,
-- advanced Vietnamese search, RLS, and minimal server-facing RPCs.

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function public.normalize_search_text(value text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select trim(
    regexp_replace(
      lower(extensions.unaccent('extensions.unaccent'::regdictionary, value)),
      '[[:space:]]+',
      ' ',
      'g'
    )
  );
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text,
  role text not null default 'user',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length_check check (
    display_name is null or char_length(display_name) between 1 and 100
  ),
  constraint profiles_role_check check (role in ('user', 'admin'))
);

create table public.songs (
  id bigint generated always as identity primary key,
  title text not null,
  normalized_title text not null,
  artist text not null,
  normalized_artist text not null,
  genre text,
  language text,
  default_key text,
  difficulty text,
  youtube_url text,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint songs_title_length_check check (char_length(title) between 1 and 200),
  constraint songs_artist_length_check check (char_length(artist) between 1 and 200),
  constraint songs_genre_check check (
    genre is null or genre in ('Pop', 'Ballad', 'Rock', 'R&B', 'Rap', 'Indie')
  ),
  constraint songs_language_check check (
    language is null or language in ('Vietnamese', 'English', 'Korean', 'Chinese', 'Japanese', 'Other')
  ),
  constraint songs_default_key_check check (
    default_key is null or default_key in ('Original', 'Male', 'Female', '-1', '-2', '+1', '+2')
  ),
  constraint songs_difficulty_check check (
    difficulty is null or difficulty in ('easy', 'medium', 'hard')
  ),
  constraint songs_youtube_url_check check (
    youtube_url is null or youtube_url ~* '^https?://[^[:space:]]+$'
  )
);

create table public.tags (
  id bigint generated always as identity primary key,
  name text not null,
  normalized_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tags_name_length_check check (char_length(name) between 1 and 80),
  constraint tags_normalized_name_key unique (normalized_name)
);

create table public.song_tags (
  song_id bigint not null references public.songs(id) on delete cascade,
  tag_id bigint not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (song_id, tag_id)
);

create table public.user_songs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  song_id bigint not null references public.songs(id) on delete cascade,
  favorite boolean not null default false,
  preferred_key text,
  personal_note text,
  times_sung integer not null default 0,
  last_sung_at timestamptz,
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_songs_user_song_key unique (user_id, song_id),
  constraint user_songs_preferred_key_check check (
    preferred_key is null or preferred_key in ('Original', 'Male', 'Female', '-1', '-2', '+1', '+2')
  ),
  constraint user_songs_personal_note_length_check check (
    personal_note is null or char_length(personal_note) <= 2000
  ),
  constraint user_songs_times_sung_check check (times_sung >= 0)
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.set_song_derived_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.title := trim(new.title);
  new.artist := trim(new.artist);
  new.genre := nullif(trim(new.genre), '');
  new.language := nullif(trim(new.language), '');
  new.default_key := nullif(trim(new.default_key), '');
  new.difficulty := nullif(lower(trim(new.difficulty)), '');
  new.youtube_url := nullif(trim(new.youtube_url), '');
  new.normalized_title := public.normalize_search_text(new.title);
  new.normalized_artist := public.normalize_search_text(new.artist);
  return new;
end;
$$;

create or replace function public.set_song_audit_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is not null then
    if tg_op = 'INSERT' then
      new.created_by := current_user_id;
    end if;
    new.updated_by := current_user_id;
  end if;
  return new;
end;
$$;

create or replace function public.set_tag_derived_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.name := trim(new.name);
  new.normalized_name := public.normalize_search_text(new.name);
  return new;
end;
$$;

create or replace function public.set_user_song_derived_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.preferred_key := nullif(trim(new.preferred_key), '');
  new.personal_note := nullif(trim(new.personal_note), '');
  return new;
end;
$$;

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
    new.email,
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 100), ''),
    'user'
  );
  return new;
end;
$$;

create or replace function private.handle_auth_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set email = new.email
  where id = new.id;
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger songs_set_derived_fields
before insert or update of title, artist, genre, language, default_key, difficulty, youtube_url
on public.songs
for each row execute function public.set_song_derived_fields();

create trigger songs_set_audit_fields
before insert or update on public.songs
for each row execute function public.set_song_audit_fields();

create trigger songs_set_updated_at
before update on public.songs
for each row execute function public.set_updated_at();

create trigger tags_set_derived_fields
before insert or update of name on public.tags
for each row execute function public.set_tag_derived_fields();

create trigger tags_set_updated_at
before update on public.tags
for each row execute function public.set_updated_at();

create trigger user_songs_set_derived_fields
before insert or update of preferred_key, personal_note on public.user_songs
for each row execute function public.set_user_song_derived_fields();

create trigger user_songs_set_updated_at
before update on public.user_songs
for each row execute function public.set_updated_at();

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_auth_user();

create trigger on_auth_user_email_changed
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute function private.handle_auth_user_email_change();

create index songs_normalized_title_trgm_idx
  on public.songs using gin (normalized_title extensions.gin_trgm_ops);
create index songs_normalized_artist_trgm_idx
  on public.songs using gin (normalized_artist extensions.gin_trgm_ops);
create index tags_normalized_name_trgm_idx
  on public.tags using gin (normalized_name extensions.gin_trgm_ops);

create index songs_genre_idx on public.songs (lower(genre));
create index songs_language_idx on public.songs (lower(language));
create index songs_difficulty_idx on public.songs (lower(difficulty));
create index songs_default_key_idx on public.songs (lower(default_key));
create index songs_created_at_idx on public.songs (created_at desc, id desc);
create index songs_created_by_idx on public.songs (created_by) where created_by is not null;
create index songs_updated_by_idx on public.songs (updated_by) where updated_by is not null;
create index song_tags_tag_id_song_id_idx on public.song_tags (tag_id, song_id);

create index user_songs_song_id_idx on public.user_songs (song_id);
create index user_songs_user_added_idx on public.user_songs (user_id, added_at desc, id desc);
create index user_songs_user_times_sung_idx on public.user_songs (user_id, times_sung desc, id desc);
create index user_songs_user_favorite_idx on public.user_songs (user_id, updated_at desc, id desc)
  where favorite;
create index user_songs_user_last_sung_idx on public.user_songs (user_id, last_sung_at desc, id desc)
  where last_sung_at is not null;
create index user_songs_user_preferred_key_idx on public.user_songs (user_id, lower(preferred_key))
  where preferred_key is not null;

alter table public.profiles enable row level security;
alter table public.songs enable row level security;
alter table public.tags enable row level security;
alter table public.song_tags enable row level security;
alter table public.user_songs enable row level security;

create policy profiles_select_own
on public.profiles for select
to authenticated
using ((select auth.uid()) = id);

create policy profiles_update_own
on public.profiles for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy songs_select_authenticated
on public.songs for select
to authenticated
using (true);

create policy songs_insert_admin
on public.songs for insert
to authenticated
with check (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
);

create policy songs_update_admin
on public.songs for update
to authenticated
using (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
)
with check (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
);

create policy songs_delete_admin
on public.songs for delete
to authenticated
using (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
);

create policy tags_select_authenticated
on public.tags for select
to authenticated
using (true);

create policy tags_insert_admin
on public.tags for insert
to authenticated
with check (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
);

create policy tags_update_admin
on public.tags for update
to authenticated
using (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
)
with check (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
);

create policy tags_delete_admin
on public.tags for delete
to authenticated
using (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
);

create policy song_tags_select_authenticated
on public.song_tags for select
to authenticated
using (true);

create policy song_tags_insert_admin
on public.song_tags for insert
to authenticated
with check (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
);

create policy song_tags_delete_admin
on public.song_tags for delete
to authenticated
using (
  exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  )
);

create policy user_songs_select_own
on public.user_songs for select
to authenticated
using ((select auth.uid()) = user_id);

create policy user_songs_insert_own
on public.user_songs for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy user_songs_update_own
on public.user_songs for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy user_songs_delete_own
on public.user_songs for delete
to authenticated
using ((select auth.uid()) = user_id);

create or replace function public.search_catalog_songs(
  p_query text default null,
  p_genres text[] default null,
  p_languages text[] default null,
  p_difficulties text[] default null,
  p_tags text[] default null,
  p_sort text default 'recently_added',
  p_page integer default 1,
  p_limit integer default 20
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
      (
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
  p_limit integer default 20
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

create or replace function public.mark_library_song_as_sung(p_song_id bigint)
returns public.user_songs
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  updated_library_song public.user_songs;
begin
  if current_user_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  update public.user_songs
  set
    times_sung = times_sung + 1,
    last_sung_at = now()
  where user_id = current_user_id
    and song_id = p_song_id
  returning * into updated_library_song;

  if updated_library_song.id is null then
    raise no_data_found using message = 'Song not found in library';
  end if;

  return updated_library_song;
end;
$$;

comment on function public.search_catalog_songs(
  text, text[], text[], text[], text[], text, integer, integer
) is 'Authenticated global catalog search with Vietnamese normalization, trigram ranking, filters, and pagination.';

comment on function public.search_library_songs(
  text, text[], text[], text[], text[], text[], boolean, text, integer, integer
) is 'Searches only auth.uid() personal library rows with personal filters and metadata.';

comment on function public.mark_library_song_as_sung(bigint)
is 'Authenticated ownership-checked RPC that atomically increments a personal sung counter.';

revoke all on table public.profiles, public.songs, public.tags, public.song_tags, public.user_songs
from anon, authenticated;

grant select on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;

grant select, insert, update, delete on table public.songs, public.tags, public.song_tags
to authenticated;

grant select, delete on table public.user_songs to authenticated;
grant insert (user_id, song_id, favorite, preferred_key, personal_note)
on table public.user_songs to authenticated;
grant update (favorite, preferred_key, personal_note)
on table public.user_songs to authenticated;

grant all privileges on table public.profiles, public.songs, public.tags, public.song_tags, public.user_songs
to service_role;

grant usage, select on sequence public.songs_id_seq, public.tags_id_seq, public.user_songs_id_seq
to authenticated, service_role;

revoke execute on function public.normalize_search_text(text) from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.set_song_derived_fields() from public, anon, authenticated;
revoke execute on function public.set_song_audit_fields() from public, anon, authenticated;
revoke execute on function public.set_tag_derived_fields() from public, anon, authenticated;
revoke execute on function public.set_user_song_derived_fields() from public, anon, authenticated;
revoke execute on function private.handle_new_auth_user() from public, anon, authenticated, service_role;
revoke execute on function private.handle_auth_user_email_change() from public, anon, authenticated, service_role;
revoke execute on function public.search_catalog_songs(
  text, text[], text[], text[], text[], text, integer, integer
) from public, anon, authenticated;
revoke execute on function public.search_library_songs(
  text, text[], text[], text[], text[], text[], boolean, text, integer, integer
) from public, anon, authenticated;
revoke execute on function public.mark_library_song_as_sung(bigint) from public, anon, authenticated;

grant execute on function public.normalize_search_text(text) to authenticated, service_role;
grant execute on function public.search_catalog_songs(
  text, text[], text[], text[], text[], text, integer, integer
) to authenticated, service_role;
grant execute on function public.search_library_songs(
  text, text[], text[], text[], text[], text[], boolean, text, integer, integer
) to authenticated, service_role;
grant execute on function public.mark_library_song_as_sung(bigint) to authenticated;
