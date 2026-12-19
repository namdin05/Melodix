-- Karaoke rooms, queue, lyrics and performances. Runs inside a rolled-back transaction.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'host@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'guest@example.test'),
  ('00000000-0000-0000-0000-0000000000c3', 'outsider@example.test');
insert into auth.users (id, email, is_anonymous) values ('00000000-0000-0000-0000-0000000000d4', null, true);

-- Songs: derived YouTube id and synced-lyrics flag.
update public.songs set youtube_url = 'https://youtu.be/FN7ALfpGxiI?si=abc', lyrics_lrc = '[00:01.00]Hello'
where title = 'Nơi Này Có Anh';
update public.songs set youtube_url = 'https://www.youtube.com/watch?list=x&v=AAAAAAAAAAA'
where title = 'Nàng Thơ';

do $$
declare
  v record;
  v_host uuid := '00000000-0000-0000-0000-0000000000a1';
begin
  select youtube_video_id, has_synced_lyrics into v from public.songs where title = 'Nơi Này Có Anh';
  assert v.youtube_video_id = 'FN7ALfpGxiI', 'youtu.be id not derived';
  assert v.has_synced_lyrics, 'synced lyrics flag not derived';
  assert (select youtube_video_id from public.songs where title = 'Nàng Thơ') = 'AAAAAAAAAAA', 'watch?v id not derived';
  assert public.extract_youtube_video_id('https://vimeo.com/123') is null, 'non-YouTube URL accepted';

  begin
    update public.songs set youtube_url = 'https://example.com/video' where title = 'Sau Tất Cả';
    assert false, 'non-video youtube_url should violate the check';
  exception when check_violation then null;
  end;

  -- Links saved before the migration are kept; only new writes must be video links.
  assert (select youtube_video_id from public.songs where title = 'Legacy Video Link') = 'BBBBBBBBBBB',
    'id not derived for an existing row';
  assert (select youtube_video_id is null and youtube_url is not null from public.songs where title = 'Legacy Playlist Link'),
    'legacy non-video link was not kept';
  assert not (select convalidated from pg_constraint where conname = 'songs_youtube_url_is_video_check'),
    'video check should be NOT VALID';
  begin
    update public.songs set title = 'Legacy Playlist Link (edited)' where title = 'Legacy Playlist Link';
    assert false, 'editing a song must require a video link';
  exception when check_violation then null;
  end;

  -- Anonymous profile without email is created.
  assert exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000d4' and email is null),
    'anonymous profile missing';
end;
$$;

-- Playable filter in search, as an authenticated user.
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$
begin
  -- Two songs linked above plus the pre-migration fixture with a video link.
  assert (select count(*) from public.search_catalog_songs(p_playable => true)) = 3, 'playable filter wrong';
  assert (select bool_and(youtube_video_id is not null) from public.search_catalog_songs(p_playable => true)), 'playable rows lack id';
  assert (select count(*) from public.search_catalog_songs(p_query => 'noi nay', p_playable => true)) = 1, 'search + playable failed';
end;
$$;

-- Host creates a room.
create temp table ctx (room_id uuid, code text, item1 uuid, item2 uuid, item3 uuid) on commit drop;
grant all on ctx to authenticated;
insert into ctx (room_id, code) select id, code from public.create_room('Sinh nhật An', 'An');

do $$
declare
  v_room public.rooms;
begin
  select r.* into v_room from public.rooms r join ctx on ctx.room_id = r.id;
  assert v_room.code ~ '^[A-HJ-NP-Z2-9]{6}$', 'bad room code';
  assert (select role from public.room_members where room_id = v_room.id and user_id = auth.uid()) = 'host', 'host not a member';
end;
$$;

-- Outsider cannot see the room or its queue, nor enqueue.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c3';
do $$
declare
  v_room uuid := (select room_id from ctx);
  v_song bigint := (select id from public.songs where title = 'Nàng Thơ');
begin
  assert not exists (select 1 from public.rooms where id = v_room), 'outsider sees room';
  assert not exists (select 1 from public.room_members), 'outsider sees room members';
  begin
    perform public.enqueue_song(v_room, v_song, 'X');
    assert false, 'outsider enqueued';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Guest joins by code (case-insensitive) and enqueues.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$
declare
  v_code text := (select lower(code) from ctx);
  v_room uuid := (select room_id from ctx);
  v_song bigint := (select id from public.songs where title = 'Nàng Thơ');
  v_unplayable bigint := (select id from public.songs where title = 'Sau Tất Cả');
begin
  perform public.join_room(v_code, 'Lan');
  assert exists (select 1 from public.rooms where id = v_room), 'guest cannot see room';
  update ctx set item1 = (select id from public.enqueue_song(v_room, v_song, 'Lan'));
  update ctx set item2 = (select id from public.enqueue_song(v_room, v_song, 'Lan'));
  begin
    perform public.enqueue_song(v_room, v_unplayable, 'Lan');
    assert false, 'unplayable song enqueued';
  exception when no_data_found then null;
  end;
  begin
    perform public.advance_queue(v_room);
    assert false, 'guest advanced queue';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.reorder_queue(v_room, (select item2 from ctx), 1);
    assert false, 'guest reordered queue';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.queue_items (room_id, song_id, requested_by, singer_name, position)
    values (v_room, v_song, auth.uid(), 'Lan', 99);
    assert false, 'direct queue insert allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- "Your rooms": a member lists their memberships with the room and its member count, as the API does.
do $$
declare
  v record;
