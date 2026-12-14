import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Runs the catalog history, index-based release and new-modes migrations on
 * an in-memory Postgres (PGlite), with stub player tables that carry the same
 * inline game_mode checks as production. pg_cron is skipped (no PGlite support).
 */
function readMigration(name: string) {
  return readFileSync(fileURLToPath(new URL(`../migrations/${name}`, import.meta.url)), 'utf8');
}

const historyMigration = readMigration('202603220140_add_catalog_immutability_and_history.sql');
const [releaseMigration] = readMigration('202611140100_index_based_game_releases.sql').split(
  '-- 6) Schedule',
);
const newModesMigration = readMigration('202612110100_add_challenge_and_release_date_modes.sql');

const MODES = "('actors', 'movies', 'directors')";

async function createDb() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create table public.actor_games (game_index integer primary key, game_data jsonb not null, answer_title text generated always as (game_data #>> '{answer,title}') stored, created_at timestamptz not null default now());
    create table public.movie_games (game_index integer primary key, game_data jsonb not null, answer_title text generated always as (game_data #>> '{answer,title}') stored, created_at timestamptz not null default now());
    create table public.director_games (game_index integer primary key, game_data jsonb not null, answer_title text generated always as (game_data #>> '{answer,title}') stored, created_at timestamptz not null default now());
    create table public.game_stats (user_id uuid not null, game_mode text not null check (game_mode in ${MODES}), primary key (user_id, game_mode));
    create table public.game_states (user_id uuid not null, game_mode text not null check (game_mode in ${MODES}), primary key (user_id, game_mode));
    create table public.played_games (id bigserial primary key, user_id uuid not null, game_mode text not null check (game_mode in ${MODES}), game_index integer not null);
  `);
  await db.exec(historyMigration);
  await db.exec(releaseMigration);
  await db.exec(newModesMigration);
  return db;
}

async function appendGames(db: PGlite, table: string, from: number, to: number) {
  await db.exec(
    `insert into public.${table} (game_index, game_data) select i, jsonb_build_object('answer', jsonb_build_object('title', 'g' || i)) from generate_series(${from}, ${to}) i`,
  );
}

async function release(db: PGlite, at: string) {
  const { rows } = await db.query<{ released_mode: string; released_index: number }>(
    'select released_mode, released_index from public.release_next_games($1::timestamptz) order by 1',
    [at],
  );
  return rows;
}

describe('challenge and release-date modes', () => {
  let db: PGlite;

  beforeEach(async () => {
    db = await createDb();
  });

  it('releases release dates daily and the challenges weekly', async () => {
    await appendGames(db, 'actor_challenge_games', 0, 4);
    await appendGames(db, 'movie_challenge_games', 0, 4);
    await appendGames(db, 'release_date_games', 0, 4);

    // Monday 2026-12-14 in Denver.
    expect(await release(db, '2026-12-14 09:00-07')).toEqual([
      { released_mode: 'actorChallenge', released_index: 0 },
      { released_mode: 'movieChallenge', released_index: 0 },
      { released_mode: 'releaseDates', released_index: 0 },
    ]);
    expect(await release(db, '2026-12-15 09:00-07')).toEqual([
      { released_mode: 'releaseDates', released_index: 1 },
    ]);
    expect(await release(db, '2026-12-21 09:00-07')).toEqual([
      { released_mode: 'actorChallenge', released_index: 1 },
      { released_mode: 'movieChallenge', released_index: 1 },
      { released_mode: 'releaseDates', released_index: 2 },
    ]);
  });

  it('serves only released games through the public catalog', async () => {
    await appendGames(db, 'release_date_games', 0, 9);
    await release(db, '2026-12-14 09:00-07');

    const { rows } = await db.query<{ count: number; title: string }>(
      "select count(*)::int as count, max(game_data #>> '{answer,title}') as title from public.get_public_game_catalog('releaseDates', 9999)",
    );
    expect(rows[0]).toEqual({ count: 1, title: 'g0' });
  });

  it('accepts the new modes in player tables', async () => {
    await db.exec(`
      insert into public.game_stats values ('00000000-0000-0000-0000-000000000001', 'actorChallenge');
      insert into public.game_states values ('00000000-0000-0000-0000-000000000001', 'releaseDates');
      insert into public.played_games (user_id, game_mode, game_index) values ('00000000-0000-0000-0000-000000000001', 'movieChallenge', 0);
    `);
    await expect(
      db.exec(
        "insert into public.game_stats values ('00000000-0000-0000-0000-000000000001', 'nope')",
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it('keeps the new catalog tables append-only with insert history', async () => {
    await appendGames(db, 'movie_challenge_games', 0, 1);

    await expect(db.exec('delete from public.movie_challenge_games')).rejects.toThrow(
      /append-only/,
    );
    await expect(db.exec('truncate public.movie_challenge_games')).rejects.toThrow(/append-only/);

    const { rows } = await db.query<{ count: number }>(
      "select count(*)::int as count from public.game_catalog_row_history where table_name = 'movie_challenge_games'",
    );
    expect(rows[0].count).toBe(2);
  });

  it('starts each new mode at game #1 even when the classic modes are far along', async () => {
    // Production: the classic modes have been releasing for months.
    for (const table of ['actor_games', 'movie_games', 'director_games']) {
      await appendGames(db, table, 0, 400);
    }
    await db.exec(`
      insert into public.game_releases (game_mode, game_index, released_on)
      select mode, 299, date '2026-12-10'
      from unnest(array['actors', 'movies', 'directors']) as mode
    `);

    // Migration applied, new catalogs still empty: nothing to release yet.
    const beforeSeed = await release(db, '2026-12-11 09:00-07');
    expect(
      beforeSeed.filter((row) => !['actors', 'movies', 'directors'].includes(row.released_mode)),
    ).toEqual([]);

    // Catalogs filled later; the first release of each new mode is index 0 (shown as #1).
    await appendGames(db, 'actor_challenge_games', 0, 3);
    await appendGames(db, 'movie_challenge_games', 0, 3);
    await appendGames(db, 'release_date_games', 0, 3);
    const firstRelease = await release(db, '2026-12-12 09:00-07');
    expect(
      firstRelease.filter((row) => !['actors', 'movies', 'directors'].includes(row.released_mode)),
    ).toEqual([
      { released_mode: 'actorChallenge', released_index: 0 },
      { released_mode: 'movieChallenge', released_index: 0 },
      { released_mode: 'releaseDates', released_index: 0 },
    ]);
    expect(firstRelease.find((row) => row.released_mode === 'actors')?.released_index).toBe(301);
  });

  it('is safe to re-run', async () => {
    await appendGames(db, 'actor_challenge_games', 0, 1);
    await db.exec(newModesMigration);
    expect(await release(db, '2026-12-14 09:00-07')).toEqual([
      { released_mode: 'actorChallenge', released_index: 0 },
    ]);
  });
});
