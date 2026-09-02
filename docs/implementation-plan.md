# My Karaoke Library — Implementation Plan

## 1. Phạm vi và trạng thái ban đầu

### Repository hiện tại

- Repository mới, branch `main`.
- Chưa có client, server, package manifest hay Supabase local config.
- Chỉ có README tối thiểu và hai Supabase Agent Skills trong `.agents/skills`.
- Supabase MCP đã được cấu hình cho project ref `pjlevqzdytmiuzjllxcp` và đã xác thực OAuth.
- Live inspection ngày 01/09/2026: PostgreSQL 17.6, `public` chưa có table, migration history trống và `auth.users` có 0 row.
- `unaccent` và `pg_trgm` có sẵn nhưng chưa enable. Security/performance advisors không có finding trước migration.

### Mục tiêu MVP

Một ứng dụng cá nhân, dark-first, mobile-friendly để quản lý thư viện karaoke. Luồng dữ liệu duy nhất cho nghiệp vụ là:

```text
React + Supabase Auth
          ↓ Bearer access token
Express REST API
          ↓ verify token + resolve trusted profile role
Request-scoped Supabase client
          ↓ authenticated JWT + RLS
Supabase PostgreSQL
```

Frontend chỉ dùng publishable key cho Auth. Mọi protected business operation đi qua Express; không có Supabase secret trong client.

## 2. Quyết định kiến trúc

### Monorepo đơn giản

- npm workspaces ở root với `client` và `server`.
- Không dùng microservice, message broker, Redux hoặc ORM.
- Backend verify token bằng Supabase Auth và tạo request-scoped Supabase client mang chính Bearer token của user, để RLS vẫn thực thi.
- Secret/service-role key chỉ dành cho maintenance thực sự cần quyền hệ thống; không dùng làm mặc định cho business repositories.
- Zod dùng chung tư duy schema validation ở hai phía; backend luôn là nguồn xác thực cuối cùng.
- Node.js 22+ để phù hợp vòng đời hiện tại của Supabase JS.

### Backend layers

```text
route
  → validation middleware
  → controller (HTTP mapping)
  → service (business rules)
  → repository (Supabase queries/RPC)
  → PostgreSQL
```

- Route chỉ khai báo URL, middleware và controller.
- Controller không chứa SQL/query details.
- Service xử lý not-found, tag synchronization và business actions.
- Repository là nơi duy nhất biết Supabase table/RPC names.
- Global error middleware chuẩn hóa mọi lỗi thành `{ error: { code, message, details? } }`.
- `requireAuth` extract Bearer token, gọi `auth.getUser(token)`/verified claims, load chính profile của user và attach typed `req.user`.
- `requireRole('admin')` chỉ đọc `req.user.role` đã lấy từ database; không đọc role từ request, URL, localStorage hay user metadata.

### ID và pagination

- Dùng `bigint generated always as identity` cho `songs` và `tags`: đơn giản, index locality tốt, đủ cho một database duy nhất.
- REST serialize ID thành string nếu cần để tránh giới hạn integer của JavaScript; backend validate numeric positive ID.
- API MVP dùng `page`/`limit` và `OFFSET` vì acceptance contract yêu cầu tổng số trang và dữ liệu cá nhân nhỏ. Giới hạn `limit <= 100`. Nếu dataset tăng lớn, API có thể thêm cursor pagination mà không đổi schema.

## 3. Database schema

### `public.profiles`

- `id uuid primary key references auth.users(id) on delete cascade`.
- `email text not null unique`, `display_name text`, `role text not null default 'user'` với check `user/admin`.
- Auth trigger tạo profile, luôn hardcode/default role `user`; chỉ lấy `display_name` từ user-editable metadata.
- User đọc profile của chính mình và chỉ được update column `display_name`; không có quyền update `role` hoặc `email`.
- Admin đầu tiên được bootstrap bằng trusted MCP/database operation sau khi user đăng ký bình thường.

### `public.songs` — global catalog

