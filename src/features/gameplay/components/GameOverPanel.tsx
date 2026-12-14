import type { ReactNode } from 'react';
import ExpandableModal from '../../../components/ExpandableModal';
import RouteLinks from '../../../components/RouteLinks';
import type { Route } from '../../../routes';
import type { GameMode } from '../../../lib/gamePersistence';
import Countdown from './Countdown';
import DisplayStats, { type GameStats } from './DisplayStats';
import GameLeaderboard from './GameLeaderboard';
import LoadingImage from './LoadingImage';

/** Result card, stats, share, sync notice and leaderboard shown when a game ends. */
export default function GameOverPanel({
  gameOver,
  route,
  stats,
  image,
  imageAlt,
  children,
  share,
  gameMode,
  gameIndex,
  isLatestGame,
  userId,
  isConfigured,
  isSyncPending,
  onOpenLeaderboard,
}: {
  gameOver: 1 | 2;
  route: Route;
  stats: GameStats;
  image?: string | null;
  imageAlt?: string;
  /** Answer line(s) under the win/loss heading. */
  children: ReactNode;
  share: ReactNode;
  gameMode: GameMode | null;
  gameIndex: number;
  isLatestGame: boolean;
  userId: string | null;
  isConfigured: boolean;
  isSyncPending: boolean;
  onOpenLeaderboard?: () => void;
}) {
  return (
    <>
      <div className="card card-side bg-base-200 shadow">
        {image ? (
          <figure className="w-1/3">
            <ExpandableModal label={imageAlt ? `Enlarge image: ${imageAlt}` : 'Enlarge image'}>
              <div>
                <LoadingImage
                  key={image}
                  src={image}
                  alt={imageAlt ?? ''}
                  wrapperClassName="w-full"
                />
              </div>
            </ExpandableModal>
          </figure>
        ) : null}
        <div className="card-body text-center">
          <h2 className="font-display card-title justify-center">
            {gameOver === 1 ? '😔 You lost 😔' : '🎉 You won! 🎉'}
          </h2>
          {children}
          <p>Next game in:</p>
          <p>
            <Countdown frequency={route.frequency} />
          </p>
        </div>
      </div>

      <DisplayStats stats={stats} />

      {share}

      {isConfigured && userId && isSyncPending ? (
        <div className="alert alert-info py-2 text-sm">
          <span className="loading loading-spinner loading-xs" />
          <span>Syncing from cloud...</span>
        </div>
      ) : null}

      {gameMode ? (
        <GameLeaderboard
          enabled={isConfigured}
          gameMode={gameMode}
          gameIndex={gameIndex}
          userId={userId}
          pageSize={5}
          showCurrentUserPlacement
          title={
            isLatestGame
              ? route.frequency === 'weekly'
                ? "This Week's Top 5"
                : "Today's Top 5"
              : 'Top 5'
          }
        />
      ) : null}

      {gameMode && onOpenLeaderboard ? (
        <button className="btn btn-outline w-full" onClick={onOpenLeaderboard} type="button">
          View Full Leaderboard
        </button>
      ) : null}

      <h2 className="text-xl font-medium text-center">More games:</h2>
      <RouteLinks />
    </>
  );
}
