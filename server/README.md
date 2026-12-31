# mrama-admin-server

Backend for `/admin` login on the Mrama Institute site. Express + TypeScript,
one `users` table in Postgres, JWT sessions. No public signup — accounts are
created locally with a script.

## 1. Create the Supabase project

1. https://supabase.com → New project.
2. Project Settings → Database → Connection string → copy the "URI" (this is
   `DATABASE_URL`, includes your database password).
3. SQL Editor → paste the contents of `migrations/001_create_users.sql` → run.
   This creates the `users` table (and enables `pgcrypto` for UUID
   generation, which Supabase usually already has).

## 2. Local setup

```bash
cd server
npm install
cp .env.example .env
# fill in DATABASE_URL and JWT_SECRET (generate with: openssl rand -hex 32)
```

Create your first account:

```bash
npm run create-user
```

Run the server:

```bash
npm run dev
```

## 3. Deploy to Render

1. https://render.com → New → Web Service → connect this GitHub repo.
2. **Root Directory**: `server`
3. **Build Command**: `npm install && npm run build`
4. **Start Command**: `npm start`
5. Environment → add `DATABASE_URL`, `JWT_SECRET`, `ALLOWED_ORIGINS` (comma-
   separated list of frontend origins allowed to call this API, e.g.
   `https://mrama.org`).
6. Deploy. Render gives you a URL like `https://mrama-admin-server.onrender.com`
   — this is `VITE_API_BASE_URL` for the frontend (set as a GitHub Actions
   repo secret, see the root README).

To add another admin later, run `npm run create-user` locally again (pointed
at the production `DATABASE_URL` via `.env`) — no redeploy needed.

## Compare the database with the repo

Publishing from `/admin` regenerates the whole `src/data/<type>.ts` file from
the database, so anything that exists only in the repo would be lost. Check
first with this read-only script (run locally, from an up-to-date checkout of
`main`):

```bash
cd server
npm run diff-content
```

It needs one environment variable, `DATABASE_URL` (read from `server/.env`),
pointing at the database that holds the `content_*` tables. All queries run in
a `READ ONLY` transaction; nothing is written to the database or to disk.

For news, publications, projects and people it lists slugs under:

- **只在 repo** — missing from the database; publishing would remove it.
- **只在資料庫** — not in the repo, with the row's status. Only `published`
  rows count as a difference; drafts and archived rows are ignored by publishing.
- **兩邊不同** — in both, with each differing field. Also listed when the row is
  not `published`, because publishing would then drop it from the repo.

Entry order is not compared. The exit code is 0 when the comparison finished
(with or without differences) and 1 when it could not run.

Tests for the comparison logic use fixtures only. From the repo root:
`npx vitest run server/scripts`.

## Import the repo content into the database

Makes the `content_*` tables match `src/data/{news,publications,projects,people}.ts`
so the next publish regenerates the same content. Run locally, from an
up-to-date checkout of `main`, with the same `DATABASE_URL` as above:

```bash
cd server
npm run import-content        # dry run: lists every insert/update, writes nothing
npm run import-content:apply  # same as passing --apply: writes
npm run diff-content          # afterwards: should report no differences
```

- Missing slugs are inserted as `published`. Where both sides differ the repo
  wins: only the differing columns are updated, and a draft or archived row
  that the repo still lists becomes `published` again.
- Publishing writes rows newest first, so file order comes from `created_at`.
  New rows get a `created_at` that keeps the repo order; an existing row's
  `created_at` changes only if its order is wrong (shown as 調整順序).
- No row is ever deleted. Published rows that exist only in the database are
  listed as a warning, and `diff-content` keeps reporting them: archive them in
  `/admin` if they should not appear on the site.
- Everything runs in one transaction, so an error leaves the database
  unchanged. Running it again makes no changes.
- The dry run also checks the rows against the tables' `CHECK` constraints. If
  it reports `content_publications_pub_type_check`, the database still has the
  constraint from `004_content.sql`, which lacks `Oral Presentation`; run
  `supabase/migrations/012_publication_type_oral.sql` in the Supabase SQL
  Editor first.

Two fields have no column. `projects.readMoreUrl` is always published as `null`
and `people.avatarInitials` is derived from the name; the script warns when the
repo holds anything else.

## Publish a weekly draft (GitHub Actions)

Publishes one `news_drafts` row without the backend: renders the brief, saves
it to `content_news` and regenerates `src/data/news.ts` in the working tree. It
does not commit, push or open a PR; the workflow does. It does not run
`publish_gate.py` or look at `NEWS_AUTOPUBLISH` either: check both first.

```bash
cd server
npm run publish-news             # reads the database, writes only news.ts
npm run publish-news -- --apply  # also saves content_news and marks the draft
```

Environment variables, all required (`server/.env` is not read):

- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- `NEWS_DRAFT_ID` — the draft's id (`draft_id` output of `generate_news.py`)

Run it on a clean checkout of `main`, because entries are compared with the
`news.ts` found there. Exit code 0 means the file was written. Exit code 1
means a refusal or an error: the file is untouched, and unless a database call
itself failed so is the database. It refuses when:

- an entry in `news.ts` would disappear (run `import-content` first);
- the week already has another published weekly brief;
- the draft is rejected, is not a Markdown weekly brief, or its entry was
  archived in `/admin`.

Running it again is safe. After a failure half way it finishes the job; for a
draft that is already published it only regenerates the file.

## Endpoints

- `POST /api/login` — `{ username, password }` → `{ token }` (401 on bad
  credentials, rate-limited to 5 attempts / 15 min per IP)
- `GET /api/verify` — `Authorization: Bearer <token>` → 200 or 401
- `GET /health` — liveness check
