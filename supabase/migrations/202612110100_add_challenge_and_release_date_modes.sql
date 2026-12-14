-- New game modes:
--
--   actorChallenge  (weekly)  name 6 movies the actor has been in
--   movieChallenge  (weekly)  name 6 actors in the movie's cast
--   releaseDates    (daily)   drag movies into release-date order
--
-- Each mode gets its own append-only catalog table, shaped like the existing
-- ones (game_index, game_data, generated answer_title, created_at), and is
-- released by the same index-based release log (public.game_releases).
--
-- Mode names match the frontend route titles (src/routes.tsx).

begin;

-- 1) Catalog tables -----------------------------------------------------------

create table if not exists public.actor_challenge_games (
  game_index integer primary key check (game_index >= 0),
  game_data jsonb not null,
  answer_title text generated always as (game_data #>> '{answer,title}') stored,
  created_at timestamptz not null default now()
);

create table if not exists public.movie_challenge_games (
  game_index integer primary key check (game_index >= 0),
  game_data jsonb not null,
  answer_title text generated always as (game_data #>> '{answer,title}') stored,
  created_at timestamptz not null default now()
);

create table if not exists public.release_date_games (
  game_index integer primary key check (game_index >= 0),
  game_data jsonb not null,
  answer_title text generated always as (game_data #>> '{answer,title}') stored,
  created_at timestamptz not null default now()
);

create index if not exists idx_actor_challenge_games_created_at
  on public.actor_challenge_games (created_at desc);
create index if not exists idx_movie_challenge_games_created_at
  on public.movie_challenge_games (created_at desc);
create index if not exists idx_release_date_games_created_at
  on public.release_date_games (created_at desc);

-- Same access model as the existing catalog tables: no client access (reads go
-- through get_public_game_catalog), service role appends.
alter table public.actor_challenge_games disable row level security;
alter table public.movie_challenge_games disable row level security;
alter table public.release_date_games disable row level security;

revoke all on public.actor_challenge_games from anon, authenticated;
revoke all on public.movie_challenge_games from anon, authenticated;
revoke all on public.release_date_games from anon, authenticated;

grant select, insert on public.actor_challenge_games to service_role;
grant select, insert on public.movie_challenge_games to service_role;
grant select, insert on public.release_date_games to service_role;

-- 2) Widen mode / table-name checks ------------------------------------------
-- The original checks are unnamed inline constraints; find them by column.

do $$
declare
  c record;
begin
  for c in
    select con.conrelid::regclass as table_ref, con.conname
    from pg_constraint con
    join pg_attribute att
      on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
    where con.contype = 'c'
      and (
        (att.attname = 'game_mode' and con.conrelid in (
          'public.game_stats'::regclass,
          'public.game_states'::regclass,
          'public.played_games'::regclass,
          'public.game_releases'::regclass
        ))
        or (att.attname = 'table_name' and con.conrelid in (
          'public.game_catalog_row_history'::regclass,
          'public.game_catalog_table_snapshots'::regclass
        ))
      )
  loop
    execute format('alter table %s drop constraint %I', c.table_ref, c.conname);
  end loop;
end;
$$;

alter table public.game_stats add constraint game_stats_game_mode_check
  check (game_mode in ('actors', 'movies', 'directors', 'actorChallenge', 'movieChallenge', 'releaseDates'));
alter table public.game_states add constraint game_states_game_mode_check
  check (game_mode in ('actors', 'movies', 'directors', 'actorChallenge', 'movieChallenge', 'releaseDates'));
alter table public.played_games add constraint played_games_game_mode_check
  check (game_mode in ('actors', 'movies', 'directors', 'actorChallenge', 'movieChallenge', 'releaseDates'));
alter table public.game_releases add constraint game_releases_game_mode_check
  check (game_mode in ('actors', 'movies', 'directors', 'actorChallenge', 'movieChallenge', 'releaseDates'));

alter table public.game_catalog_row_history add constraint game_catalog_row_history_table_name_check
  check (table_name in (
    'actor_games', 'movie_games', 'director_games',
    'actor_challenge_games', 'movie_challenge_games', 'release_date_games'
  ));
alter table public.game_catalog_table_snapshots add constraint game_catalog_table_snapshots_table_name_check
  check (table_name in (
    'actor_games', 'movie_games', 'director_games',
    'actor_challenge_games', 'movie_challenge_games', 'release_date_games'
  ));

-- 3) Append-only guards and insert history -----------------------------------

drop trigger if exists trg_actor_challenge_games_archive_history on public.actor_challenge_games;
drop trigger if exists trg_movie_challenge_games_archive_history on public.movie_challenge_games;
drop trigger if exists trg_release_date_games_archive_history on public.release_date_games;

create trigger trg_actor_challenge_games_archive_history
after insert on public.actor_challenge_games
for each row execute function public.catalog_history_archive_row();
create trigger trg_movie_challenge_games_archive_history
after insert on public.movie_challenge_games
for each row execute function public.catalog_history_archive_row();
create trigger trg_release_date_games_archive_history
after insert on public.release_date_games
for each row execute function public.catalog_history_archive_row();

drop trigger if exists trg_actor_challenge_games_block_mutation on public.actor_challenge_games;
drop trigger if exists trg_movie_challenge_games_block_mutation on public.movie_challenge_games;
drop trigger if exists trg_release_date_games_block_mutation on public.release_date_games;

create trigger trg_actor_challenge_games_block_mutation
before update or delete on public.actor_challenge_games
for each row execute function public.catalog_guard_block_row_mutation();
create trigger trg_movie_challenge_games_block_mutation
before update or delete on public.movie_challenge_games
for each row execute function public.catalog_guard_block_row_mutation();
create trigger trg_release_date_games_block_mutation
before update or delete on public.release_date_games
for each row execute function public.catalog_guard_block_row_mutation();

drop trigger if exists trg_actor_challenge_games_block_truncate on public.actor_challenge_games;
drop trigger if exists trg_movie_challenge_games_block_truncate on public.movie_challenge_games;
drop trigger if exists trg_release_date_games_block_truncate on public.release_date_games;

create trigger trg_actor_challenge_games_block_truncate
before truncate on public.actor_challenge_games
for each statement execute function public.catalog_guard_block_truncate_and_snapshot();
create trigger trg_movie_challenge_games_block_truncate
before truncate on public.movie_challenge_games
for each statement execute function public.catalog_guard_block_truncate_and_snapshot();
create trigger trg_release_date_games_block_truncate
before truncate on public.release_date_games
for each statement execute function public.catalog_guard_block_truncate_and_snapshot();

-- 4) Release periods: the challenges are weekly, release dates daily ----------
-- Keep in sync with GAME_RELEASE_TIME_ZONE and frequencies in src/routes.tsx.

