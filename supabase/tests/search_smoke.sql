-- Phase B smoke tests. Run after migration + seed.

begin;

do $$
declare
  result_count integer;
  page_count integer;
  reported_total bigint;
  rls_table_count integer;
  personal_column_count integer;
  unauthenticated_mark_rejected boolean := false;
begin
  select count(*) into result_count
  from public.search_catalog_songs(p_query => 'noi nay')
  where title = 'Nơi Này Có Anh';
  assert result_count = 1, 'Accent-insensitive title search failed';

  select count(*) into result_count
  from public.search_catalog_songs(p_query => 'SON TUNG')
  where artist = 'Sơn Tùng M-TP';
  assert result_count >= 3, 'Case/accent-insensitive artist search failed';

  select count(*) into result_count
  from public.search_catalog_songs(p_query => 'son tug')
  where artist = 'Sơn Tùng M-TP';
  assert result_count >= 1, 'Trigram typo search failed';

  select count(*) into result_count
  from public.search_catalog_songs(p_query => 'tuong lai')
  where title = 'Chúng Ta Của Tương Lai';
  assert result_count = 1, 'Partial title search failed';

  select count(*) into result_count
  from public.search_catalog_songs(p_query => 'song ca');
  assert result_count >= 3, 'Tag search failed';

  select count(*) into result_count
  from public.search_catalog_songs(
    p_query => 'son tung',
    p_genres => array['pop'],
    p_difficulties => array['easy']
  )
  where title = 'Nơi Này Có Anh';
  assert result_count = 1, 'Combined catalog search and filters failed';

  select count(*), max(total_count)
  into page_count, reported_total
  from public.search_catalog_songs(p_page => 1, p_limit => 5);
  assert page_count = 5, 'Page limit failed';
  -- The seed's 27 songs plus any rows a migration fixture added before it.
  assert reported_total = (select count(*) from public.songs), 'Catalog total count failed';

  select count(*) into rls_table_count
  from pg_class
  where oid in (
    'public.profiles'::regclass,
    'public.songs'::regclass,
    'public.tags'::regclass,
    'public.song_tags'::regclass,
    'public.user_songs'::regclass
  )
  and relrowsecurity;
  assert rls_table_count = 5, 'RLS is not enabled on every exposed application table';

  select count(*) into personal_column_count
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'songs'
    and column_name in ('favorite', 'preferred_key', 'personal_note', 'times_sung', 'last_sung_at', 'notes');
  assert personal_column_count = 0, 'Personal metadata leaked into global songs table';

  begin
    perform public.mark_library_song_as_sung(1);
  exception
    when insufficient_privilege then
      unauthenticated_mark_rejected := true;
  end;
  assert unauthenticated_mark_rejected, 'Unauthenticated mark-as-sung was not rejected';
end;
$$;

rollback;