| Column | Type | Quy tắc |
| --- | --- | --- |
| `id` | `bigint identity` | Primary key |
| `title` | `text` | Required, trim, 1–200 ký tự |
| `normalized_title` | `text` | Trigger-maintained, lowercase + unaccent + whitespace normalization |
| `artist` | `text` | Required, trim, 1–200 ký tự |
| `normalized_artist` | `text` | Trigger-maintained |
| `genre` | `text` | Nullable, allow-list MVP |
| `language` | `text` | Nullable, allow-list MVP |
| `default_key` | `text` | Nullable, `Original/Male/Female/-1/-2/+1/+2` |
| `difficulty` | `text` | Nullable, `easy/medium/hard` |
| `youtube_url` | `text` | Nullable; URL validation đầy đủ ở backend, DB yêu cầu `http(s)` |
| `created_by` | `uuid` | Nullable FK profile; audit admin tạo bài |
| `updated_by` | `uuid` | Nullable FK profile; audit admin sửa bài |
| `created_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Trigger-maintained |

Không tạo unique constraint trên `(title, artist)` vì cùng một bài có thể tồn tại dưới nhiều version/arrangement. Backend có thể cảnh báo duplicate nhưng không cấm.

### `public.tags`

- `id bigint identity primary key`
- `name text not null`
- `normalized_name text not null unique`
- `created_at timestamptz not null default now()`

Unique trên `normalized_name` làm cho `Dễ hát` và `De hat` là cùng một tag về mặt lookup.

### `public.song_tags`

- Composite primary key `(song_id, tag_id)`.
- Hai foreign key `on delete cascade`.
- Primary key đã index `song_id`; thêm index bắt đầu bằng `tag_id` để lookup ngược và cascade nhanh.

### `public.user_songs` — personal library

| Column | Type | Quy tắc |
| --- | --- | --- |
| `id` | `bigint identity` | Primary key |
| `user_id` | `uuid` | FK `profiles(id)`/Auth ownership |
| `song_id` | `bigint` | FK `songs(id) on delete cascade` |
| `favorite` | `boolean` | Personal, default `false` |
| `preferred_key` | `text` | Personal tone/key |
| `personal_note` | `text` | Personal note |
| `times_sung` | `integer` | Personal counter, non-negative |
| `last_sung_at` | `timestamptz` | Personal timestamp |
| `added_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Trigger-maintained |

Unique `(user_id, song_id)` ngăn duplicate. Global song delete dùng `on delete cascade`, vì MVP ưu tiên catalog nhất quán; Admin UI phải cảnh báo việc xóa khỏi mọi personal library.

### Security

- Enable RLS trên `profiles`, `songs`, `tags`, `song_tags`, `user_songs`.
- `anon`: không có table/function access.
- `authenticated`: read catalog; CRUD own `user_songs`; read/update own profile với column-level grant chỉ cho `display_name`.
- Catalog writes chỉ qua admin policies kiểm tra `profiles.role = 'admin'` bằng trusted row, không dùng `user_metadata`.
- `user_songs` policies dùng `(select auth.uid()) = user_id`; UPDATE có cả `using` và `with check`.
- User không có column privilege để set `times_sung`; public RPC chuyên biệt tăng counter atomically và luôn check `auth.uid()`.
- Auth profile trigger là trường hợp `security definer` bắt buộc: fixed empty `search_path`, nằm trong non-exposed `private` schema và bị revoke execute khỏi public roles.
- Search functions dùng `security invoker`; request JWT và RLS vẫn được giữ xuyên suốt Express → Supabase.

## 4. Advanced Search Strategy

### Lựa chọn

Dùng:

1. Extension `unaccent` để bỏ dấu tiếng Việt.
2. Extension `pg_trgm` để hỗ trợ substring index và typo nhẹ.
3. Stored normalized columns cho title/artist và normalized tag name.
4. GIN trigram indexes trên `normalized_title`, `normalized_artist`, `tags.normalized_name`.
5. Một parameterized SQL RPC `search_songs(...)` để search, filter, rank, paginate và trả `total_count` trong một round trip.

Không dùng PostgreSQL Full Text Search trong MVP. PostgreSQL không có Vietnamese stemming dictionary mặc định; cấu hình `simple` vẫn dùng được nhưng không cải thiện đáng kể so với trigram cho tên bài hát ngắn, trong khi làm ranking tags (many-to-many) phức tạp hơn. Trigram phù hợp trực tiếp với partial text và typo — hai yêu cầu quan trọng nhất.

### Normalization

Database function `normalize_search_text(text)` thực hiện:

