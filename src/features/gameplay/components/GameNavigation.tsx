import { FaChartBar, FaInfoCircle, FaTrophy } from 'react-icons/fa';
import { formatCamelCase } from '../../../helpers/gameHelpers';
import useModal from '../../../hooks/useModal';
import { type Route } from '../../../routes';
import type { GameStats } from './DisplayStats';
import DisplayStats from './DisplayStats';
import GameHistoryModal from '../../game-history/components/GameHistoryModal';
import useAuth from '../../../hooks/useAuth';
import { toGameMode } from '../../../lib/gameMode';
import GameLeaderboard from './GameLeaderboard';
import RouteEmoji from '../../../components/RouteEmoji';

export default function GameNavigation({
  stats,
  AboutContent,
  route,
  gameIndex,
  onOpenLeaderboard,
  showInlineLeaderboardModal = true,
}: {
  stats: GameStats;
  AboutContent: React.FC;
  route: Route;
  gameIndex: number;
  onOpenLeaderboard?: () => void;
  showInlineLeaderboardModal?: boolean;
}) {
  const { user, isConfigured } = useAuth();
  const gameMode = toGameMode(route.title);
  const { Modal: StatsModal, open: openStatsModal } = useModal();
  const { Modal: LeaderboardModal, open: openLeaderboardModal } = useModal();
  const { Modal: AboutModal, open: openAboutModal } = useModal();

  const title = `${formatCamelCase(route.title).toLowerCase()} #${gameIndex + 1}`;

  return (
    <div className="flex flex-col gap-1">
      <nav className="flex items-center justify-between" aria-label={`${title} tools`}>
        <div className="flex items-center">
          <button
            className="btn btn-ghost btn-square tooltip tooltip-right sm:tooltip-top"
            data-tip="Stats"
            aria-label="Stats"
            onClick={() => openStatsModal()}
          >
            <FaChartBar aria-hidden />
          </button>
          <StatsModal>
            <h2 className="font-bold text-xl mb-4 text-primary">
              <FaChartBar className="inline" />
              &nbsp;Stats
            </h2>
            <div className="text-center">
              <DisplayStats stats={stats} />
            </div>
          </StatsModal>
          {gameMode ? (
            <>
              <button
                className="btn btn-ghost btn-square tooltip tooltip-right sm:tooltip-top"
                data-tip="Leaderboard"
                aria-label="Leaderboard"
                onClick={() => (onOpenLeaderboard ? onOpenLeaderboard() : openLeaderboardModal())}
              >
                <FaTrophy aria-hidden />
              </button>
              {showInlineLeaderboardModal ? (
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
            </>
          ) : null}
        </div>
        <div className="flex items-center">
          <GameHistoryModal />
          <button
            className="btn btn-ghost btn-square tooltip tooltip-left sm:tooltip-top"
            data-tip="About"
            aria-label="About"
            onClick={() => openAboutModal()}
          >
            <FaInfoCircle aria-hidden />
          </button>
          <AboutModal>
            <h2 className="font-bold text-xl mb-4 text-primary">
              <FaInfoCircle className="inline" />
              &nbsp;About
            </h2>
            <div className="flex flex-col gap-2">
              <AboutContent />
            </div>
          </AboutModal>
        </div>
      </nav>
      <h1
        className="flex items-center justify-center min-w-0 font-display text-lg sm:text-xl whitespace-nowrap px-1"
        title={title}
      >
        <span className="shrink-0" aria-hidden="true">
          <RouteEmoji route={route} />
          &nbsp;
        </span>
        <span className="truncate min-w-0">{formatCamelCase(route.title).toLowerCase()}</span>
        <span className="shrink-0">&nbsp;#{gameIndex + 1}</span>
      </h1>
    </div>
  );
}
