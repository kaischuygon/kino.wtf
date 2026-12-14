import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

/**
 * A new Supabase project (e.g. staging) is built by replaying every migration
 * in order. This runs the whole chain on an empty PGlite database with small
 * stand-ins for what Supabase provides: the API roles, auth.users/auth.uid()
 * and pg_cron's cron.schedule().
 */
const migrationsDir = fileURLToPath(new URL('../migrations/', import.meta.url));
const migrations = readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.sql'))
  .sort();

const SUPABASE_STUBS = `
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb default '{}'::jsonb,
    created_at timestamptz default now()
  );
  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  create schema cron;
  create table cron.job (jobname text primary key, schedule text, command text);
  create function cron.schedule(p_name text, p_schedule text, p_command text) returns bigint
    language sql as $$
      insert into cron.job values (p_name, p_schedule, p_command)
      on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command;
      select 1::bigint;
    $$;
`;

function forPglite(sql: string) {
  // Extensions are provided by Supabase (pg_cron) or core Postgres (gen_random_uuid).
  return sql.replace(/create extension[^;]*;/gi, '');
}

describe('migration chain', () => {
  it('replays from an empty database, as a new project would', async () => {
    const db = new PGlite();
    await db.exec(SUPABASE_STUBS);

    for (const name of migrations) {
      try {
        await db.exec(forPglite(readFileSync(`${migrationsDir}${name}`, 'utf8')));
      } catch (error) {
        throw new Error(`${name} failed: ${(error as Error).message}`, { cause: error });
      }
    }

    const { rows } = await db.query<{ mode: string; count: number }>(`
      select 'actors' as mode, count(*)::int as count from public.actor_games
      union all select 'releaseDates', count(*)::int from public.release_date_games
    `);
    expect(rows.find((row) => row.mode === 'actors')?.count).toBeGreaterThan(0);
    expect(rows.find((row) => row.mode === 'releaseDates')?.count).toBe(0);

    const jobs = await db.query<{ jobname: string }>('select jobname from cron.job');
    expect(jobs.rows.map((row) => row.jobname)).toContain('release-next-games');
  }, 120_000);
});
