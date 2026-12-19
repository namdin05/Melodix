# Catalog, search and auth (from the original My Karaoke Library)

> Paths in this document predate the monorepo: `client/` is now `apps/web/`, `server/` is now `apps/api/`.

A dark-first, mobile-friendly karaoke library for finding the right song in seconds. Users discover a shared catalog, build a private shortlist, save their own key and notes, and track singing history. Administrators manage the global catalog and tags.

## Features

- Email/password registration, login, logout and session restoration with Supabase Auth.
- Trusted `user`/`admin` roles resolved by Express from PostgreSQL profiles.
- Accent-insensitive Vietnamese search (`noi nay` → `Nơi Này Có Anh`).
- Partial and typo-tolerant search across title, artist, genre and tags.
- Combined filters, sorting and database-side pagination.
- Personal library, favorite flag, preferred key, notes and atomic Mark as Sung.
- Mobile-first Quick Pick mode that searches only the current user's library.
- Admin dashboard, global song CRUD and tag management.
- Responsive dark UI with loading, error and empty states.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript 7, Tailwind CSS 4, shadcn/Radix UI |
| Routing/data | React Router 7, TanStack Query 5 |
| Backend | Node.js 22+, Express 5, TypeScript, Zod |
| Database/Auth | Supabase Auth and PostgreSQL 17 |
| Search | `unaccent`, `pg_trgm`, normalized fields, GIN trigram indexes |
| Tests | Vitest, Supertest, SQL smoke tests |

All dependency versions are pinned in `package-lock.json`.

## Architecture

```text
                       Supabase Auth
                            │
                      access token
                            ▼
React + TanStack Query ──► Express REST API
                            │
                 verify token + load profile role
                            │
              request-scoped Supabase client + JWT
                            │
                            ▼
                    PostgreSQL + RLS
                    ┌───────┴────────┐
                    │                │
             global catalog     personal rows
             songs/tags         user_songs
```

The browser uses the Supabase publishable key only for Auth. Every protected business request goes through Express. Express forwards the user's own JWT to a request-scoped Supabase client, so PostgreSQL RLS remains the final authorization boundary. The service-role key is not required by the application.

## Project Structure

```text
client/src/
  app/            providers, router and guards
  components/     layout and shadcn-style UI primitives
  features/songs/ domain types, API and song components
  hooks/          reusable React hooks
  lib/            Supabase and centralized API clients
  pages/          user and admin screens

server/src/
  config/         environment, Supabase and logging
  controllers/    HTTP request/response mapping
  middlewares/    auth, role, validation and errors
  repositories/   Supabase table/RPC access
  routes/         REST route declarations
  services/       business rules
  types/          application contracts
  utils/          schemas and shared helpers

api/
  index.ts        Vercel serverless entrypoint for the Express app

supabase/
  migrations/     versioned schema migration
  seed.sql        idempotent sample catalog
  tests/          database search smoke tests
```

## Database Schema

- `profiles`: one trusted application profile per `auth.users` row, including `user/admin` role.
- `songs`: global catalog metadata managed by admins.
- `tags`: normalized global tags.
- `song_tags`: many-to-many global song/tag relation.
- `user_songs`: private ownership row with favorite, preferred key, personal note, singing count and last-sung timestamp.

Deleting a global song cascades to `song_tags` and `user_songs`. The admin confirmation explicitly warns that the song will be removed from every user's library.

## Search Strategy

PostgreSQL owns search, filtering, ranking and pagination; the frontend never downloads the full catalog to filter in JavaScript.

1. A trigger stores lowercase, whitespace-normalized and `unaccent`ed title/artist/tag values.
2. `pg_trgm` supports substring matches and small typos such as `son tug`.
3. GIN trigram indexes cover normalized title, artist and tag fields.
4. B-tree and partial indexes cover filters, foreign keys, favorites and recently-sung sorting.
5. `search_catalog_songs` and `search_library_songs` are parameterized, RLS-aware RPCs that rank exact title, title partial, artist, tag and genre matches in that order.

PostgreSQL Full Text Search is intentionally omitted: the default installation does not add Vietnamese stemming, while trigram matching directly addresses short song titles, accent-free input, partial terms and light typos. The migration fails clearly if `unaccent` or `pg_trgm` cannot be enabled; a reduced-quality silent fallback is not used.

## Authentication and Authorization

- Registration sends only email, password and optional display name.
- A database trigger creates `profiles.role = 'user'`; no client payload can select `admin`.
- Express validates the Bearer token with Supabase Auth and then loads the trusted profile.
- `requireRole('admin')` protects every global write endpoint.
- User IDs are always taken from `req.auth.user.id`, never from request bodies.
- RLS restricts `user_songs` to `(select auth.uid()) = user_id` for select/insert/update/delete.
- Column grants prevent direct changes to roles and singing counters.
- `mark_library_song_as_sung(songId)` increments only the caller's row atomically.

### Creating the First Admin

There is no public admin registration endpoint.

1. Register the account normally in the application.
2. Find its profile ID through a trusted Supabase operation.
3. Promote exactly that ID using MCP or another controlled database session:

```sql
update public.profiles
set role = 'admin'
where id = '<verified-auth-user-uuid>';
```

