# Repository Guidelines

## Project Structure & Module Organization
Myflix is a movie and TV discovery MVP with independently installed frontend and backend packages.
- `frontend/app/`: Next.js App Router pages, shared components in `components/`, global CSS, and language helpers. Routes include search, favorites, requests, free viewing, and `contents/[id]`.
- `backend/src/`: Express API (`index.js`), external integrations (`services.js`), sample data, synchronization, and operational scripts. Backend tests live beside source files.
- `supabase/schema.sql`: database tables, row-level security policies, and seed definitions.
- `docs/` and `README.md`: integration setup and usage instructions. Poster and provider data come from external services; no dedicated asset directory is present.

## Build, Test, and Development Commands
Run commands from the specified package directory; there is no root package script.
- In both `frontend/` and `backend/`, run `npm install` and copy `.env.local.example` to `.env.local` before local setup.
- Frontend: `npm run dev` starts Next.js at `http://localhost:3000`; `npm run build` creates the production build; `npm start` serves that build.
- Backend: `npm run dev` starts the API with Node watch mode at `http://localhost:4000`; `npm start` runs without watching.
- Backend: `node --test src/free-watch.test.js src/watch-providers.test.js src/latest.test.js` runs the existing automated tests.

## Coding Style & Naming Conventions
Follow adjacent JavaScript: two-space indentation, semicolons, single-quoted strings, and ES module imports. Use PascalCase for React component files, camelCase for functions and variables, and descriptive kebab-case for backend modules. Preserve Next.js filenames such as `page.js` and `layout.js`. Styling uses global CSS and Tailwind configuration. No formatter or lint script is configured.

## Testing Guidelines
Use `node:test` and `node:assert/strict`; name backend tests `*.test.js`. Mock external requests and restore changed environment variables. Cover relevant provider mapping, pagination, failure, and regional behavior. No coverage threshold or frontend test framework is configured. For UI changes, run the frontend build and manually verify affected routes and languages.

## Commit & Pull Request Guidelines
Git history is unavailable in this checkout, so existing commit conventions cannot be confirmed. Use concise imperative subjects, for example `Fix regional provider filtering`. Keep changes focused. PRs should explain behavior, link relevant issues, list verification commands and results, and include screenshots for UI changes. Document configuration or schema changes.

## Security & Configuration
Keep `.env.local` and credentials out of commits. Never expose Supabase service-role, TMDB, or Notion secrets through `NEXT_PUBLIC_` variables. Preserve server-side authorization and database RLS. Verify sample-data fallback behavior when changing integrations.
