# Melodix – Karaoke

Melodix là ứng dụng karaoke gồm **web** và **app mobile** dùng chung một backend:

- **Phòng hát**: mở phòng trên TV/laptop, bạn bè quét QR bằng điện thoại để chọn bài vào hàng chờ chung (realtime).
- **Lời chạy chữ đồng bộ**: beat phát bằng YouTube player chính thức, lời LRC chạy theo thời gian của video.
- **Thu âm + chấm điểm**: nhận diện cao độ giọng hát qua mic, chấm "điểm vui" và lưu bản thu riêng tư.
- **Thư viện cá nhân**: bài yêu thích, tone riêng, ghi chú, lịch sử hát, Quick Pick.
- **Tìm kiếm tiếng Việt không dấu** (`noi nay` → *Nơi Này Có Anh*), gõ sai nhẹ vẫn ra.

## Cấu trúc monorepo

```text
apps/
  web/        React 19 + Vite + Tailwind: toàn bộ tính năng, gồm màn hình TV và chấm điểm
  api/        Express 5: REST API, kiểm tra JWT, gọi Supabase bằng JWT của người dùng
  mobile/     Expo SDK 58 (Android/iOS): phòng hát, quét QR, tìm bài, thư viện, xem lời
packages/
  shared/     Types, API client, LRC parser, YouTube helpers, pitch detection + chấm điểm
api/          Entry Vercel Function cho apps/api
supabase/     Migrations, seed, test SQL (chạy được trên PostgreSQL thường)
legacy/       App Android Java cũ, giữ để tham khảo, không còn phát triển
docs/         Tài liệu thiết kế
```

```text
 TV / laptop (web /room/:code/screen) ── YouTube IFrame + lời LRC
        ▲   Supabase Realtime: thay đổi hàng chờ + lệnh play/pause/skip   ▲
 Điện thoại (web hoặc app) ── chọn bài, điều khiển, tự chấm điểm
        │
        ▼
 Express API (/api, JWT người dùng) ──► Supabase Postgres (RLS) + Storage (bản thu)
```

Nguyên tắc bảo mật giữ nguyên từ dự án gốc: client chỉ dùng publishable key; mọi thao tác ghi đi qua Express với JWT của chính người dùng; RLS trong PostgreSQL là lớp chặn cuối; các thao tác nhiều bước (tạo phòng, vào phòng, thêm bài, chuyển bài) là RPC `SECURITY DEFINER` hẹp, lấy người gọi từ `auth.uid()`. Chi tiết về catalog, tìm kiếm, phân quyền: [docs/catalog-and-auth.md](docs/catalog-and-auth.md).

## Chạy local

Yêu cầu: Node.js 22+, npm 10+.