Log out and back in so the application reloads the profile. Never infer admin status from an email string.

## API Endpoints

All endpoints except health require `Authorization: Bearer <access_token>`.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | `/api/health` | Public |
| GET | `/api/me` | User/Admin |
| GET | `/api/songs`, `/api/songs/:id`, `/api/tags` | User/Admin |
| GET | `/api/library` | Own rows |
| POST/PATCH/DELETE | `/api/library/:songId` | Own rows |
| POST | `/api/library/:songId/sung` | Own row, atomic |
| GET | `/api/admin/dashboard` | Admin |
| POST/PATCH/DELETE | `/api/admin/songs...` | Admin |
| POST/PATCH/DELETE | `/api/admin/tags...` | Admin |

Search endpoints accept `q`, `genre`, `language`, `difficulty`, `tags`, `sort`, `page` and `limit`. Library search also accepts `key` and `favorite`.

Successful collections use `{ data, meta: { page, limit, total, totalPages } }`. Errors use `{ error: { code, message, details? } }`.

## Environment Variables

Copy the example files and replace placeholders:

```powershell
Copy-Item client/.env.example client/.env
Copy-Item server/.env.example server/.env
```

Client:

- `VITE_API_URL`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Server:

- `PORT`
- `CLIENT_ORIGIN`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

Never add `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, `sb_secret_...`, a database password or a Vercel token to frontend variables or Git. This application intentionally needs none of them. Local `.env` files and Vercel's `.vercel/` metadata are ignored by Git.

## Installation and Development

Requirements: Node.js 22+ and npm 10+.

```powershell
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:4000/api`
- Health: `http://localhost:4000/api/health`

Quality gates:

```powershell
npm run typecheck
npm test
npm run build
```

## Supabase Setup

The connected project already has migration `20260901134750_create_karaoke_library_auth_rbac` and the sample seed applied. For another project, apply the migration in `supabase/migrations`, then run `supabase/seed.sql`. Configure the project's Auth Site URL and allowed redirect URLs for the frontend origin before deployment.

The seed contains 27 Vietnamese and English songs, 11 tags and 64 song-tag relationships designed to exercise accents, duplicates and fuzzy matching.

## Vercel Deployment

The repository is configured as one Vercel project: Vite builds to `client/dist`, `api/index.ts` exports Express as a Node.js Function, and `/api/*` stays on the same origin as the SPA. No separate backend deployment or public service-role key is needed.

1. Import the GitHub repository in Vercel and leave the Root Directory at the repository root.
2. Vercel reads `vercel.json`; do not override its build command or output directory in the dashboard.
3. Add the following variables for Production and Preview:

| Variable | Value class | Vercel visibility |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL | Config |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Modern `sb_publishable_...` key | Secret |
| `SUPABASE_URL` | Same Supabase project URL | Config |
| `SUPABASE_PUBLISHABLE_KEY` | Same modern publishable key | Secret |

`VITE_API_URL` is intentionally omitted in Vercel so the frontend uses same-origin `/api`. `PORT` and `CLIENT_ORIGIN` are local-server settings and are not required by the Function.

The `VITE_` publishable key is embedded in the browser bundle by design; marking it Secret only protects its value in the Vercel dashboard and build logs. Actual data security comes from user JWTs, Express authorization and PostgreSQL RLS. Never substitute a Supabase secret/service-role key.

4. Deploy and verify `https://<deployment>/api/health`, then register or sign in through the deployed site.
5. In Supabase Auth URL Configuration, set the production Site URL and add only the Vercel production/preview origins you intend to use.

Every push to `main` creates a production deployment after the Git integration is connected. Pull requests use Preview variables; protect preview deployments with Vercel Authentication when the account plan supports it.

## User Flow

Register → sign in → discover songs → search `son tung` → add a song → edit personal key/note → open Quick Pick → search `noi nay` → Mark as Sung → sign out.

## Admin Flow

Sign in as a promoted admin → Admin Dashboard → create/edit a song → verify it in Discover → delete with cascade warning → manage tags.

## Security Considerations

- CORS is restricted to `CLIENT_ORIGIN`; Helmet secures HTTP headers.
- Request bodies, params and queries are validated by Zod.
- Access tokens and passwords are redacted from application logs.
- Repositories use Supabase query builders/RPC parameters rather than concatenated SQL.
- Frontend guards improve UX, while Express authorization and PostgreSQL RLS provide security.
- The narrow mark-sung RPC is the documented `SECURITY DEFINER` exception: it accepts no user ID, requires `auth.uid()`, checks ownership and grants execution only to `authenticated`.
- Vercel serves the SPA with a restrictive CSP, clickjacking protection, MIME sniffing protection, a limited Permissions Policy and no-store API responses.
- The repository ignores all real `.env` files and `.vercel/`; only placeholder `.env.example` files are committed.

## Screenshots

Desktop login:

![Desktop login](docs/screenshots/login-desktop.png)

Mobile login:

![Mobile login](docs/screenshots/login-mobile.png)

## Future Improvements

Supabase Auth already provides the foundation for private libraries. Future additions can include public playlists, Spotify/YouTube import, karaoke history, recommendations, PWA caching and offline song lists without changing the global-catalog/personal-ownership model.