```text
trim → lowercase → unaccent → collapse whitespace
```

Trigger cập nhật normalized fields khi insert/update. Frontend có thể trim cho UX nhưng database/backend vẫn là search source of truth.

Ví dụ:

```text
Nơi   Này Có Anh  →  noi nay co anh
Sơn Tùng M-TP      →  son tung m-tp
```

### Candidate matching

Một row được chọn nếu query normalized:

- là substring của title/artist/tag/genre; hoặc
- trigram-similar với title/artist/tag.

Filters được AND với search: genre, language, difficulty, key, favorite và tất cả tags được yêu cầu đều phải tồn tại.

### Ranking

Thứ tự điểm:

```text
title exact
> title prefix
> title substring/fuzzy
> artist exact/prefix/substring/fuzzy
> tag exact/substring/fuzzy
> genre exact/substring
```

Similarity score được dùng bên trong từng nhóm. Khi có query, relevance là sort chính; lựa chọn sort của người dùng là tie-breaker. Khi query rỗng, sort hoạt động độc lập.

### Indexes

- GIN `gin_trgm_ops`: title, artist, tag normalized fields.
- B-tree: genre, language, difficulty, key, created time, times sung.
- Partial indexes: favorite rows và non-null `last_sung_at`.
- Foreign-key indexes cho `song_tags`.

Fallback nếu `unaccent` hoặc `pg_trgm` không thể enable:

- Migration phải dừng rõ ràng; không âm thầm hạ chất lượng search.
- Phương án fallback có kiểm soát là trigger normalization bằng `translate()` cho bộ ký tự tiếng Việt và B-tree/pattern operations, nhưng chỉ áp dụng bằng migration riêng sau khi xác nhận extension thực sự không có. Supabase hosted hiện liệt kê cả hai extension là supported nên không cần thêm complexity này trước.

## 5. REST API

Base URL: `/api`.

| Method | Endpoint | Mục đích |
| --- | --- | --- |
| `GET` | `/health` | Health check |
| `GET` | `/me` | Trusted current profile |
| `GET` | `/songs` | Search/filter/sort/paginate |
| `GET` | `/songs/:id` | Song detail + tags |
| `GET` | `/library` | Search/filter/sort own library |
| `POST` | `/library/:songId` | Add global song to own library |
| `PATCH` | `/library/:songId` | Update favorite/key/note only |
| `DELETE` | `/library/:songId` | Remove own library row |
| `POST` | `/library/:songId/sung` | Atomic personal sung counter |
| `POST` | `/admin/songs` | Admin create global song |
| `PATCH` | `/admin/songs/:id` | Admin update global metadata |
| `DELETE` | `/admin/songs/:id` | Admin delete + cascade libraries |
| `GET/POST/PATCH/DELETE` | `/admin/tags...` | Admin tag management |
| `GET` | `/admin/dashboard` | Song/tag/recent counts |

### `GET /api/songs` query

```text
q
genre (repeatable or comma-separated)
language
difficulty
tags
sort = recently_added | name_asc | artist_asc
page = 1..
limit = 1..100
```

`GET /api/library` bổ sung `favorite`, `key`, `most_sung`, `recently_sung`, `favorites_first`; tất cả query luôn scope bằng authenticated user ở database/backend.

### Success envelope

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

Single-resource endpoints trả `{ "data": { ... } }`. Delete trả HTTP `204`.

### Error envelope

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "details": []
  }
}
```

Codes chính: `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `SONG_NOT_FOUND`, `SONG_ALREADY_IN_LIBRARY`, `TAG_NOT_FOUND`, `DATABASE_ERROR`, `INTERNAL_ERROR`.

### Validation

- Body/query/params đều qua Zod.
- Required string trim và length bounds.
- Enum allow-list ở backend khớp DB check constraints.
- URL parse bằng `URL`, chỉ `http:`/`https:`; YouTube host validation có thể bật nếu product quyết định chỉ nhận YouTube.
- `page`, `limit`, `times_sung`, ID được coerce có kiểm soát và bound.
- Query builder/RPC parameters, không string concatenation SQL.

## 6. Project structure mục tiêu

