"""Generate catalog entries for the challenge and release-date modes.

Modes:
- actorChallenge (weekly): an actor; players name 6 movies they acted in.
- movieChallenge (weekly): a movie; players name 6 actors in its cast.
- releaseDates (daily): 6 movies; players put them in release-date order.

Candidates come from the same curated IMDb lists as the classic modes, filtered
to the more popular end so the challenges stay answerable:

- actorChallenge: at least --min-popular-credits acting credits (movies, not
  documentaries or TV movies) with at least --popular-vote-count TMDb votes.
- movieChallenge: at least --min-movie-votes TMDb votes and at least
  --min-known-cast of the top 25 billed cast with TMDb popularity of at least
  --known-cast-popularity.
- releaseDates: 6 movies from the list with 6 different release years.

Adult titles and people are always skipped. Answers already used in the
catalog (and, for releaseDates, movies used in the last --recent-window games)
are not reused.

Usage:
  python fetch_challenges.py --mode actorChallenge --count 20 --output actor_challenges.json [--write-db]
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import random
from datetime import date
from pathlib import Path
from typing import Any

import requests
from dotenv import load_dotenv

from fetch_games import (
    IMAGE_BASE,
    SKIP_GENRE_IDS,
    get_supabase_credentials,
    logger,
    read_imdb_ids,
    tmdb_get,
)

ROOT_DIR = Path(__file__).resolve().parent

MODES = {
    'actorChallenge': {'table': 'actor_challenge_games', 'csv': 'kino-actors.csv'},
    'movieChallenge': {'table': 'movie_challenge_games', 'csv': 'kino-movies.csv'},
    'releaseDates': {'table': 'release_date_games', 'csv': 'kino-movies.csv'},
}

RELEASE_DATES_MOVIES_PER_GAME = 6
CHALLENGE_TARGET = 6


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--mode', required=True, choices=sorted(MODES))
    parser.add_argument('--count', type=int, default=10, help='games to generate')
    parser.add_argument('--output', type=str, required=True, help='output JSON filename')
    parser.add_argument('--file', type=str, help='override the IMDb CSV seed list')
    parser.add_argument('--write-db', action='store_true', help='append generated rows to Supabase')
    parser.add_argument('--supabase-url', type=str, help='override Supabase URL')
    parser.add_argument('--supabase-service-key', type=str, help='override service role key')
    parser.add_argument('--seed', type=int, help='random seed (for reproducible dry runs)')
    # actorChallenge
    parser.add_argument('--popular-vote-count', type=int, default=5000)
    parser.add_argument('--min-popular-credits', type=int, default=10)
    # movieChallenge
    parser.add_argument('--min-movie-votes', type=int, default=10000)
    parser.add_argument('--known-cast-popularity', type=float, default=3.0)
    parser.add_argument('--min-known-cast', type=int, default=8)
    # releaseDates
    parser.add_argument('--recent-window', type=int, default=60, help='games before a movie can repeat')

    args = parser.parse_args()
    if args.count <= 0:
        raise ValueError('--count must be greater than 0')
    return args


# --- Supabase ----------------------------------------------------------------


def supabase_headers(service_key: str) -> dict[str, str]:
    return {'apikey': service_key, 'Authorization': f'Bearer {service_key}'}


def load_existing_games(session: requests.Session, supabase_url: str, service_key: str, table: str) -> list[dict[str, Any]]:
    """All rows of a catalog table, oldest first (game_index, game_data)."""
    rows: list[dict[str, Any]] = []
    page_size = 1000
    while True:
        response = session.get(
            f'{supabase_url}/rest/v1/{table}',
            headers={**supabase_headers(service_key), 'Range': f'{len(rows)}-{len(rows) + page_size - 1}'},
            params={'select': 'game_index,game_data', 'order': 'game_index.asc'},
            timeout=60,
        )
        if response.status_code >= 400:
            raise RuntimeError(f'Failed reading {table} ({response.status_code}): {response.text}')
        page = response.json()
        rows.extend(page)
        if len(page) < page_size:
            return rows


def append_rows(
    session: requests.Session,
    supabase_url: str,
    service_key: str,
    table: str,
    start_index: int,
    games: list[dict[str, Any]],
) -> None:
    payload = [{'game_index': start_index + i, 'game_data': game} for i, game in enumerate(games)]
    response = session.post(
        f'{supabase_url}/rest/v1/{table}',
        headers={**supabase_headers(service_key), 'Content-Type': 'application/json', 'Prefer': 'return=minimal'},
        json=payload,
        timeout=90,
    )
    if response.status_code >= 400:
        raise RuntimeError(f'Failed appending to {table} ({response.status_code}): {response.text}')
    logger.info('Appended %s games to %s starting at game_index=%s', len(payload), table, start_index)


# --- TMDb helpers ------------------------------------------------------------


def find_tmdb_id(session: requests.Session, token: str, imdb_id: str, kind: str) -> int | None:
    data = tmdb_get(session, f'find/{imdb_id}', token, params={'external_source': 'imdb_id', 'language': 'en-US'})
    results = data.get(f'{kind}_results', [])
    return results[0].get('id') if results else None


def is_feature_film(credit: dict[str, Any]) -> bool:
    return not any(int(genre_id) in SKIP_GENRE_IDS for genre_id in credit.get('genre_ids', []) or [])


def image_url(path: str | None) -> str | None:
    return f'{IMAGE_BASE}{path}' if path else None


def year_of(release_date: str | None) -> int | None:
    return int(release_date[:4]) if release_date and len(release_date) >= 4 else None


# --- actorChallenge ----------------------------------------------------------


def build_actor_challenge(details: dict[str, Any], args: argparse.Namespace) -> dict[str, Any] | None:
    if details.get('adult') or not details.get('name') or not details.get('profile_path'):
        return None

    credits_by_id: dict[int, dict[str, Any]] = {}
    for credit in details.get('movie_credits', {}).get('cast', []):
        if credit.get('adult') or not credit.get('id') or not credit.get('title'):
            continue
        credits_by_id.setdefault(int(credit['id']), credit)

    popular = [
        c
        for c in credits_by_id.values()
        if (c.get('vote_count') or 0) >= args.popular_vote_count and is_feature_film(c)
    ]
    if len(popular) < args.min_popular_credits:
        logger.info('Skipping %s: %s popular credits (< %s)', details.get('name'), len(popular), args.min_popular_credits)
        return None

    credits = sorted(credits_by_id.values(), key=lambda c: c.get('vote_count') or 0, reverse=True)
    return {
        'answer': {
            'id': int(details['id']),
            'title': details['name'],
            'image': image_url(details.get('profile_path')),
            'URL': f"https://themoviedb.org/person/{details['id']}",
        },
        'credits': [
            {
                'id': int(c['id']),
                'title': c['title'],
                'year': year_of(c.get('release_date')),
                'image': image_url(c.get('poster_path')),
                'link': f"https://themoviedb.org/movie/{c['id']}",
                'votes': int(c.get('vote_count') or 0),
            }
            for c in credits
        ],
    }


def get_actor_challenge(imdb_id: str, session: requests.Session, token: str, args: argparse.Namespace):
    person_id = find_tmdb_id(session, token, imdb_id, 'person')
    if person_id is None:
        return None
    details = tmdb_get(session, f'person/{person_id}', token, params={'append_to_response': 'movie_credits', 'language': 'en-US'})
    return build_actor_challenge(details, args)


# --- movieChallenge ----------------------------------------------------------


def build_movie_challenge(details: dict[str, Any], args: argparse.Namespace) -> dict[str, Any] | None:
    if details.get('adult') or not details.get('title') or not details.get('poster_path'):
        return None
    if (details.get('vote_count') or 0) < args.min_movie_votes:
        logger.info('Skipping %s: %s votes (< %s)', details.get('title'), details.get('vote_count'), args.min_movie_votes)
        return None

    cast = [c for c in details.get('credits', {}).get('cast', []) if c.get('id') and c.get('name') and not c.get('adult')]
    known = [c for c in cast[:25] if c.get('profile_path') and (c.get('popularity') or 0) >= args.known_cast_popularity]
    if len(known) < args.min_known_cast:
        logger.info('Skipping %s: %s well-known cast (< %s)', details.get('title'), len(known), args.min_known_cast)
        return None

    seen: set[int] = set()
    credits = []
    for c in sorted(cast, key=lambda c: c.get('order', 9999)):
        if int(c['id']) in seen:
            continue
        seen.add(int(c['id']))
        credits.append(
            {
                'id': int(c['id']),
                'title': c['name'],
                'character': c.get('character') or None,
                'image': image_url(c.get('profile_path')),
                'link': f"https://themoviedb.org/person/{c['id']}",
            }
        )

    return {
        'answer': {
            'id': int(details['id']),
            'title': details['title'],
            'image': image_url(details.get('poster_path')),
            'URL': f"https://themoviedb.org/movie/{details['id']}",
            'year': year_of(details.get('release_date')),
        },
        'credits': credits,
    }


def get_movie_challenge(imdb_id: str, session: requests.Session, token: str, args: argparse.Namespace):
    movie_id = find_tmdb_id(session, token, imdb_id, 'movie')
    if movie_id is None:
        return None
    details = tmdb_get(session, f'movie/{movie_id}', token, params={'append_to_response': 'credits', 'language': 'en-US'})
    return build_movie_challenge(details, args)


# --- releaseDates ------------------------------------------------------------


def get_release_movie(imdb_id: str, session: requests.Session, token: str) -> dict[str, Any] | None:
    movie_id = find_tmdb_id(session, token, imdb_id, 'movie')
    if movie_id is None:
        return None
    details = tmdb_get(session, f'movie/{movie_id}', token, params={'language': 'en-US'})
    release_date = details.get('release_date')
    if details.get('adult') or not details.get('title') or not details.get('poster_path') or not release_date:
        return None
    if release_date > date.today().isoformat():
        return None
    return {
        'id': int(details['id']),
        'title': details['title'],
        'year': int(release_date[:4]),
        'release_date': release_date,
        'image': image_url(details.get('poster_path')),
        'URL': f"https://themoviedb.org/movie/{details['id']}",
    }


def build_release_dates_games(
    pool: list[dict[str, Any]],
    count: int,
    recent_ids: list[list[int]],
    recent_window: int,
) -> list[dict[str, Any]]:
    games: list[dict[str, Any]] = []
    history = list(recent_ids)

    for _ in range(count):
        blocked = {movie_id for ids in history[-recent_window:] for movie_id in ids}
        candidates = [m for m in pool if m['id'] not in blocked]
        random.shuffle(candidates)

        picked: list[dict[str, Any]] = []
        years: set[int] = set()
        for movie in candidates:
            if movie['year'] in years:
                continue
            picked.append(movie)
            years.add(movie['year'])
            if len(picked) == RELEASE_DATES_MOVIES_PER_GAME:
                break

        if len(picked) < RELEASE_DATES_MOVIES_PER_GAME:
            logger.warning('Movie pool exhausted after %s release-date games', len(games))
            break

        picked.sort(key=lambda m: m['release_date'])
        games.append(
            {
                'answer': {
                    'id': 0,
                    'title': ' → '.join(f"{m['title']} ({m['year']})" for m in picked),
                },
                'movies': picked,
            }
        )
        history.append([m['id'] for m in picked])

    return games


# --- main --------------------------------------------------------------------


def main() -> None:
    load_dotenv()
    args = parse_args()
    if args.seed is not None:
        random.seed(args.seed)

    token = os.getenv('TMDB_API_TOKEN')
    if not token:
        raise RuntimeError('TMDB_API_TOKEN is required')

    mode = MODES[args.mode]
    csv_path = args.file or str(ROOT_DIR / mode['csv'])
    imdb_ids = read_imdb_ids(csv_path, limit=100_000)
    random.shuffle(imdb_ids)

    session = requests.Session()
    existing: list[dict[str, Any]] = []
    if args.write_db:
        supabase_url, service_key = get_supabase_credentials(args)
        existing = load_existing_games(session, supabase_url, service_key, mode['table'])
    next_index = (existing[-1]['game_index'] + 1) if existing else 0

    if args.mode == 'releaseDates':
        with concurrent.futures.ThreadPoolExecutor(max_workers=16) as executor:
            pool = [m for m in executor.map(lambda i: get_release_movie(i, session, token), imdb_ids) if m]
        logger.info('Release-date pool: %s movies', len(pool))
        recent = [[m['id'] for m in row['game_data'].get('movies', [])] for row in existing]
        games = build_release_dates_games(pool, args.count, recent, args.recent_window)
    else:
        used = {int(row['game_data']['answer']['id']) for row in existing}
        fetch = get_actor_challenge if args.mode == 'actorChallenge' else get_movie_challenge
        games = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=16) as executor:
            for game in executor.map(lambda i: fetch(i, session, token, args), imdb_ids):
                if not game or game['answer']['id'] in used:
                    continue
                if len(game['credits']) < CHALLENGE_TARGET:
                    continue
                used.add(game['answer']['id'])
                games.append(game)
                if len(games) == args.count:
                    break

    logger.info('Generated %s %s games', len(games), args.mode)
    if len(games) < args.count:
        logger.warning('Asked for %s games but only %s qualified; the candidate list may be exhausted', args.count, len(games))

    if args.write_db and games:
        append_rows(session, supabase_url, service_key, mode['table'], next_index, games)

    output = args.output if args.output.endswith('.json') else f'{args.output}.json'
    Path(output).write_text(json.dumps(games, indent=2, ensure_ascii=True), encoding='utf-8')
    logger.info('Wrote %s', output)


if __name__ == '__main__':
    main()
