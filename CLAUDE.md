# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

See `AGENTS.md` for style, testing, commit, and security conventions; `README.md` (Korean) documents API endpoints and integration setup. This file covers commands and architecture only.

## Commands

No root package; run from `backend/` or `frontend/`.

- Backend (`http://localhost:4000`): `npm run dev` (node --watch), `npm start`
- Frontend (`http://localhost:3000`): `npm run dev`, `npm run build`, `npm start`
- All backend tests: `node --test src/free-watch.test.js src/watch-providers.test.js src/latest.test.js`
- Single test file: `node --test src/free-watch.test.js`; by name: `node --test --test-name-pattern="<substr>" src/free-watch.test.js`
- Seed/sync scripts (from `backend/`): `node src/seed.js seed` (load `data.js` samples into Supabase), `node src/seed.js notion` (push Supabase contents to Notion).
- Deploy: pushing to `main` auto-deploys both Vercel projects via the Git integration — `myflix100` (Root Directory `frontend`) and `myflix-api` (Root Directory `backend`); other branches get preview deployments. Env vars live in Vercel, not in local `.env.local` files.
- No lint/format tooling and no frontend tests; verify UI changes with `npm run build` and manual route checks in all four languages.

Stray files at the repo root (`next.js/`, `server,js`, `*.log`, `.playwright-mcp/`) are artifacts, not source.

## Architecture

**Backend** (`backend/src`, ES modules, plain JS). Almost all routes live in `index.js`; `services.js` holds every outbound integration (TMDB, Notion) as functions that return `null` / `{ skipped: true }` when their env vars are missing rather than throwing.

- **Dual data mode:** `supabase` client is created only if `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set. Otherwise every route falls back to the in-memory `memory` store seeded from `data.js`, and `currentUser` returns an always-admin `demo-user`. Any new data route must implement both branches. The backend uses the service-role key for all DB access, so authorization is enforced in Express (`requireUser`, `is_admin` check on `profiles`), not by RLS.
- **Two content ID forms:** DB contents use UUIDs; TMDB-only items use `tmdb-<movie|tv>-<id>` references. `ensureContent` (write paths: like/comment) lazily upserts a TMDB item into `contents`; `findContent` (read/delete paths) resolves without creating.
- **Language:** `language` query param (`ko-KR|en-US|ja-JP|zh-CN`, zod `uiLanguage`). Korean responses use in-process 15-minute caches (`popularCache`, `latestCache`, `genreCache`); non-Korean requests bypass the cache and hit TMDB directly. DB-stored contents are Korean and re-localized on the fly via `localizeContents`.
- **Background job** (only when Supabase is configured, assume a single server instance): `latest-sync.js` upserts the latest 10 movies + 10 TV into `contents` and Notion every 15 min and logs to `integration_logs`. On Vercel (`VERCEL` env set) no timers/listen run: `backend/api/index.js` re-exports the Express app (default export of `index.js`) as the single serverless function, and `GET /api/cron/latest` (Bearer `CRON_SECRET`) runs one sync instead — Vercel Cron per `backend/vercel.json` fires it only once a day, not every 15 min. Integration failures never roll back content saves.
- Admin registration (`POST /api/admin/contents`) saves to DB first, then best-effort Notion sync, recording per-service results in `integration_logs`.

**Frontend** (`frontend/app`, Next.js 14 App Router, JS, Tailwind + `globals.css`). Pages are client components calling the backend directly via `NEXT_PUBLIC_API_URL`; there are no Next API routes. Auth token is kept in `sessionStorage` (`myflix_token`) and sent as a Bearer token; login/signup go through the backend `/api/auth/login` and `/api/auth/signup` (not Supabase client-side; signup creates auto-confirmed non-admin users and requires Supabase mode). List pages keep their state and scroll position across back-navigation via `page-memory.js` (`usePersistedState`, `useScrollRestore` — module-level stores, reset on full reload); use these instead of plain `useState` for state that should survive navigating back. i18n is a custom system: `LanguageProvider` exposes `t(koreanString)` backed by the lookup table in `home-language.mjs`, keyed by the **Korean source string** — new UI text needs an entry there for en/ja/zh or it falls back to Korean. The selected locale is passed to API calls as `?language=`.

**Database:** `supabase/schema.sql` (idempotent; re-run to apply changes) defines `profiles`, `contents` (unique `tmdb_id`), `likes`, `comments`, `content_requests`, `content_events`, `integration_logs`, `community_posts` (community board, kinds `free|request|review|link`), plus RLS policies.

## Testing notes

Backend tests mock `globalThis.fetch` with `t.mock.method` and set/restore `process.env.TMDB_API_KEY` themselves. Note `fetchPopular(type, 'KR', page)` returns `{ items, nextPage }` when a region is given but a bare array otherwise.
