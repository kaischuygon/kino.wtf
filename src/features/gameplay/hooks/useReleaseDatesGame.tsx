import LiveAnnouncement from '../../../components/LiveAnnouncement';
import { useCallback, useMemo } from 'react';

import GameOverPanel from '../components/GameOverPanel';
import ShareButton from '../components/ShareButton';
import SortableList from '../components/SortableList';
import type { Route } from '../../../routes';
import type { ReleaseDatesGameData, ReleaseDatesMovie } from '../../../lib/gameCatalog';
import useGameSession from './useGameSession';

/** Order submissions allowed per game. */
export const RELEASE_DATES_ATTEMPTS = 4;

/** Orders are stored as comma-separated TMDb ids, oldest first. */
export function encodeOrder(ids: number[]) {
  return ids.join(',');
}

export function decodeOrder(raw: string | undefined, validIds: number[]): number[] | null {
  if (!raw) return null;
  const ids = raw.split(',').map(Number);
  if (ids.length !== validIds.length) return null;
  const valid = new Set(validIds);
  if (new Set(ids).size !== ids.length || ids.some((id) => !valid.has(id))) return null;
  return ids;
}

/** Deterministic shuffle per game, never already in the right order. */
export function initialOrder(correct: number[], seed: number): number[] {
  let state = (seed + 1) * 2654435761;
  const random = () => {
    // mulberry32
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const order = [...correct];
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.some((id, i) => id !== correct[i])) return order;
  }
  return [...correct].reverse();
}

function formatReleaseDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** Release dates: drag 6 movies into release order, oldest first. */
export default function useReleaseDatesGame(
  route: Route,
  games: ReleaseDatesGameData[],
  gameIndex: number,
  onOpenLeaderboard?: () => void,
) {
  const latestGameIndex = games.length - 1;
  const game = games[gameIndex % games.length];
  const movies = game.movies;
  const correct = useMemo(() => movies.map((movie) => movie.id), [movies]);
  const moviesById = useMemo(
    () => new Map<number, ReleaseDatesMovie>(movies.map((movie) => [movie.id, movie])),
    [movies],
  );
  const correctKey = encodeOrder(correct);

  const evaluate = useCallback(
    (next: string[]) => {
      if (next[next.length - 1] === correctKey) return 2;
      return next.length >= RELEASE_DATES_ATTEMPTS ? 1 : 0;
    },
    [correctKey],
  );

  const {
    user,
    isConfigured,
    gameMode,
    guess,
    setGuess,
    guesses,
    gameOver,
    stats,
    isSyncPending,
    isCompletionHydrated,
    submitGuess,
    giveUp,
  } = useGameSession({
    route,
    gameIndex,
    latestGameIndex,
    answerTitle: game.answer.title,
    evaluate,
  });

  const attempts = useMemo(
    () => guesses.map((raw) => decodeOrder(raw, correct)).filter((ids) => ids !== null),
    [correct, guesses],
  );
  const lastAttempt = attempts[attempts.length - 1] ?? null;
  // The draft order lives in `guess` so it survives reloads; after a submit it
  // falls back to the last submitted order.
  const order =
    gameOver > 0
      ? correct
      : (decodeOrder(guess, correct) ?? lastAttempt ?? initialOrder(correct, gameIndex));
  const isLocked = gameOver > 0 || !isCompletionHydrated;

  const rowStatus = (attempt: number[]) => attempt.map((id, i) => id === correct[i]);
  const shareScore = attempts
    .map((attempt) =>
      rowStatus(attempt)
        .map((ok) => (ok ? '🟩' : '🟥'))
        .join(''),
    )
    .join('\n');
  const attemptsLeft = RELEASE_DATES_ATTEMPTS - attempts.length;

  /** What a screen reader hears after each check. */
  function releaseAnnouncement() {
    if (gameOver === 2) return 'Correct order!';
    if (gameOver === 1) return 'Out of tries. The correct order is shown.';
    if (!lastAttempt) return null;
    const placed = rowStatus(lastAttempt).filter(Boolean).length;
    return `${placed} of ${correct.length} in the right place. ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left.`;
  }

  const gameBoard = (
    <section className="flex flex-col gap-2 text-sm my-2">
      {gameOver > 0 && (
        <GameOverPanel
          gameOver={gameOver === 2 ? 2 : 1}
          route={route}
          stats={stats}
          share={
            <ShareButton
              day={gameIndex + 1}
              route={route}
              score={shareScore}
              tally={`${gameOver === 2 ? attempts.length : 'X'}/${RELEASE_DATES_ATTEMPTS} tries`}
            />
          }
          gameMode={gameMode}
          gameIndex={gameIndex}
          isLatestGame={gameIndex === latestGameIndex}
          userId={user?.id ?? null}
          isConfigured={isConfigured}
          isSyncPending={isSyncPending}
          onOpenLeaderboard={onOpenLeaderboard}
        >
          <p>
            {gameOver === 2
              ? `Sorted in ${attempts.length} ${attempts.length === 1 ? 'try' : 'tries'}.`
              : 'The correct order is shown below.'}
          </p>
        </GameOverPanel>
      )}

      <p className="text-center">
        {gameOver > 0
          ? 'Release order, oldest first:'
          : 'Drag the movies into release order, oldest at the top.'}
      </p>

      <p className="text-xs text-base-content/70 text-center">▲ Oldest</p>
      <div className="min-w-0">
        <SortableList
          items={order}
          getKey={(id) => id}
          getItemLabel={(id) => moviesById.get(id)?.title ?? 'movie'}
          disabled={isLocked}
          onChange={(next) => setGuess(encodeOrder(next))}
          itemClassName={(id, index) =>
            lastAttempt && gameOver === 0 && lastAttempt[index] === id && correct[index] === id
              ? 'bg-success/25!'
              : ''
          }
          renderItem={(id) => {
            const movie = moviesById.get(id);
            if (!movie) return null;
            return (
              <div className="flex items-center gap-2">
                <img
                  src={movie.image}
                  alt=""
                  draggable={false}
                  className="w-10 h-15 object-cover rounded-sm shrink-0 pointer-events-none"
                />
                <div className="min-w-0">
                  {gameOver > 0 ? (
                    <a
                      className="link block truncate font-medium"
                      href={movie.URL}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {movie.title}
                    </a>
                  ) : (
                    <span className="block truncate font-medium">{movie.title}</span>
                  )}
                  {gameOver > 0 ? (
                    <span className="block text-xs text-base-content/70">
                      {formatReleaseDate(movie.release_date)}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          }}
        />
      </div>
      <p className="text-xs text-base-content/70 text-center">▼ Newest</p>

      {gameOver === 0 ? (
        <>
          <button
            type="button"
            className="btn btn-primary shadow"
            disabled={isLocked}
            onClick={() => submitGuess(encodeOrder(order))}
          >
            Check order ({attemptsLeft} {attemptsLeft === 1 ? 'try' : 'tries'} left)
          </button>
          {lastAttempt ? (
            <p className="text-xs text-center text-base-content/70">
              Green movies were in the right spot on your last try.
            </p>
          ) : null}
        </>
      ) : null}

      <LiveAnnouncement message={releaseAnnouncement()} />

      {!isCompletionHydrated ? (
        <p className="text-xs text-base-content/70 text-center">
          Checking cloud completion state...
        </p>
      ) : null}

      <h2>
        <b>Tries:</b>&nbsp;({attempts.length}/{RELEASE_DATES_ATTEMPTS})
      </h2>
      <ul className="flex flex-col gap-1 items-center">
        {Array.from({ length: RELEASE_DATES_ATTEMPTS }, (_, i) => {
          const attempt = attempts[i];
          return (
            <li key={i} className="flex gap-1" aria-label={attempt ? `Try ${i + 1}` : undefined}>
              {correct.map((_, slot) => {
                const ok = attempt ? attempt[slot] === correct[slot] : null;
                return (
                  <span
                    key={slot}
                    className={[
                      'w-5 h-5 rounded-sm',
                      ok === null ? 'bg-base-300' : ok ? 'bg-success' : 'bg-error',
                    ].join('\x20')}
                  />
                );
              })}
            </li>
          );
        })}
      </ul>

      {gameOver === 0 ? (
        <button
          className="btn btn-error mx-auto shadow"
          disabled={isLocked}
          onClick={() => giveUp()}
        >
          Give up
        </button>
      ) : null}
    </section>
  );

  return { stats, gameBoard, isSyncPending };
}