Mặc định web và mobile chạy bằng **dữ liệu demo** (xem mục [Dữ liệu demo](#dữ-liệu-demo-chế-độ-mock)), không cần database, API hay file `.env`:

```bash
npm install
npm run dev            # web :5173
```

Mobile (Expo Go, development build, hoặc bấm `w` để mở bản web):

```bash
npm run dev:mobile
```

Chạy với Supabase thật: chép các file `.env.example`, đặt `VITE_DATA_SOURCE=supabase` (web) và `EXPO_PUBLIC_DATA_SOURCE=supabase` (mobile), điền các biến còn lại, rồi chạy API cùng web:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp apps/mobile/.env.example apps/mobile/.env.local
npm run dev:full       # API :4000 + web :5173
```

Ở chế độ Supabase, `EXPO_PUBLIC_WEB_URL` phải là địa chỉ web đã deploy: app gọi `<web>/api` và dùng địa chỉ này làm referrer cho YouTube player.

Kiểm tra chất lượng:

```bash
npm run typecheck && npm test && npm run build
```

Test database (cần một PostgreSQL 16+ trống, không phải project Supabase):

```bash
PGHOST=localhost PGUSER=postgres supabase/tests/run-local.sh
```

## Dữ liệu demo (chế độ mock)

Trong giai đoạn hoàn thiện UI/UX, web và mobile chạy hoàn toàn bằng dữ liệu demo: không gọi API, không cần Supabase. `VITE_DATA_SOURCE` (web) và `EXPO_PUBLIC_DATA_SOURCE` (mobile) mặc định là `mock`; đổi thành `supabase` khi nối database.

- **Lưu ở đâu**: web lưu trong `localStorage` của trình duyệt (bản thu trong IndexedDB), mobile lưu trên máy. Tải lại trang không mất dữ liệu.
- **Tài khoản demo**: bấm chọn ở trang đăng nhập, hoặc nhập email với mật khẩu bất kỳ.
  - An (`an@melodix.demo`): admin, chủ phòng demo.
  - Lan (`lan@melodix.demo`): có 4 bài trong thư viện, đang hát trong phòng demo.
  - Thảo (`thao@melodix.demo`): thư viện trống, để xem màn hình của người mới.
  - Đăng ký tài khoản mới và vào phòng với tư cách khách cũng dùng được.
- **Phòng demo**: "Sinh nhật Lan", mã `K7M2QX`, đang phát một bài và có 4 bài chờ. Phòng "Hát cuối tuần" (`WKND24`) do Lan làm chủ, An và Thảo là khách, đã đóng từ tuần trước.
- **Phòng của tôi**: trang *Rooms* (web) và tab *Rooms* (mobile) liệt kê các phòng bạn làm chủ hoặc đã vào, phòng đang mở lên trước: bài đang hát và người hát, số bài chờ, mã phòng, số người, phòng đã đóng từ bao giờ. Bấm vào một dòng để quay lại phòng. Đăng nhập bằng An hoặc Lan để thấy cả phòng đang mở lẫn phòng đã đóng.
- **Catalog**: 27 bài như `supabase/seed.sql`. 8 bài đã gắn video karaoke YouTube cho phép nhúng (đã kiểm tra), 6 bài có lời đồng bộ. Lời trong dữ liệu demo là câu viết riêng cho demo, không phải lời thật của bài hát.
- **Thử realtime**: các tab trong cùng một trình duyệt dùng chung dữ liệu. Mở `/room/K7M2QX` và `/room/K7M2QX/screen` ở hai tab: thêm, xoá, chuyển bài hay tạm dừng ở tab này thì tab kia cập nhật ngay.
- **Đặt lại dữ liệu**: *Reset demo data* ở trang đăng nhập, trong menu tài khoản (web) hoặc tab *Me* (mobile).
- **Độ trễ giả lập**: mỗi lệnh chờ 200 ms để thấy trạng thái loading; đổi bằng `VITE_MOCK_LATENCY_MS` hoặc `EXPO_PUBLIC_MOCK_LATENCY_MS` (`0` là tắt).
- **Giới hạn**: dữ liệu không chia sẻ giữa các thiết bị hay trình duyệt khác nhau, nên điện thoại chưa vào được phòng đang mở trên laptop. Muốn thử với nhiều thiết bị thật thì chuyển sang Supabase.
- **Bản tĩnh để xem thử**: `npm run build:static -w @melodix/web` tạo `apps/web/dist-static/`, đặt lên host tĩnh nào cũng chạy (đường dẫn tương đối, route nằm sau dấu `#`, ví dụ `#/room/K7M2QX`). Nơi chặn YouTube (khung xem có CSP chặt) thì trình phát chuyển sang bản xem trước không tiếng, lời vẫn chạy theo thời gian. Nơi chặn lưu trữ trình duyệt thì dữ liệu demo chỉ giữ đến khi tải lại trang.

Backend demo nằm trong `packages/shared/src/mock/`. Nó dùng đúng interface `MelodixApi` của API client và làm theo các quy tắc của API và SQL (quyền chủ phòng, tối đa 10 bài chờ mỗi người, chỉ bài có video mới vào hàng chờ, tìm kiếm không dấu, mã lỗi), có test riêng. Khi nối database chỉ cần đổi biến môi trường, không phải sửa UI.

## Cài đặt Supabase

1. Áp dụng migration.
   - Project mới: chạy các migration trong `supabase/migrations/` theo thứ tự, rồi chạy `supabase/seed.sql`.
   - Project `songs` đang chạy (đã có migration `20260901134750`): chỉ cần đẩy migration karaoke `20261219120000`. Cần [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) và mật khẩu database:

     ```bash
     npx supabase login
     ```

     ```bash
     npx supabase link --project-ref pjlevqzdytmiuzjllxcp
     ```

     ```bash
     npx supabase migration list
     ```

     Ở bước này, `20260901134750` phải có ở cả cột Local và Remote. Nếu Remote ghi phiên bản khác, dừng lại và đối chiếu lịch sử trước khi đẩy.

     `--dry-run` chỉ liệt kê migration sẽ được đẩy, chưa thay đổi gì:

     ```bash
     npx supabase db push --dry-run
     ```

     ```bash
     npx supabase db push
     ```

   - Link YouTube lưu trước migration (playlist, trang tìm kiếm…) được giữ nguyên; bài đó chỉ chưa hát được cho tới khi admin thay bằng link video. Liệt kê các bài cần sửa, và khi đã sửa hết thì bật kiểm tra cho cả dữ liệu cũ:

     ```sql
     select id, title, youtube_url from public.songs where youtube_url is not null and youtube_video_id is null;
     alter table public.songs validate constraint songs_youtube_url_is_video_check;
     ```
2. **Authentication → Sign In / Providers → Anonymous sign-ins: bật** để khách quét QR vào phòng mà không cần tài khoản.
3. **Realtime**: migration đã thêm `queue_items`, `rooms`, `room_members` vào publication `supabase_realtime` và tạo policy cho kênh broadcast riêng tư `room:{id}`. Trong *Realtime Settings*, tắt "Allow public access" để chỉ kênh private hoạt động.
4. Storage: migration tạo bucket riêng tư `recordings` (tối đa 50 MB/file), mỗi người chỉ đọc/ghi thư mục `recordings/{user_id}/`.
5. Auth URL configuration: đặt Site URL là origin của web đã deploy (link xác nhận email mở trên web).

## Thêm bài karaoke (admin)

Một bài hát được hát khi có link YouTube:

1. Admin → Songs → tạo/sửa bài.
2. Bấm *Search YouTube for a karaoke version*, chọn video cho phép nhúng, dán link (mọi dạng link YouTube đều được, server lưu dạng chuẩn).
3. Bấm *Find on LRCLIB* để lấy lời đồng bộ (hoặc dán LRC), lưu, rồi mở trang Sing để chỉnh *Offset* cho khớp phần intro của video karaoke.

Seed SQL mẫu (`supabase/seed.sql`) chưa có link YouTube: cần admin gắn video cho từng bài. Dữ liệu demo đã có sẵn 8 bài.

## Chấm điểm hoạt động thế nào

Âm thanh trong iframe YouTube không đọc được, nên Melodix chỉ nghe **giọng qua mic** (nên dùng tai nghe) và không so với giai điệu gốc. Điểm 0–100 gồm:

- **Độ phủ** (45%): tỷ lệ dòng lời có tiếng hát đúng khung thời gian.
- **Ổn định cao độ** (30%): độ lệch cao độ khi giữ nốt (vibrato nhẹ không bị trừ).
- **Đúng nhịp** (25%): thời điểm vào hát so với đầu dòng lời.

Bài không có lời đồng bộ thì chấm theo độ ổn định và thời lượng hát. Code: `packages/shared/src/voice.ts` (McLeod Pitch Method), có unit test bằng tín hiệu tổng hợp.

## Deploy

- **Web + API**: một project Vercel tại thư mục gốc (`vercel.json`). Không có biến môi trường nào thì bản deploy chạy bằng dữ liệu demo. Để dùng database, đặt `VITE_DATA_SOURCE=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. CSP đã cho phép YouTube player, `Permissions-Policy` cho phép mic.
- **Mobile**: `npx eas-cli@latest build` trong `apps/mobile` (bundle id `com.melodix.karaoke`).

## Trạng thái và việc tiếp theo

Đã có: monorepo, schema + RLS + RPC phòng hát, API, web đầy đủ (hát solo, phòng hát, danh sách phòng của tôi, màn hình TV, chấm điểm, bản thu, admin lời/video), app mobile (phòng hát, danh sách phòng của tôi, quét QR, tìm bài, thư viện, xem video + lời), chế độ dữ liệu demo cho cả web và mobile.

Chưa có:

- Nối lại database: hiện web và mobile mặc định chạy bằng dữ liệu demo.
- Áp dụng migration karaoke lên project Supabase đang chạy (xem mục Cài đặt Supabase).
- Chấm điểm trên app mobile (cần module audio native như `react-native-audio-api` và development build). Trong lúc chờ, người hát dùng web trên điện thoại (link QR mở web) để chấm điểm.
- Giai điệu tham chiếu (MIDI/pitch track) để chấm đúng nốt.
- Gắn video YouTube + lời cho seed SQL (dữ liệu demo đã có 8 bài).
- Đa ngôn ngữ giao diện (hiện là tiếng Anh).