begin
  select m.role, r.code, r.status, (select count(*) from public.room_members x where x.room_id = r.id) as members into v
  from public.room_members m join public.rooms r on r.id = m.room_id
  where m.user_id = auth.uid();
  assert v.role = 'guest' and v.code = (select code from ctx) and v.status = 'open', 'guest does not see own room';
  assert v.members = 2, 'guest cannot count the other members';
  -- RLS also shows the host's row, which is why the API filters memberships by user id.
  assert (select count(*) from public.room_members) = 2, 'guest should see every member of a joined room';
end;
$$;

-- Realtime broadcast on the room channel: members may send and receive.
do $$
declare
  v_topic text := 'room:' || (select room_id from ctx);
begin
  perform set_config('realtime.topic', v_topic, true);
  insert into realtime.messages (topic, extension, event, payload) values (v_topic, 'broadcast', 'control', '{}');
  assert (select count(*) from realtime.messages where topic = v_topic) = 1, 'member cannot read room broadcast';
  -- Malformed or foreign topics are denied without raising an error.
  perform set_config('realtime.topic', 'room:lobby', true);
  assert (select count(*) from realtime.messages) = 0, 'malformed room topic readable';
  perform set_config('realtime.topic', 'user:' || auth.uid(), true);
  assert (select count(*) from realtime.messages) = 0, 'foreign topic readable';
end;
$$;

-- Outsiders can neither read nor send on the room channel.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c3';
do $$
declare
  v_topic text := 'room:' || (select room_id from ctx);
begin
  perform set_config('realtime.topic', v_topic, true);
  assert (select count(*) from realtime.messages) = 0, 'outsider reads room broadcast';
  begin
    insert into realtime.messages (topic, extension, event, payload) values (v_topic, 'broadcast', 'control', '{}');
    assert false, 'outsider sent a room broadcast';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Host enqueues, reorders, then advances.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$
declare
  v_room uuid := (select room_id from ctx);
  v_song bigint := (select id from public.songs where title = 'Nơi Này Có Anh');
  v_order uuid[];
  v_item public.queue_items;
begin
  update ctx set item3 = (select id from public.enqueue_song(v_room, v_song, 'An'));
  perform public.reorder_queue(v_room, (select item3 from ctx), 1);
  select array_agg(id order by position) into v_order from public.queue_items where room_id = v_room and status = 'queued';
  assert v_order = array[(select item3 from ctx), (select item1 from ctx), (select item2 from ctx)], 'reorder wrong';

  v_item := public.advance_queue(v_room);
  assert v_item.id = (select item3 from ctx) and v_item.status = 'playing', 'first advance wrong';
  assert (select now_playing_item_id from public.rooms where id = v_room) = v_item.id, 'now playing not set';

  -- Stale advance (from a screen that saw an older item) changes nothing.
  v_item := public.advance_queue(v_room, (select item1 from ctx));
  assert v_item.id = (select item3 from ctx), 'stale advance moved the queue';

  v_item := public.advance_queue(v_room, (select item3 from ctx), true);
  assert v_item.id = (select item1 from ctx), 'second advance wrong';
  assert (select status from public.queue_items where id = (select item3 from ctx)) = 'skipped', 'skip not recorded';
end;
$$;

-- Guest may delete only own queued items; host may delete any.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$
declare
  n integer;
begin
  delete from public.queue_items where id = (select item1 from ctx); -- playing: not allowed for guest
  get diagnostics n = row_count;
  assert n = 0, 'guest deleted a playing item';
  delete from public.queue_items where id = (select item2 from ctx);
  get diagnostics n = row_count;
  assert n = 1, 'guest could not delete own queued item';
end;
$$;

-- Performances: insert own, counter increments in library, invisible to others.
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$
declare
  v_song bigint := (select id from public.songs where title = 'Nàng Thơ');
  v_user uuid := auth.uid();
begin
  insert into public.user_songs (user_id, song_id) values (v_user, v_song);
  insert into public.performances (user_id, song_id, room_id, score, score_breakdown, duration_ms, recording_path)
  values (v_user, v_song, (select room_id from ctx), 82, '{"coverage":0.9}', 200000, v_user::text || '/p1.webm');
  assert (select times_sung from public.user_songs where user_id = v_user and song_id = v_song) = 1, 'times_sung not incremented';
  begin
    insert into public.performances (user_id, song_id, score, duration_ms, recording_path)
    values (v_user, v_song, 50, 1000, '00000000-0000-0000-0000-0000000000a1/x.webm');
    assert false, 'recording path outside own folder accepted';
  exception when check_violation then null;
  end;
end;
$$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$
begin
  assert (select count(*) from public.performances) = 0, 'host sees guest performances';
  perform public.close_room((select room_id from ctx));
  assert (select status from public.rooms where id = (select room_id from ctx)) = 'closed', 'room not closed';
  assert not exists (select 1 from public.queue_items where room_id = (select room_id from ctx) and status in ('queued', 'playing')),
    'queue not cleared on close';
  -- A closed room stays in "Your rooms" with the time it closed.
  assert exists (
    select 1 from public.room_members m join public.rooms r on r.id = m.room_id
    where m.user_id = auth.uid() and r.id = (select room_id from ctx) and r.closed_at is not null and r.now_playing_item_id is null
  ), 'closed room missing from the host''s rooms';
end;
$$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b2';
do $$
begin
  begin
    perform public.join_room((select code from ctx), 'Lan');
    assert false, 'joined a closed room';
  exception when no_data_found then null;
  end;
end;
$$;

rollback;