```text
my-karaoke-library/
├── client/
│   ├── src/
│   │   ├── app/                 # router, query client, providers
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   └── ui/              # shadcn components
│   │   ├── features/
│   │   │   └── songs/
│   │   │       ├── components/
│   │   │       ├── hooks/
│   │   │       ├── schemas/
│   │   │       └── types/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── pages/
│   │   ├── services/
│   │   └── types/
│   └── ...
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middlewares/
│   │   ├── repositories/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── app.ts
│   │   └── index.ts
│   └── ...
├── supabase/
│   ├── migrations/
│   ├── tests/
│   └── seed.sql
├── docs/
│   └── implementation-plan.md
├── package.json
├── README.md
└── .gitignore
```

## 7. Frontend plan

### Routes

- `/`: dashboard.
- `/songs`: full library, URL-backed filters/sort/page.
- `/songs/new`: create form.
- `/songs/:id`: detail.
- `/songs/:id/edit`: edit form.
- `/quick-pick`: mobile-first fast search.

### Search UX

- Một controlled input, debounce 300 ms.
- URL query state để back/forward/share hoạt động.
- TanStack Query key chứa toàn bộ search/filter/sort/page state.
- `placeholderData` chỉ giữ layout; UI đánh dấu fetching và không render response không khớp query key.
- AbortSignal từ TanStack Query truyền vào fetch để hủy request cũ.
- Clear button, `/` shortcut focus search, `Escape` clear, proper labels.

### UI system

- Dark-first near-black background, dark gray surfaces, electric blue accent.
- shadcn/ui cho Form, Input, Select, Badge, DropdownMenu, AlertDialog, Sheet, Skeleton, Toast.
- Desktop sidebar; mobile bottom navigation với Quick Pick ở vị trí nổi bật.
- Song card có action “Mark as Sung” và overflow menu View/Edit/Delete.

## 8. Implementation phases

### Phase 1 — Analysis & Architecture

- [x] Inspect repository.
- [x] Xác nhận MCP configuration/project ref.
- [x] Thiết kế architecture, schema, search, API và folder structure.
- [x] Ghi plan này.
- [x] Inspect live database: empty public schema, empty migration history, zero Auth users, PostgreSQL 17.6.

### Phase 2 — Database

- [x] Tạo local migration scaffold bằng Supabase CLI.
- [x] Tạo local seed idempotent gồm 27 global songs và smoke tests cho catalog search.
- [x] Đối chiếu migration với live schema: chưa có remote data cần migrate.
- [x] Apply migration bằng Supabase MCP (`create_karaoke_library_auth_rbac`, remote version `20260901134750`).
- [x] Apply seed Vietnamese/English songs và many-to-many tags bằng Supabase MCP.
- [x] Verify profiles/user_songs, constraints, triggers, indexes, RLS, grants và RPC signatures.
- [x] Chạy smoke tests cho accent/case/partial/fuzzy/multi-field/filter/sort/pagination.
- [x] Chạy Supabase database advisors; không có lỗi RLS/privilege cần sửa. Ghi nhận một security warning có chủ đích cho RPC mark-sung và các unused-index info dự kiến trên database mới.

### Phase 3 — Backend

- [x] Scaffold Express TypeScript, npm workspace và Zod env validation.
- [x] Implement layered routes/controllers/services/repositories cho catalog, library, admin và tags.
- [x] Implement `requireAuth`, `requireRole`, typed request user, request-scoped Supabase client, REST contracts và global errors.
- [x] Verify typecheck/build và HTTP tests cho health, 401, 403, validation.

### Phase 4 — Frontend Foundation

- [x] Scaffold Vite React TypeScript, Tailwind 4 và shadcn/Radix UI primitives.
- [x] Router, QueryClient, AuthProvider/session restore, protected/admin routes, app shell và responsive navigation.

### Phase 5 — CRUD

- [x] Admin catalog CRUD/tag management và USER add/remove/personal metadata với confirmation AlertDialog/toasts.

### Phase 6 — Search & Filter

- [x] Debounced 300 ms server search, combined filters, sorting, pagination, abort signal và query-key isolation.

### Phase 7 — Quick Pick

- [x] Search chỉ personal library, one-tap filters, mobile cards và personal Mark as Sung.

### Phase 8 — Polish

- [x] Skeleton/error/empty states, keyboard labels/focus, responsive QA desktop/mobile, README và screenshots.

## 9. Database verification checklist

Sau khi apply migration/seed bằng MCP:

