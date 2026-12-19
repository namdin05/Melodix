-- Idempotent global catalog seed. No personal metadata is stored in songs.

insert into public.tags (name, normalized_name)
values
  ('Dễ hát', ''),
  ('Giọng nam', ''),
  ('Giọng nữ', ''),
  ('Song ca', ''),
  ('High note', ''),
  ('Chill', ''),
  ('Buồn', ''),
  ('Sôi động', ''),
  ('Mở màn', ''),
  ('Cuối buổi', ''),
  ('Hát cùng bạn bè', '')
on conflict (normalized_name) do nothing;

with seed_songs (
  title, artist, genre, language, default_key, difficulty, created_days_ago
) as (
  values
    ('Nơi Này Có Anh', 'Sơn Tùng M-TP', 'Pop', 'Vietnamese', 'Male', 'easy', 60),
    ('Chúng Ta Của Tương Lai', 'Sơn Tùng M-TP', 'Pop', 'Vietnamese', '-1', 'medium', 55),
    ('Em Của Ngày Hôm Qua', 'Sơn Tùng M-TP', 'Pop', 'Vietnamese', 'Male', 'medium', 52),
    ('Có Chàng Trai Viết Lên Cây', 'Phan Mạnh Quỳnh', 'Ballad', 'Vietnamese', 'Male', 'medium', 48),
    ('Bước Qua Mùa Cô Đơn', 'Vũ.', 'Indie', 'Vietnamese', 'Male', 'easy', 45),
    ('Nàng Thơ', 'Hoàng Dũng', 'Ballad', 'Vietnamese', 'Male', 'medium', 43),
    ('Tháng Tư Là Lời Nói Dối Của Em', 'Hà Anh Tuấn', 'Ballad', 'Vietnamese', '-1', 'hard', 40),
    ('Sau Tất Cả', 'Erik', 'Ballad', 'Vietnamese', 'Male', 'medium', 38),
    ('Một Nhà', 'Da LAB', 'Rap', 'Vietnamese', 'Original', 'easy', 35),
    ('Ngày Mai', 'Tóc Tiên', 'Pop', 'Vietnamese', 'Female', 'medium', 34),
    ('Bèo Dạt Mây Trôi', 'Dân ca Việt Nam', 'Ballad', 'Vietnamese', 'Female', 'medium', 31),
    ('Cơn Mưa Tình Yêu', 'Hà Anh Tuấn & Phương Linh', 'Ballad', 'Vietnamese', 'Original', 'medium', 29),
    ('Cắt Đôi Nỗi Sầu', 'Tăng Duy Tân', 'Pop', 'Vietnamese', 'Male', 'easy', 27),
    ('Vùng Ký Ức', 'Chillies', 'Indie', 'Vietnamese', 'Male', 'medium', 25),
    ('Chuyện Đôi Ta', 'Emcee L & Muộii', 'Rap', 'Vietnamese', 'Original', 'easy', 23),
    ('Perfect', 'Ed Sheeran', 'Pop', 'English', 'Male', 'easy', 50),
    ('Someone Like You', 'Adele', 'Ballad', 'English', 'Female', 'hard', 47),
    ('Hello', 'Adele', 'Ballad', 'English', 'Female', 'hard', 44),
    ('Hello', 'Lionel Richie', 'Ballad', 'English', 'Male', 'medium', 42),
    ('Shallow', 'Lady Gaga & Bradley Cooper', 'Rock', 'English', 'Original', 'hard', 39),
    ('Counting Stars', 'OneRepublic', 'Pop', 'English', 'Male', 'medium', 36),
    ('Yellow', 'Coldplay', 'Rock', 'English', 'Male', 'easy', 33),
    ('Until I Found You', 'Stephen Sanchez', 'Pop', 'English', 'Male', 'easy', 28),
    ('Love Story', 'Taylor Swift', 'Pop', 'English', 'Female', 'easy', 22),
    ('Just the Way You Are', 'Bruno Mars', 'R&B', 'English', 'Male', 'medium', 19),
    ('Viva La Vida', 'Coldplay', 'Rock', 'English', 'Male', 'easy', 15),
    ('Dancing Queen', 'ABBA', 'Pop', 'English', 'Female', 'medium', 10)
)
insert into public.songs (
  title, normalized_title, artist, normalized_artist, genre, language,
  default_key, difficulty, created_at, updated_at
)
select
  seed_songs.title,
  '',
  seed_songs.artist,
  '',
  seed_songs.genre,
  seed_songs.language,
  seed_songs.default_key,
  seed_songs.difficulty,
  now() - make_interval(days => seed_songs.created_days_ago),
  now() - make_interval(days => seed_songs.created_days_ago)
from seed_songs
where not exists (
  select 1
  from public.songs as existing
  where existing.normalized_title = public.normalize_search_text(seed_songs.title)
    and existing.normalized_artist = public.normalize_search_text(seed_songs.artist)
);

