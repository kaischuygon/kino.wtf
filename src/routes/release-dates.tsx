import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';
import GameHowToPlay from '../features/gameplay/components/GameHowToPlay';
import GameRoutePage, { GameScreen } from '../features/gameplay/components/GameRoutePage';
import useReleaseDatesGame, {
  RELEASE_DATES_ATTEMPTS,
} from '../features/gameplay/hooks/useReleaseDatesGame';
import useModal from '../hooks/useModal';
import { getRoute } from '../routes';
import { isValidReleaseDatesGameData, type ReleaseDatesGameData } from '../lib/gameCatalog';
import { validateGameSearch } from '../lib/gameSearch';

export const Route = createFileRoute('/release-dates')({
  validateSearch: validateGameSearch,
  component: ReleaseDates,
});

function AboutContent() {
  return (
    <>
      <p>Put six movies in the order they were released. A new puzzle every day.</p>
      <GameHowToPlay
        items={[
          'Drag the movies (or use the arrows) so the oldest is at the top.',
          'Press Check order to submit. Movies in the right spot turn green.',
          `You have ${RELEASE_DATES_ATTEMPTS} tries to get the whole order right.`,
          "Dates are each movie's first release, according to TMDb.",
        ]}
      />
    </>
  );
}

function ReleaseDates() {
  const route = getRoute('releaseDates');
  const { game } = Route.useSearch();
  const navigate = useNavigate({ from: '/release-dates' });
  const onNormalizeGame = useCallback(
    (normalizedGame: number) =>
      navigate({
        to: '/release-dates',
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
      validate={isValidReleaseDatesGameData}
    >
      {({ games, gameIndex }) => <LoadedReleaseDates games={games} gameIndex={gameIndex} />}
    </GameRoutePage>
  );
}

function LoadedReleaseDates({
  games,
  gameIndex,
}: {
  games: ReleaseDatesGameData[];
  gameIndex: number;
}) {
  const route = getRoute('releaseDates');
  const { Modal: LeaderboardModal, open: openLeaderboardModal } = useModal();
  const { gameBoard, stats } = useReleaseDatesGame(route, games, gameIndex, openLeaderboardModal);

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
