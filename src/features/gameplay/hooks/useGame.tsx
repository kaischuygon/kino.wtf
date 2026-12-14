import LiveAnnouncement from '../../../components/LiveAnnouncement';
import { useCallback, useState } from 'react';

import ExpandableModal from '../../../components/ExpandableModal';
import ShareButton from '../components/ShareButton';
import GuessBox from '../components/GuessBox';
import LoadingImage from '../components/LoadingImage';
import GameOverPanel from '../components/GameOverPanel';

import type { Route } from '../../../routes';
import type { GameData } from '../../../lib/gameCatalog';
import { normalizeTitle, type TmdbSearchResult } from '../../../lib/tmdbSearch';
import useGameSession from './useGameSession';

const MAX_GUESSES = 6;

function isCorrectGuess(guess: string | undefined, answerTitle: string) {
  return typeof guess === 'string' && guess.toLowerCase() === answerTitle.toLowerCase();
}

function classicShareScore(guesses: string[], answerTitle: string) {
  return [
    ...guesses.map((g) =>
      isCorrectGuess(g.trim(), answerTitle.trim()) ? '🟩' : g.trim() === '' ? '🟨' : '🟥',
    ),
    ...Array(Math.max(0, MAX_GUESSES - guesses.length)).fill('⬛'),
  ].join('');
}

function normalizeWinningGuessesForDisplay(params: {
  guesses: string[];
  didWin: boolean;
  answerTitle: string;
}) {
  const { guesses, didWin, answerTitle } = params;
  const nextGuesses = Array.isArray(guesses) ? [...guesses] : [];

  if (!didWin) return nextGuesses;

  const hasCorrectGuess = nextGuesses.some(
    (entry) => entry?.toLowerCase() === answerTitle.toLowerCase(),
  );
  if (hasCorrectGuess) return nextGuesses;

  const patchIndex = Math.max(0, Math.min(5, nextGuesses.length - 1));
  if (nextGuesses.length === 0) {
    nextGuesses.push(answerTitle);
    return nextGuesses;
  }

  nextGuesses[patchIndex] = answerTitle;
  return nextGuesses;
}

/**
 * Classic modes (actors, movies, directors): guess the answer from hints that
 * reveal one per guess.
 */