with seed_links (title, artist, tag_name) as (
  values
    ('Nơi Này Có Anh', 'Sơn Tùng M-TP', 'Dễ hát'),
    ('Nơi Này Có Anh', 'Sơn Tùng M-TP', 'Giọng nam'),
    ('Nơi Này Có Anh', 'Sơn Tùng M-TP', 'Mở màn'),
    ('Chúng Ta Của Tương Lai', 'Sơn Tùng M-TP', 'Giọng nam'),
    ('Chúng Ta Của Tương Lai', 'Sơn Tùng M-TP', 'High note'),
    ('Chúng Ta Của Tương Lai', 'Sơn Tùng M-TP', 'Buồn'),
    ('Em Của Ngày Hôm Qua', 'Sơn Tùng M-TP', 'Giọng nam'),
    ('Em Của Ngày Hôm Qua', 'Sơn Tùng M-TP', 'Hát cùng bạn bè'),
    ('Có Chàng Trai Viết Lên Cây', 'Phan Mạnh Quỳnh', 'Giọng nam'),
    ('Có Chàng Trai Viết Lên Cây', 'Phan Mạnh Quỳnh', 'Buồn'),
    ('Bước Qua Mùa Cô Đơn', 'Vũ.', 'Giọng nam'),
    ('Bước Qua Mùa Cô Đơn', 'Vũ.', 'Chill'),
    ('Bước Qua Mùa Cô Đơn', 'Vũ.', 'Dễ hát'),
    ('Nàng Thơ', 'Hoàng Dũng', 'Giọng nam'),
    ('Nàng Thơ', 'Hoàng Dũng', 'Chill'),
    ('Tháng Tư Là Lời Nói Dối Của Em', 'Hà Anh Tuấn', 'High note'),
    ('Tháng Tư Là Lời Nói Dối Của Em', 'Hà Anh Tuấn', 'Buồn'),
    ('Sau Tất Cả', 'Erik', 'Cuối buổi'),
    ('Sau Tất Cả', 'Erik', 'Buồn'),
    ('Một Nhà', 'Da LAB', 'Dễ hát'),
    ('Một Nhà', 'Da LAB', 'Hát cùng bạn bè'),
    ('Một Nhà', 'Da LAB', 'Sôi động'),
    ('Ngày Mai', 'Tóc Tiên', 'Giọng nữ'),
    ('Ngày Mai', 'Tóc Tiên', 'Sôi động'),
    ('Ngày Mai', 'Tóc Tiên', 'Mở màn'),
    ('Bèo Dạt Mây Trôi', 'Dân ca Việt Nam', 'Giọng nữ'),
    ('Bèo Dạt Mây Trôi', 'Dân ca Việt Nam', 'Song ca'),
    ('Cơn Mưa Tình Yêu', 'Hà Anh Tuấn & Phương Linh', 'Song ca'),
    ('Cơn Mưa Tình Yêu', 'Hà Anh Tuấn & Phương Linh', 'High note'),
    ('Cắt Đôi Nỗi Sầu', 'Tăng Duy Tân', 'Dễ hát'),
    ('Cắt Đôi Nỗi Sầu', 'Tăng Duy Tân', 'Sôi động'),
    ('Vùng Ký Ức', 'Chillies', 'Chill'),
    ('Vùng Ký Ức', 'Chillies', 'Buồn'),
    ('Chuyện Đôi Ta', 'Emcee L & Muộii', 'Song ca'),
    ('Chuyện Đôi Ta', 'Emcee L & Muộii', 'Dễ hát'),
    ('Perfect', 'Ed Sheeran', 'Giọng nam'),
    ('Perfect', 'Ed Sheeran', 'Dễ hát'),
    ('Perfect', 'Ed Sheeran', 'Song ca'),
    ('Someone Like You', 'Adele', 'Giọng nữ'),
    ('Someone Like You', 'Adele', 'High note'),
    ('Someone Like You', 'Adele', 'Buồn'),
    ('Hello', 'Adele', 'Giọng nữ'),
    ('Hello', 'Adele', 'High note'),
    ('Hello', 'Lionel Richie', 'Giọng nam'),
    ('Hello', 'Lionel Richie', 'Cuối buổi'),
    ('Shallow', 'Lady Gaga & Bradley Cooper', 'Song ca'),
    ('Shallow', 'Lady Gaga & Bradley Cooper', 'High note'),
    ('Counting Stars', 'OneRepublic', 'Sôi động'),
    ('Counting Stars', 'OneRepublic', 'Mở màn'),
    ('Yellow', 'Coldplay', 'Dễ hát'),
    ('Yellow', 'Coldplay', 'Hát cùng bạn bè'),
    ('Until I Found You', 'Stephen Sanchez', 'Chill'),
    ('Until I Found You', 'Stephen Sanchez', 'Dễ hát'),
    ('Love Story', 'Taylor Swift', 'Giọng nữ'),
    ('Love Story', 'Taylor Swift', 'Dễ hát'),
    ('Love Story', 'Taylor Swift', 'Hát cùng bạn bè'),
    ('Just the Way You Are', 'Bruno Mars', 'Giọng nam'),
    ('Just the Way You Are', 'Bruno Mars', 'High note'),
    ('Viva La Vida', 'Coldplay', 'Dễ hát'),
    ('Viva La Vida', 'Coldplay', 'Sôi động'),
    ('Viva La Vida', 'Coldplay', 'Hát cùng bạn bè'),
    ('Dancing Queen', 'ABBA', 'Giọng nữ'),
    ('Dancing Queen', 'ABBA', 'Sôi động'),
    ('Dancing Queen', 'ABBA', 'Cuối buổi')
)
insert into public.song_tags (song_id, tag_id)
select songs.id, tags.id
from seed_links
join public.songs as songs
  on songs.normalized_title = public.normalize_search_text(seed_links.title)
  and songs.normalized_artist = public.normalize_search_text(seed_links.artist)
join public.tags as tags
  on tags.normalized_name = public.normalize_search_text(seed_links.tag_name)
on conflict (song_id, tag_id) do nothing;
