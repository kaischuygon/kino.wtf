import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';
import GameHowToPlay from '../features/gameplay/components/GameHowToPlay';
import GameRoutePage, { GameScreen } from '../features/gameplay/components/GameRoutePage';
import useChallengeGame, {
  CHALLENGE_STRIKES,
  CHALLENGE_TARGET,
} from '../features/gameplay/hooks/useChallengeGame';
import useModal from '../hooks/useModal';
import { getRoute } from '../routes';
import { isValidChallengeGameData, type ChallengeGameData } from '../lib/gameCatalog';
import { validateGameSearch } from '../lib/gameSearch';

export const Route = createFileRoute('/movies_/challenge')({
  validateSearch: validateGameSearch,
  component: MovieChallenge,
});

function AboutContent() {
  return (
    <>
      <p>
        A new challenge every week. Name actors from the movie's cast. Anyone credited in the cast
        counts.
      </p>
      <GameHowToPlay
        items={[
          'Search for a actor and submit it as a guess.',
          `Name ${CHALLENGE_TARGET} correct actors to win.`,
          `You lose after ${CHALLENGE_STRIKES} wrong guesses.`,
          'Challenges are picked from well-known movies.',
        ]}
      />
    </>
  );
}

function MovieChallenge() {
  const route = getRoute('movieChallenge');
  const { game } = Route.useSearch();
  const navigate = useNavigate({ from: '/movies/challenge' });
  const onNormalizeGame = useCallback(
    (normalizedGame: number) =>
      navigate({
        to: '/movies/challenge',
        search: (prev) => ({ ...prev, game: normalizedGame }),
        replace: true,
      }),
    [navigate],
  );

  return (
    <GameRoutePage
      route={route}
      game={game}
      onNormalizeGame={onNormalizeGame}
      validate={isValidChallengeGameData}
    >
      {({ games, gameIndex }) => <LoadedMovieChallenge games={games} gameIndex={gameIndex} />}
    </GameRoutePage>
  );
}

function LoadedMovieChallenge({
  games,
  gameIndex,
}: {
  games: ChallengeGameData[];
  gameIndex: number;
}) {
  const route = getRoute('movieChallenge');
  const { Modal: LeaderboardModal, open: openLeaderboardModal } = useModal();
  const { gameBoard, stats } = useChallengeGame(route, games, gameIndex, openLeaderboardModal);

  return (
    <GameScreen
      route={route}
      gameIndex={gameIndex}
      stats={stats}
      AboutContent={AboutContent}
      LeaderboardModal={LeaderboardModal}
      onOpenLeaderboard={openLeaderboardModal}
    >
      {gameBoard}
    </GameScreen>
  );
}