export default function useGame(
  route: Route,
  games: GameData[],
  gameIndex: number,
  onOpenLeaderboard?: () => void,
) {
  // The catalog only contains released games, so the last one is today's.
  const latestGameIndex = games.length - 1;
  const game = games[gameIndex % games.length];
  const guessKind = route.title === 'movies' ? 'movie' : 'person';
  const [selectedOption, setSelectedOption] = useState<TmdbSearchResult | null>(null);

  const evaluate = useCallback(
    (next: string[]) => {
      if (isCorrectGuess(next[next.length - 1], game.answer.title)) return 2;
      return next.length >= MAX_GUESSES ? 1 : 0;
    },
    [game.answer.title],
  );

  const normalizeArchivedGuesses = useCallback(
    (archived: string[], didWin: boolean) =>
      normalizeWinningGuessesForDisplay({
        guesses: archived,
        didWin,
        answerTitle: game.answer.title,
      }),
    [game.answer.title],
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
    normalizeArchivedGuesses,
  });

  /**
   * A guess picked from TMDb search is matched by id, so titles that differ
   * between TMDb's English title and the stored original title still count.
   * Free text falls back to a lenient title comparison. A correct guess is
   * stored as the answer's own title, which keeps history and sharing simple.
   */
  /** What a screen reader hears after each guess. */
  function classicAnnouncement() {
    if (gameOver === 2) return `Correct! The answer was ${game.answer.title}.`;
    if (gameOver === 1) return `Out of guesses. The answer was ${game.answer.title}.`;
    if (guesses.length === 0) return null;
    const last = guesses[guesses.length - 1];
    const left = MAX_GUESSES - guesses.length;
    const outcome = last ? `${last} is not correct.` : 'Skipped.';
    return `${outcome} ${left} ${left === 1 ? 'guess' : 'guesses'} left. A new hint is revealed.`;
  }

  function onGuess() {
    const text = guess.trim();
    const pickedId = selectedOption && selectedOption.title === guess ? selectedOption.id : null;
    const isMatch =
      text !== '' &&
      (pickedId === game.answer.id || normalizeTitle(text) === normalizeTitle(game.answer.title));
    setSelectedOption(null);
    submitGuess(isMatch ? game.answer.title : text);
  }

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
              score={classicShareScore(guesses, game.answer.title)}
              tally={`${gameOver === 2 ? guesses.length : 'X'}/6`}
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
            The answer was:{' '}
            <a
              className="link hover:text-primary"
              href={game.answer.URL}
              rel="noopener noreferrer"
              target="_blank"
            >
              {game.answer.title}
            </a>
          </p>
        </GameOverPanel>
      )}

      <h2>
        <b>Hints:</b>&nbsp;({guesses.length + 1 > 6 ? '6' : guesses.length + 1}/6)
      </h2>
      <div className="grid grid-cols-3 gap-2">
        {game?.hints.map((hint, i) => (
          <ExpandableModal
            key={i}
            disabled={guesses.length < i && !gameOver}
            label={`Enlarge hint: ${hint.title}`}
            asButton={!gameOver}
          >
            <div
              aria-hidden={guesses.length < i && !gameOver ? true : undefined}
              className={[
                'card',
                guesses.length < i && !gameOver ? '**:opacity-0 select-none' : '',
              ].join('\x20')}
            >
              <figure className="w-full">
                <LoadingImage key={hint.image} src={hint.image} alt="" wrapperClassName="w-full" />
              </figure>
              <div className="card-body text-center p-1">
                {gameOver > 0 ? (
                  <a
                    className="text-wrap link"
                    href={hint.link}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {hint.title}
                    {hint.year ? `\x20(${hint.year})` : ''}
                  </a>
                ) : (
                  <span className="text-wrap">
                    {hint.title}
                    {hint.year ? `\x20(${hint.year})` : ''}
                  </span>
                )}
              </div>
            </div>
          </ExpandableModal>
        ))}
      </div>

      <h2>
        <b>Trivia:</b>&nbsp;({Math.ceil(guesses.length / 2)}/3)
      </h2>
      <ul className="flex flex-wrap gap-2 justify-center">
        {game.trivia?.map((t, i) => (
          <li
            key={i}
            aria-hidden={Math.ceil(guesses.length / 2) <= i && !gameOver ? true : undefined}
            className={[
              'badge shadow max-w-full h-fit text-center',
              Math.ceil(guesses.length / 2) <= i && !gameOver
                ? 'badge-soft **:opacity-0 select-none'
                : 'badge-info',
            ].join('\x20')}
          >
            <span>
              <b>{t.label}:</b>&nbsp;{t.value}
            </span>
          </li>
        ))}
      </ul>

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
          disabled={guesses.length === 6 || gameOver > 0 || !isCompletionHydrated}
          state={guess}
          setState={setGuess}
        />

        <button
          className={['btn join-item', guess ? 'btn-primary' : 'btn-soft'].join('\x20')}
          disabled={guesses.length === 6 || gameOver > 0 || !isCompletionHydrated}
        >
          {guess ? 'Guess' : 'Skip'}
        </button>
      </form>

      <LiveAnnouncement message={classicAnnouncement()} />

      {!isCompletionHydrated ? (
        <p className="text-xs text-base-content/70 text-center">
          Checking cloud completion state...
        </p>
      ) : null}

      <h2>
        <b>Guesses:</b>&nbsp;({guesses.length}/6)
      </h2>
      <ul className="flex flex-wrap gap-2 justify-center">
        {[...Array(6)].map((_, i) => {
          let style = 'badge-soft w-10';
          let text = '';

          if (guesses[i]?.toLowerCase() === game.answer.title.toLowerCase()) {
            style = 'badge-success';
            text = guesses[i];
          } else if (guesses[i] === '') {
            style = 'badge-warning';
            text = 'Skipped';
          } else if (typeof guesses[i] === 'string') {
            style = 'badge-error';
            text = guesses[i];
          }

          return (
            <li
              key={i}
              className={['badge shadow max-w-xs truncate justify-start', style].join('\x20')}
            >
              {text}
            </li>
          );
        })}
      </ul>

      <button
        className="btn btn-error mx-auto shadow"
        disabled={guesses.length === 6 || gameOver > 0 || !isCompletionHydrated}
        onClick={() => giveUp(6)}
      >
        Give up
      </button>
    </section>
  );

  return { stats, gameBoard, isSyncPending };
}
