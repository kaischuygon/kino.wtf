import LiveAnnouncement from '../../../components/LiveAnnouncement';
import { useCallback, useMemo, useState } from 'react';
import { FaTimes } from 'react-icons/fa';

import GuessBox from '../components/GuessBox';
import GameOverPanel from '../components/GameOverPanel';
import LoadingImage from '../components/LoadingImage';
import ShareButton from '../components/ShareButton';
import type { Route } from '../../../routes';
import type { ChallengeCredit, ChallengeGameData } from '../../../lib/gameCatalog';
import { normalizeTitle, type TmdbSearchResult } from '../../../lib/tmdbSearch';
import useGameSession from './useGameSession';

/** Correct answers needed to win. */
export const CHALLENGE_TARGET = 6;
/** Wrong guesses allowed before the game is lost. */
export const CHALLENGE_STRIKES = 6;

/** One square per answer to find, so the share is always 6 squares however many misses. */
export function challengeShareScore(foundCount: number): string {
  const hits = Math.min(Math.max(foundCount, 0), CHALLENGE_TARGET);
  return '🟩'.repeat(hits) + '🟥'.repeat(CHALLENGE_TARGET - hits);
}

/** Count shown after the squares, with misses since the squares only show answers found. */
export function challengeShareTally(foundCount: number, misses: number): string {
  return `${foundCount}/${CHALLENGE_TARGET}, ${misses} ${misses === 1 ? 'miss' : 'misses'}`;
}

/** Well-known answers shown when the game ends. */
const REVEAL_COUNT = 12;

/**
 * Guesses are stored as "<tmdbId>:<title>". The id is 0 for free text that did
 * not match any answer.
 */
export function encodeChallengeGuess(id: number, title: string) {
  return `${Math.max(0, Math.floor(id))}:${title}`;
}

export function decodeChallengeGuess(raw: string): { id: number; title: string } {
  const match = /^(\d+):(.*)$/s.exec(raw ?? '');
  if (!match) return { id: 0, title: raw ?? '' };
  return { id: Number(match[1]), title: match[2] };
}

/**
 * Turns a guess into the id/title that gets scored. A picked TMDb result is matched by id;
 * when it isn't an answer (or nothing was picked), the name is matched instead, so picking a
 * different movie or person with the same name as an answer still counts, as in classic modes.
 */
export function resolveChallengeGuess(
  picked: TmdbSearchResult | null,
  text: string,
  creditsById: Map<number, ChallengeCredit>,
  creditsByTitle: Map<string, ChallengeCredit>,
): { id: number; title: string } {
  const credit =
    (picked ? creditsById.get(picked.id) : undefined) ??
    creditsByTitle.get(normalizeTitle(picked?.title ?? text));
  return {
    id: credit?.id ?? picked?.id ?? 0,
    title: credit?.title ?? picked?.title ?? text,
  };
}

export function scoreChallengeGuesses(guesses: string[], validIds: Set<number>) {
  const found = new Set<number>();
  let strikes = 0;
  for (const raw of guesses) {
    const { id } = decodeChallengeGuess(raw);
    if (id > 0 && validIds.has(id)) found.add(id);
    else strikes += 1;
  }
  return { found, strikes };
}

/**
 * Actor/movie challenges: name 6 movies the actor was in (actorChallenge), or
 * 6 actors in the movie's cast (movieChallenge), before 6 wrong guesses.
 */
