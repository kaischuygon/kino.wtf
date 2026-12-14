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

export const Route = createFileRoute('/actors_/challenge')({
  validateSearch: validateGameSearch,
  component: ActorChallenge,
});

function AboutContent() {
  return (
    <>
      <p>
        A new challenge every week. Name movies the actor has appeared in. Any acting credit counts.
      </p>
      <GameHowToPlay
        items={[
          'Search for a movie and submit it as a guess.',
          `Name ${CHALLENGE_TARGET} correct movies to win.`,
          `You lose after ${CHALLENGE_STRIKES} wrong guesses.`,
          'Challenges are picked from well-known actors.',
        ]}
      />
    </>
  );
}

function ActorChallenge() {
  const route = getRoute('actorChallenge');
  const { game } = Route.useSearch();
  const navigate = useNavigate({ from: '/actors/challenge' });
  const onNormalizeGame = useCallback(
    (normalizedGame: number) =>
      navigate({
        to: '/actors/challenge',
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
      {({ games, gameIndex }) => <LoadedActorChallenge games={games} gameIndex={gameIndex} />}
    </GameRoutePage>
  );
}

function LoadedActorChallenge({
  games,
  gameIndex,
}: {
  games: ChallengeGameData[];
  gameIndex: number;
}) {
  const route = getRoute('actorChallenge');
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
