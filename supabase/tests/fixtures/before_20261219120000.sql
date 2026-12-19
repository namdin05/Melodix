-- Rows a live project can hold before the karaoke migration: youtube_url used to accept any
-- http(s) link. The migration must apply on top of them without failing.
insert into public.songs (title, artist, youtube_url) values
  ('Legacy Playlist Link', 'Fixture Band', 'https://www.youtube.com/playlist?list=PL0123456789'),
  ('Legacy Video Link', 'Fixture Band', 'https://www.youtube.com/watch?v=BBBBBBBBBBB');
