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

```bash
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
npm run dev            # API :4000 + web :5173
```

Mobile (cần app Expo Go hoặc development build):

```bash
cp apps/mobile/.env.example apps/mobile/.env.local
npm run dev:mobile
```

`EXPO_PUBLIC_WEB_URL` phải là địa chỉ web đã deploy: app gọi `<web>/api` và dùng địa chỉ này làm referrer cho YouTube player.

Kiểm tra chất lượng:

```bash
npm run typecheck && npm test && npm run build
```

Test database (cần một PostgreSQL 16+ trống, không phải project Supabase):

```bash
PGHOST=localhost PGUSER=postgres supabase/tests/run-local.sh
```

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

Seed mẫu chưa có link YouTube: cần admin gắn video cho từng bài.

## Chấm điểm hoạt động thế nào

Âm thanh trong iframe YouTube không đọc được, nên Melodix chỉ nghe **giọng qua mic** (nên dùng tai nghe) và không so với giai điệu gốc. Điểm 0–100 gồm:

- **Độ phủ** (45%): tỷ lệ dòng lời có tiếng hát đúng khung thời gian.
- **Ổn định cao độ** (30%): độ lệch cao độ khi giữ nốt (vibrato nhẹ không bị trừ).
- **Đúng nhịp** (25%): thời điểm vào hát so với đầu dòng lời.

Bài không có lời đồng bộ thì chấm theo độ ổn định và thời lượng hát. Code: `packages/shared/src/voice.ts` (McLeod Pitch Method), có unit test bằng tín hiệu tổng hợp.

## Deploy

- **Web + API**: một project Vercel tại thư mục gốc (`vercel.json`). Biến môi trường: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. CSP đã cho phép YouTube player, `Permissions-Policy` cho phép mic.
- **Mobile**: `npx eas-cli@latest build` trong `apps/mobile` (bundle id `com.melodix.karaoke`).

## Trạng thái và việc tiếp theo

Đã có: monorepo, schema + RLS + RPC phòng hát, API, web đầy đủ (hát solo, phòng hát, màn hình TV, chấm điểm, bản thu, admin lời/video), app mobile (phòng hát, quét QR, tìm bài, thư viện, xem video + lời).

Chưa có:

- Áp dụng migration karaoke lên project Supabase đang chạy (xem mục Cài đặt Supabase).
- Chấm điểm trên app mobile (cần module audio native như `react-native-audio-api` và development build). Trong lúc chờ, người hát dùng web trên điện thoại (link QR mở web) để chấm điểm.
- Giai điệu tham chiếu (MIDI/pitch track) để chấm đúng nốt.
- Gắn video YouTube + lời cho catalog mẫu.
- Đa ngôn ngữ giao diện (hiện là tiếng Anh).
