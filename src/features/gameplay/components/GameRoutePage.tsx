import { useEffect, useState, type ReactNode } from 'react';
import { FaTrophy } from 'react-icons/fa';
import type { Route } from '../../../routes';
import useAuth from '../../../hooks/useAuth';
import { toGameMode } from '../../../lib/gameMode';
import { loadPublicGameCatalog } from '../../../lib/gameCatalog';
import useGameIndex from '../hooks/useGameIndex';
import GameLeaderboard from './GameLeaderboard';
import GameNavigation from './GameNavigation';
import type { GameStats } from './DisplayStats';

function Spinner({ id }: { id: string }) {
  return (
    <section id={id} className="p-2">
      <div className="flex items-center justify-center py-8">
        <span className="loading loading-spinner loading-md" />
      </div>
    </section>
  );
}

/**
 * Route-level loading for a game mode: resolves the game index (latest
 * released, or `?game=N` clamped to it), loads the released catalog, and
 * renders `children` once both are ready. `onNormalizeGame` is called with the
 * clamped 1-based game number when the URL asks for one that is out of range.
 */
export default function GameRoutePage<T>({
  route,
  game,
  onNormalizeGame,
  validate,
  children,
}: {
  route: Route;
  game: number | undefined;
  onNormalizeGame: (game: number) => void;
  validate: (value: unknown) => value is T;
  children: (props: { games: T[]; gameIndex: number }) => ReactNode;
}) {
  const forcedGameIndex = typeof game === 'number' ? game - 1 : undefined;
  const gameIndex = useGameIndex(route, forcedGameIndex);

  useEffect(() => {
    if (typeof game !== 'number' || gameIndex === null) return;
    if (game !== gameIndex + 1) onNormalizeGame(gameIndex + 1);
  }, [game, gameIndex, onNormalizeGame]);

  if (gameIndex === null) return <Spinner id={route.title} />;

  return (
    <CatalogLoader key={gameIndex} route={route} gameIndex={gameIndex} validate={validate}>
      {children}
    </CatalogLoader>
  );
}

function CatalogLoader<T>({
  route,
  gameIndex,
  validate,
  children,
}: {
  route: Route;
  gameIndex: number;
  validate: (value: unknown) => value is T;
  children: (props: { games: T[]; gameIndex: number }) => ReactNode;
}) {
  const gameMode = toGameMode(route.title);
  const [games, setGames] = useState<T[] | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  useEffect(() => {
    if (!gameMode) return;
    let mounted = true;

    loadPublicGameCatalog<T>({ gameMode, validate })
      .then((data) => {
        if (!mounted) return;
        setCatalogError(null);
        setGames(data);
      })
      .catch(() => {
        if (!mounted) return;
        setCatalogError('Could not load game catalog right now.');
        setGames([]);
      });

    return () => {
      mounted = false;
    };
  }, [gameMode, validate]);

  if (games === null) return <Spinner id={route.title} />;

  if (catalogError || games.length === 0) {
    return (
      <section id={route.title} className="p-2">
        <div className="alert alert-error text-sm">
          <span>{catalogError ?? 'No games are available in this mode yet. Check back soon!'}</span>
        </div>
      </section>
    );
  }

  if (gameIndex < 0 || gameIndex >= games.length) {
    const period = route.frequency === 'weekly' ? 'Week' : 'Day';
    return (
      <section id={route.title} className="p-2">
        <div className="alert alert-warning text-sm">
          <span>
            {period} #{gameIndex + 1} is not available yet. The latest available game is {period} #
            {games.length}.
          </span>
        </div>
      </section>
    );
  }

  return <>{children({ games, gameIndex })}</>;
}

/** Navigation bar, full leaderboard modal and the board for a loaded game. */
export function GameScreen({
  route,
  gameIndex,
  stats,
  AboutContent,
  LeaderboardModal,
  onOpenLeaderboard,
  children,
}: {
  route: Route;
  gameIndex: number;
  stats: GameStats;
  AboutContent: React.FC;
  LeaderboardModal: React.FC<{ children?: ReactNode; className?: string }>;
  onOpenLeaderboard: () => void;
  children: ReactNode;
}) {
  const { user, isConfigured } = useAuth();
  const gameMode = toGameMode(route.title);

  return (
    <section id={route.title} className="p-2">
      <GameNavigation
        stats={stats}
        AboutContent={AboutContent}
        route={route}
        gameIndex={gameIndex}
        onOpenLeaderboard={onOpenLeaderboard}
        showInlineLeaderboardModal={false}
      />
      {gameMode ? (
        <LeaderboardModal>
          <h2 className="font-bold text-xl mb-4 text-primary">
            <FaTrophy className="inline" />
            &nbsp;Leaderboard
          </h2>
          <GameLeaderboard
            enabled={isConfigured}
            gameMode={gameMode}
            gameIndex={gameIndex}
            userId={user?.id ?? null}
            pageSize={25}
            showPagination
            showTitle={false}
          />
        </LeaderboardModal>
      ) : null}
      {children}
    </section>
  );
}
