# Changelog

## [Unreleased]

### Added

- **Release Dates** (daily): drag six movies into release order, four tries, with per-slot feedback
- **Actor Challenge** (weekly): name 6 movies a well-known actor was in before 6 misses
- **Movie Challenge** (weekly): name 6 actors in a well-known movie's cast before 6 misses
- `tmdb-search` Supabase Edge Function: live TMDb search for the guess box, never adult titles
- `get_games/fetch_challenges.py` and new modes in `append_catalog.sh`
- Migration `202612110100_add_challenge_and_release_date_modes.sql`: catalog tables, mode checks, release periods and catalog RPC for the new modes
- Challenge URLs are now `/actors/challenge` and `/movies/challenge`
- Home and "More games" cards show the current game's result: a soft green or red card with a check or cross badge when finished, a dashed card with an hourglass badge while in progress
- Game pages: tool buttons on top, with the mode title on its own line below
- Accessibility: named icon buttons and dialogs, keyboard-operable menus (Headless UI) and hint cards, skip link, `main` landmark, one `h1` per page, screen-reader announcements for guesses and reordering, locked hints hidden from assistive tech, a 404 page, and text and link colors that meet WCAG AA contrast in light and dark themes
- Guess box suggestions show only a name and picture; TMDb links appear only after a game ends
- `yarn dev` works again: added `@vitejs/plugin-react`, which TanStack Start's dev mode needs (pages rendered blank without it)
- Dependencies updated, including TypeScript 6.0, Vitest 5, Supabase CLI 3 (`--remote` replaces `--db-url`/`--project-ref`), PGlite 0.6 and theme-change 3
- Staging environment: `Supabase Deploy` workflow (`dev` → staging project, `main` → production), `Staging Catalog` workflow, staging banner in the footer (`VITE_APP_ENV=staging`) and a migration-replay test. See `docs/STAGING.md`

### Changed

- Challenge modes sit under their base mode and share its emoji with a 🎯 badge
- Challenge shares show six squares, one per answer to find, instead of one per guess, followed by the miss count (`5/6, 2 misses`)
- Release Dates shares label the count as tries (`2/4 tries`)
- Challenge guesses picked from search fall back to name matching, so picking a same-named movie or person (a remake, a namesake) counts like typing the name
- The guess box suggests TMDb movies/people instead of the precomputed `guessbox_options` pool, and classic guesses picked from search are matched by TMDb id
- Game persistence, sync and stats moved from `useGame` into a reusable `useGameSession`

## [2.1.0] - 2026-03-22

### Added

- **Database-backed game catalog** — Game data now served from Supabase tables instead of static JSON bundles, enabling dynamic content updates without frontend deployments
- **Public game catalog RPC** — New `get_public_game_catalog()` function provides authenticated/anon clients bounded access to available games with automatic date/week-based index calculation
- **Dynamic game fetching** — Frontend routes (actors, movies, directors) now load game catalogs on demand from the database with loading/error states
- **Automatic URL normalization** — Out-of-range day queries now auto-correct to the latest available game index instead of crashing
- **Buffer-based catalog generation** — Automated `append_catalog.sh` with configurable thresholds (days for actors/movies, weeks for directors) to maintain healthy game buffers
- **GitHub Actions scheduled workflow** — Daily buffer monitoring and auto-healing:
  - Status job alerts when any mode is below threshold (exit code 2)
  - Refill job auto-appends new games to restore buffer, even if status fails
- **Fail-fast policy** — Explicit exit codes and error modes for production observability
- **RLS policies** — Game catalog tables have permissive backend-only access via service_role

### Changed

- Migrated from static JSON imports to dynamic database queries for game data
- Refactored route components (actors, movies, directors) to support async data loading
- Updated deployment pipeline to support scheduled catalog maintenance

### Technical Notes

- Game catalog stored in `actor_games`, `movie_games`, `director_games` tables
- Date-based game indexing: epoch is 2025-12-31
- Buffer thresholds: 14 days (actors/movies), 8 weeks (directors), customizable via env vars
- Requires TMDB_API_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY for catalog generation
- All seeded test data cleared for production readiness
