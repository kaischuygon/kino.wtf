import { useEffect, useState } from 'react';
import useAuth from '../../../hooks/useAuth';
import { GAME_MODES, loadPlayedGames, type GameMode } from '../../../lib/gamePersistence';
import { loadCurrentGameIndex } from '../../../lib/gameRelease';
import { readStoredGameState, type LocalGameStateSnapshot } from '../../../lib/gameStateStorage';

/** How far the player is with the mode's current (latest released) game. */
export type ModeProgress = 'won' | 'lost' | 'inProgress' | 'notStarted';

/**
 * Progress on the current game, from the synced result (any device) or else
 * this browser's saved state. Null when the mode has no released game.
 */
export function modeProgress(input: {
  currentIndex: number;
  local: Pick<LocalGameStateSnapshot, 'gameIndex' | 'gameOver' | 'guesses'> | null;
  played: { game_index: number; did_win: boolean } | null;
}): ModeProgress | null {
  const { currentIndex, local, played } = input;
  if (currentIndex < 0) return null;

  if (played && played.game_index === currentIndex) return played.did_win ? 'won' : 'lost';

  if (local && local.gameIndex === currentIndex) {
    if (local.gameOver === 2) return 'won';
    if (local.gameOver === 1) return 'lost';
    if (local.guesses.length > 0) return 'inProgress';
  }

  return 'notStarted';
}

/** Progress for every mode's current game; a mode is missing until known. */
export default function useModeProgress(): Partial<Record<GameMode, ModeProgress | null>> {
  const { user, isConfigured, loading } = useAuth();
  const userId = user?.id ?? null;
  const [progress, setProgress] = useState<Partial<Record<GameMode, ModeProgress | null>>>({});

  useEffect(() => {
    if (!isConfigured || loading) return;
    let mounted = true;
    // Same scope the game pages save under (see useGameSession).
    const storageScope = userId ?? 'signed_out';

    const load = async () => {
      const [indices, played] = await Promise.all([
        Promise.all(GAME_MODES.map((mode) => loadCurrentGameIndex(mode).catch(() => -1))),
        userId ? loadPlayedGames(userId, 50).catch(() => []) : Promise.resolve([]),
      ]);
      if (!mounted) return;

      const next: Partial<Record<GameMode, ModeProgress | null>> = {};
      GAME_MODES.forEach((mode, i) => {
        const currentIndex = indices[i];
        next[mode] = modeProgress({
          currentIndex,
          local: readStoredGameState(mode, storageScope),
          played:
            played.find((game) => game.game_mode === mode && game.game_index === currentIndex) ??
            null,
        });
      });
      setProgress(next);
    };

    void load();
    return () => {
      mounted = false;
    };
  }, [isConfigured, loading, userId]);

  return progress;
}