create or replace function public.release_period_for_mode(
  p_game_mode text,
  p_at timestamptz default now()
)
returns date
language sql
stable
as $$
  select case
    when p_game_mode in ('directors', 'actorChallenge', 'movieChallenge')
      then date_trunc('week', (p_at at time zone 'America/Denver'))::date
    else (p_at at time zone 'America/Denver')::date
  end;
$$;

-- 5) Release logic: same as 202611140100, with the new modes added -----------

create or replace function public.release_next_games(p_at timestamptz default now())
returns table (released_mode text, released_index integer, released_on date)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  m record;
  v_period date;
  v_last_index integer;
  v_last_date date;
  v_next_index integer;
  v_has_next boolean;
begin
  for m in
    select *
    from (values
      ('actors', 'actor_games'),
      ('movies', 'movie_games'),
      ('directors', 'director_games'),
      ('actorChallenge', 'actor_challenge_games'),
      ('movieChallenge', 'movie_challenge_games'),
      ('releaseDates', 'release_date_games')
    ) as modes(game_mode, table_name)
  loop
    v_period := public.release_period_for_mode(m.game_mode, p_at);
    v_last_index := null;
    v_last_date := null;

    select gr.game_index, gr.released_on
      into v_last_index, v_last_date
    from public.game_releases gr
    where gr.game_mode = m.game_mode
    order by gr.game_index desc
    limit 1;

    if v_last_date is not null and v_last_date >= v_period then
      continue; -- already released this period
    end if;

    v_next_index := coalesce(v_last_index, -1) + 1;

    execute format('select exists (select 1 from public.%I where game_index = $1)', m.table_name)
      into v_has_next
      using v_next_index;

    if not v_has_next then
      continue; -- catalog is empty for this mode; pause instead of skipping
    end if;

    insert into public.game_releases (game_mode, game_index, released_on)
    values (m.game_mode, v_next_index, v_period)
    on conflict do nothing;

    if found then
      released_mode := m.game_mode;
      released_index := v_next_index;
      released_on := v_period;
      return next;
    end if;
  end loop;
end;
$$;

revoke all on function public.release_next_games(timestamptz) from public, anon, authenticated;

-- 6) Public catalog read, with the new modes ----------------------------------

create or replace function public.get_public_game_catalog(
  p_game_mode text,
  p_max_index integer default null
)
returns table (
  game_index integer,
  game_data jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  with bounded as (
    select least(
      coalesce(p_max_index, public.get_current_game_index(p_game_mode)),
      public.get_current_game_index(p_game_mode)
    ) as max_index
  )
  select g.game_index, g.game_data
  from bounded b
  cross join lateral (
    select ag.game_index, ag.game_data
    from public.actor_games ag
    where p_game_mode = 'actors'
      and ag.game_index <= b.max_index

    union all

    select mg.game_index, mg.game_data
    from public.movie_games mg
    where p_game_mode = 'movies'
      and mg.game_index <= b.max_index

    union all

    select dg.game_index, dg.game_data
    from public.director_games dg
    where p_game_mode = 'directors'
      and dg.game_index <= b.max_index

    union all

    select acg.game_index, acg.game_data
    from public.actor_challenge_games acg
    where p_game_mode = 'actorChallenge'
      and acg.game_index <= b.max_index

    union all

    select mcg.game_index, mcg.game_data
    from public.movie_challenge_games mcg
    where p_game_mode = 'movieChallenge'
      and mcg.game_index <= b.max_index

    union all

    select rdg.game_index, rdg.game_data
    from public.release_date_games rdg
    where p_game_mode = 'releaseDates'
      and rdg.game_index <= b.max_index
  ) g
  order by g.game_index asc;
$$;

revoke all on function public.get_public_game_catalog(text, integer) from public;
grant execute on function public.get_public_game_catalog(text, integer) to anon;
grant execute on function public.get_public_game_catalog(text, integer) to authenticated;

commit;