1. Confirm Postgres version và `unaccent`/`pg_trgm` enabled.
2. Inspect `profiles`, `songs`, `tags`, `song_tags`, `user_songs`, constraints và foreign keys.
3. Inspect RLS/grants: anon denied, authenticated catalog read, admin catalog write, own-library isolation.
4. Confirm all expected GIN/B-tree/partial indexes.
5. Confirm triggers normalize Vietnamese và maintain `updated_at`.
6. Run searches:
   - `noi nay` → `Nơi Này Có Anh`.
   - `son tung` → các bài của `Sơn Tùng M-TP`.
   - `son tug` → fuzzy match Sơn Tùng.
   - `tuong lai` → partial match.
   - tag `song ca` → tag match.
7. Combine catalog query + genre + difficulty; library query + favorite/key.
8. Với hai Auth test users, verify cross-user denial và atomic personal mark-sung.
9. Run advisors and save/fix actionable findings.

Kết quả Phase 2 ngày 2026-09-01: các mục 1–7 và 9 đã pass trên project thật. Mục 8 cần hai Auth users thực và được giữ làm integration gate của Phase 3; database-level ownership checks, RLS predicates và column grants đã được inspect trực tiếp.

## 10. Rủi ro và quyết định hoãn

- Auth dùng email/password ở frontend với publishable key; Express là business API trust boundary và không đưa secret vào client bundle.
- Offset pagination phù hợp personal dataset; cursor pagination hoãn đến khi volume chứng minh cần thiết.
- Không thêm FTS/vector search/Redis. Trigram indexes đủ cho dữ liệu và UX hiện tại.
- Genre/language/key là allow-list MVP; nếu cần user-defined values, chuyển thành lookup tables bằng migration riêng.
- Không lưu role trong user-editable metadata và không tạo public admin-registration path.
- `public.mark_library_song_as_sung` là ngoại lệ `SECURITY DEFINER` có chủ đích: function không nhận `user_id`, bắt buộc `auth.uid()`, chỉ update row `user_songs` thuộc chính người gọi, có fixed empty `search_path`, và `EXECUTE` chỉ cấp cho `authenticated`. Thiết kế này giữ phép tăng counter atomic mà không cấp quyền update trực tiếp `times_sung`; Security Advisor warning `0029` được theo dõi như một accepted, documented exception.
- Performance Advisor báo các index mới là unused; đây là trạng thái dự kiến ngay sau migration/seed trên dataset 27 bài, không phải lý do xóa search/FK indexes trước khi có workload thực.

## 11. Authentication & RBAC Phase

### Auth lifecycle

1. Frontend `signUp` email/password, optional `display_name` metadata; database trigger tạo profile role `user`.
2. Frontend `signInWithPassword` nhận session và access token.
3. Central API client lấy token hiện tại cho mỗi request và gửi Bearer header; token không nằm trong URL/log.
4. Express `requireAuth` verify token với Supabase Auth, tạo request-scoped client và load own profile.
5. `requireRole('admin')` chạy trước admin controllers; RLS lặp lại kiểm tra role ở database.
6. Logout gọi Supabase `signOut`, clear auth state, remove/invalidate protected TanStack Query caches và redirect `/login` sau khi session state đã đổi.

### Frontend route model

- Public: `/login`, `/register`.
- USER protected: `/`, `/songs`, `/library`, `/quick-pick`, `/profile`.
- ADMIN: `/admin`, `/admin/songs`, `/admin/songs/new`, `/admin/songs/:id/edit`, `/admin/tags`.
- Route guards chỉ là UX; API middleware + RLS mới là security boundary.

### Query/cache model

- `['me']`, `['songs', filters]`, `['song', id]`, `['library', filters]`, `['admin', ...]`.
- Add/remove library invalidate `songs` và `library`; sung/personal update invalidate `library`; admin writes invalidate catalog/admin/dashboard.

### Verification gates

- Phase B: schema, RLS definitions, grants, trigger default role, indexes, search and advisors.
- Phase C/D: 401 invalid/missing token; USER 403 admin writes; ADMIN success.
- Phase F/I: User A row không visible/update/delete bởi User B; duplicate add bị reject; count chỉ tăng qua RPC.
- Không chuyển sang phase tiếp theo khi gate hiện tại chưa pass.
