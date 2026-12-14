import { formatCamelCase } from '../helpers/gameHelpers';
import routes from '../routes';
import { Link, useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { FaCheck, FaHourglassHalf, FaTimes } from 'react-icons/fa';
import RouteEmoji from './RouteEmoji';
import useModeProgress, { type ModeProgress } from '../features/gameplay/hooks/useModeProgress';
import { toGameMode } from '../lib/gameMode';

/** Icon-only result badge; the text lives in its tooltip and accessible name. */
const PROGRESS_BADGE: Record<
  Exclude<ModeProgress, 'notStarted'>,
  { icon: ReactNode; className: string; label: (period: string) => string }
> = {
  won: {
    icon: <FaCheck aria-hidden />,
    className: 'badge-success',
    label: (period) => `Solved ${period}'s game`,
  },
  lost: {
    icon: <FaTimes aria-hidden />,
    className: 'badge-error',
    label: (period) => `Missed ${period}'s game`,
  },
  inProgress: {
    icon: <FaHourglassHalf aria-hidden />,
    className: 'badge-outline',
    label: (period) => `${period}'s game is in progress`,
  },
};

function ProgressBadge({ progress, period }: { progress: ModeProgress; period: string }) {
  if (progress === 'notStarted') return null;
  const { icon, className, label } = PROGRESS_BADGE[progress];
  const raw = label(period);
  const text = raw.charAt(0).toUpperCase() + raw.slice(1);
  return (
    <span
      className={['badge badge-sm px-1.5', className].join('\x20')}
      role="img"
      aria-label={text}
      title={text}
    >
      {icon}
    </span>
  );
}

// btn-soft and btn-dash are competing styles, so each card gets exactly one.
const PROGRESS_CARD_CLASS: Record<ModeProgress, string> = {
  won: 'btn-soft btn-success',
  lost: 'btn-soft btn-error',
  inProgress: 'btn-dash',
  notStarted: 'btn-soft',
};

export default function RouteLinks() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const progress = useModeProgress();

  return routes
    .filter((route) => ![pathname, '/'].includes(route.link))
    .map((route) => {
      const mode = toGameMode(route.title);
      const modeProgress = mode ? progress[mode] : null;
      // Card color follows the current game's result; full class names so Tailwind keeps them.
      const alertColor = PROGRESS_CARD_CLASS[modeProgress ?? 'notStarted'];

      return (
        <Link
          key={route.link}
          className={[
            'btn btn-block btn-xl justify-start text-left h-full p-2 font-normal shadow',
            alertColor,
          ].join('\x20')}
          to={route.link}
          // Match the exact path: otherwise /actors counts as active on /actors/challenge
          // and the card picks up the active button style.
          activeOptions={{ exact: true }}
        >
          <div className="flex items-center gap-2 w-full">
            <div className="text-4xl w-12 shrink-0 text-center">
              <RouteEmoji route={route} />
            </div>
            <div className="w-full">
              <div className="flex gap-1 justify-between">
                <h2 className="font-display">{formatCamelCase(route.title)}</h2>
                <div className="flex flex-col-reverse sm:flex-row gap-1 items-end sm:items-center shrink-0">
                  {modeProgress ? (
                    <ProgressBadge
                      progress={modeProgress}
                      period={route.frequency === 'weekly' ? 'this week' : 'today'}
                    />
                  ) : null}
                  {route.frequency !== null ? (
                    <div
                      className={[
                        'badge badge-sm',
                        route.frequency === 'daily' ? 'badge-primary' : 'badge-secondary',
                      ].join('\x20')}
                    >
                      {formatCamelCase(route.frequency)}
                    </div>
                  ) : null}
                </div>
              </div>
              <p className="text-xs">{route.description}</p>
            </div>
          </div>
        </Link>
      );
    });
}