export default function useChallengeGame(
  route: Route,
  games: ChallengeGameData[],
  gameIndex: number,
  onOpenLeaderboard?: () => void,
) {
  const latestGameIndex = games.length - 1;
  const game = games[gameIndex % games.length];
  const isActorChallenge = route.title === 'actorChallenge';
  const guessKind = isActorChallenge ? 'movie' : 'person';
  const [selectedOption, setSelectedOption] = useState<TmdbSearchResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const creditsById = useMemo(
    () => new Map(game.credits.map((credit) => [credit.id, credit])),
    [game.credits],
  );
  const creditsByTitle = useMemo(() => {
    const map = new Map<string, ChallengeCredit>();
    for (const credit of game.credits) {
      const key = normalizeTitle(credit.title);
      if (!map.has(key)) map.set(key, credit);
    }
    return map;
  }, [game.credits]);
  const validIds = useMemo(() => new Set(creditsById.keys()), [creditsById]);

  const evaluate = useCallback(
    (next: string[]) => {
      const { found, strikes } = scoreChallengeGuesses(next, validIds);
      if (found.size >= CHALLENGE_TARGET) return 2;
      return strikes >= CHALLENGE_STRIKES ? 1 : 0;
    },
    [validIds],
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

  const decoded = useMemo(() => guesses.map(decodeChallengeGuess), [guesses]);
  const { found, strikes } = useMemo(
    () => scoreChallengeGuesses(guesses, validIds),
    [guesses, validIds],
  );
  const foundCredits = useMemo(() => {
    const seen = new Set<number>();
    const list: ChallengeCredit[] = [];
    for (const { id } of decoded) {
      const credit = creditsById.get(id);
      if (credit && !seen.has(id)) {
        seen.add(id);
        list.push(credit);
      }
    }
    return list;
  }, [creditsById, decoded]);
  const wrongGuesses = decoded.filter(({ id }) => !(id > 0 && validIds.has(id)));
  const isLocked = gameOver > 0 || !isCompletionHydrated;

  /** What a screen reader hears after each guess. */
  function challengeAnnouncement() {
    if (notice) return notice;
    if (gameOver === 2) return `You found all ${CHALLENGE_TARGET}!`;
    if (gameOver === 1) return `Out of misses. You found ${found.size} of ${CHALLENGE_TARGET}.`;
    const last = decoded[decoded.length - 1];
    if (!last) return null;
    const hit = last.id > 0 && validIds.has(last.id);
    return hit
      ? `${last.title} is correct. ${found.size} of ${CHALLENGE_TARGET} found.`
      : `${last.title} is not correct. ${CHALLENGE_STRIKES - strikes} misses left.`;
  }

  function onGuess() {
    const text = guess.trim();
    if (text === '' || isLocked) return;

    const picked = selectedOption && selectedOption.title === guess ? selectedOption : null;
    const { id, title } = resolveChallengeGuess(picked, text, creditsById, creditsByTitle);

    const isDuplicate = decoded.some(
      (entry) =>
        (id > 0 && entry.id === id) ||
        (id === 0 && normalizeTitle(entry.title) === normalizeTitle(title)),
    );
    setSelectedOption(null);
    if (isDuplicate) {
      setNotice(`You already guessed ${title}.`);
      setGuess('');
      return;
    }

    setNotice(null);
    submitGuess(encodeChallengeGuess(id, title));
  }

  const subject = isActorChallenge ? 'movies' : 'actors';
  const reveal = game.credits.filter((credit) => credit.image).slice(0, REVEAL_COUNT);
  const shareScore = challengeShareScore(found.size);

  const gameBoard = (
    <section className="flex flex-col gap-2 text-sm my-2">
      {gameOver > 0 && (
        <GameOverPanel
          gameOver={gameOver === 2 ? 2 : 1}
          route={route}
          stats={stats}
          image={game.answer.image}
          imageAlt={game.answer.title}
          share={
            <ShareButton
              day={gameIndex + 1}
              route={route}
              score={shareScore}
              tally={challengeShareTally(found.size, strikes)}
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
            You named {found.size} of {CHALLENGE_TARGET} {subject} with {strikes}{' '}
            {strikes === 1 ? 'miss' : 'misses'}.
          </p>
        </GameOverPanel>
      )}

      <div className="card card-side bg-base-200 shadow">
        <figure className="w-1/4 shrink-0">
          <LoadingImage
            key={game.answer.image}
            src={game.answer.image}
            alt={game.answer.title}
            wrapperClassName="w-full"
          />
        </figure>
        <div className="card-body p-3 gap-1 justify-center min-w-0">
          <h2 className="card-title font-display flex-wrap break-words">
            {/* TMDb pages list every credit, so links wait until the game is over. */}
            {gameOver > 0 ? (
              <a className="link" href={game.answer.URL} rel="noopener noreferrer" target="_blank">
                {game.answer.title}
              </a>
            ) : (
              <span>{game.answer.title}</span>
            )}
            {game.answer.year ? (
              <span className="text-base-content/70 font-normal">({game.answer.year})</span>
            ) : null}
          </h2>
          <p>
            {isActorChallenge
              ? `Name ${CHALLENGE_TARGET} movies ${game.answer.title} has acted in.`
              : `Name ${CHALLENGE_TARGET} actors in the cast of ${game.answer.title}.`}
          </p>
        </div>
      </div>

      <h2>
        <b>Found:</b>&nbsp;({found.size}/{CHALLENGE_TARGET})
      </h2>
      <div className="grid grid-cols-3 gap-2">
        {Array.from({ length: CHALLENGE_TARGET }, (_, i) => {
          const credit = foundCredits[i];
          if (!credit) {
            return (
              <div
                key={`empty-${i}`}
                aria-hidden="true"
                className="card bg-base-200 border border-dashed border-base-300 aspect-2/3 items-center justify-center text-2xl text-base-content/30"
              >
                ?
              </div>
            );
          }
          const CreditCard = gameOver > 0 ? 'a' : 'div';
          return (
            <CreditCard
              key={credit.id}
              className="card bg-base-200 shadow"
              {...(gameOver > 0
                ? { href: credit.link, rel: 'noopener noreferrer', target: '_blank' }
                : {})}
            >
              <figure className="w-full">
                {credit.image ? (
                  <LoadingImage
                    key={credit.image}
                    src={credit.image}
                    alt=""
                    wrapperClassName="w-full"
                  />
                ) : (
                  <div className="w-full aspect-2/3 bg-base-300" />
                )}
              </figure>
              <div className="card-body text-center p-1">
                <span className="text-wrap">
                  {credit.title}
                  {credit.year ? ` (${credit.year})` : ''}
                </span>
              </div>
            </CreditCard>
          );
        })}
      </div>

      <h2 className="flex items-center gap-2">
        <b>Misses:</b>
        <span
          className="flex gap-1"
          role="img"
          aria-label={`${strikes} of ${CHALLENGE_STRIKES} misses`}
        >
          {Array.from({ length: CHALLENGE_STRIKES }, (_, i) => (
            <FaTimes
              key={i}
              className={i < strikes ? 'text-error' : 'text-base-content/20'}
              aria-hidden
            />
          ))}
        </span>
      </h2>
      {wrongGuesses.length > 0 ? (
        <ul className="flex flex-wrap gap-2 justify-center">
          {wrongGuesses.map((entry, i) => (
            <li key={i} className="badge badge-error shadow max-w-xs truncate">
              {entry.title || 'Skipped'}
            </li>
          ))}
        </ul>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onGuess();
        }}
        className="w-full join"
      >
        <GuessBox
          kind={guessKind}
          onSelect={setSelectedOption}
          disabled={isLocked}
          state={guess}
          setState={(value) => {
            setNotice(null);
            setGuess(value);
          }}
          placeholder={isActorChallenge ? 'Name a movie...' : 'Name an actor...'}
        />
        <button className="btn join-item btn-primary" disabled={isLocked || guess.trim() === ''}>
          Guess
        </button>
      </form>

      {notice ? <p className="text-xs text-warning text-center">{notice}</p> : null}

      <LiveAnnouncement message={challengeAnnouncement()} />

      {!isCompletionHydrated ? (
        <p className="text-xs text-base-content/70 text-center">
          Checking cloud completion state...
        </p>
      ) : null}

      {gameOver > 0 && reveal.length > 0 ? (
        <>
          <h2>
            <b>{isActorChallenge ? 'Best-known movies:' : 'Top-billed cast:'}</b>
          </h2>
          <ul className="grid grid-cols-2 gap-1">
            {reveal.map((credit) => (
              <li key={credit.id}>
                <a
                  className={[
                    'flex items-center gap-2 rounded-field p-1',
                    found.has(credit.id) ? 'bg-success/20' : 'bg-base-200',
                  ].join('\x20')}
                  href={credit.link}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <img
                    src={credit.image ?? ''}
                    alt=""
                    loading="lazy"
                    className="w-8 h-12 object-cover rounded-sm shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block truncate">{credit.title}</span>
                    <span className="block truncate text-xs text-base-content/70">
                      {isActorChallenge ? credit.year : credit.character}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : null}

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
