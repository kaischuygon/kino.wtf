# Staging

Changes land on a staging environment before they reach players. Staging is a separate, free Supabase project with its own small game catalog, plus Vercel preview deployments pointed at it. No player data is ever copied there.

```mermaid
flowchart LR
  F["feature branch"] -- "PR (CI)" --> D["dev"]
  D -- "Supabase Deploy" --> S[("kino-staging<br/>Supabase")]
  D -- "Vercel preview" --> SP["staging site"]
  D -- "PR dev → main (CI)" --> M["main"]
  M -- "Supabase Deploy<br/>(approval)" --> P[("production<br/>Supabase")]
  M -- "Vercel production" --> PP["kino.wtf"]
```

## Promotion flow

1. Open feature PRs against `dev`. CI (lint, tests, build) runs on every PR.
2. Merging into `dev` runs **Supabase Deploy** against staging: pending migrations are applied with `supabase db push`, then the `tmdb-search` Edge Function and its secret are deployed. Vercel builds a preview of `dev` against the staging project.
3. Check the change on the staging site.
4. Open a PR from `dev` to `main`. Merging it runs **Supabase Deploy** against production (after approval, if the environment requires it) and Vercel deploys the site.

Deploys only run when `supabase/migrations/**` or `supabase/functions/**` change. Run **Actions → Supabase Deploy → Run workflow** to redeploy, or tick **dry_run** to list pending migrations without applying them. Production only deploys from `main`.

## What staging contains

- **Schema:** every migration in `supabase/migrations`, replayed in order. `supabase/tests/migrations-replay.test.ts` checks the whole chain on an empty database, so a new project always builds.
- **Catalog:** the migrations seed the early classic-mode catalog. **Staging Catalog** (weekly, or on demand) tops each mode up to about a week of daily games and two weekly games, generated fresh from TMDb, so nothing is copied from production.
- **Releases:** pg_cron releases games on the same schedule as production. If staging runs out of games it simply pauses, like production would.
- **Players:** only test accounts you create on staging.

## One-time setup

### 1. Supabase project

1. Create a new project (for example `kino-staging`) on the free tier, in the same region as production. Save the database password.
2. **Authentication → URL Configuration:** set Site URL to the staging site, and add redirect URLs for previews and local dev, e.g. `https://*-<vercel-team>.vercel.app/**` and `http://localhost:5173/**` (Vite's default dev port).
3. Copy the confirmation email template from [SUPABASE.md](SUPABASE.md#confirmation-email-template). Discord OAuth needs its own Discord application (redirect URL `https://<staging-ref>.supabase.co/auth/v1/callback`); skip it if email sign-in is enough for testing.
4. Note the project ref, the anon key, the service role key, and the **session pooler** connection string (Connect → Session pooler). Percent-encode the password in the connection string.

### 2. GitHub

Create two environments under **Settings → Environments** (separate from Vercel's `Preview`/`Production`):

| Environment           | Secrets                                                                                                | Protection                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| `supabase-staging`    | `SUPABASE_PROJECT_REF`, `SUPABASE_DB_URL`, `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_SERVICE_ROLE_KEY` | none                                                           |
| `supabase-production` | `SUPABASE_PROJECT_REF`, `SUPABASE_DB_URL` (production)                                                 | deployment branch `main` only; required reviewer (recommended) |

Add a repository secret `SUPABASE_ACCESS_TOKEN` (Supabase → Account → Access Tokens). `TMDB_API_TOKEN` already exists. The staging catalog job uses `STAGING_`-prefixed names on purpose: if they are missing it fails, instead of falling back to the production `SUPABASE_URL` secret. It also refuses to run if the staging URL equals the production one.

Then create the branch:

```sh
git switch -c dev origin/main
```

```sh
git push -u origin dev
```

### 3. Vercel

Under **Settings → Environment Variables**, scope these to **Preview** (all preview branches, including `dev`):

- `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`: staging URL and anon key
- `VITE_APP_ENV=staging`: shows a "staging" banner in the footer
- `VITE_AUTH_REDIRECT_URL`: leave empty so auth links return to the preview's own URL

Production variables stay as they are.

### 4. First deploy

1. Run **Supabase Deploy** from `dev` with target `staging`. On a new project this applies every migration.
2. Run **Staging Catalog** to add games for the new modes.
3. Before the first production deploy, run **Supabase Deploy** from `main` with target `production` and **dry_run** ticked. The list should contain only migrations that production has not applied yet. If it lists older migrations, production was partly migrated by hand in the SQL editor: mark those as applied with `supabase migration repair --status applied <version> --remote=<db-url>` before deploying.
