import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { GameStats } from '../components/DisplayStats';
import type { Route } from '../../../routes';
import useAuth from '../../../hooks/useAuth';
import {
  loadPlayedGameForIndex,
  loadPlayedGames,
  loadGameState,
  loadGameStats,
  recordPlayedGame,
  saveGameState,
  saveGameStats,
  validateGameStatsIntegrity,
} from '../../../lib/gamePersistence';
import { toGameMode } from '../../../lib/gameMode';
import {
  clearStoredGameState,
  readStoredGameState,
  writeStoredGameState,
  type StoredGameState,
} from '../../../lib/gameStateStorage';
import { emitLeaderboardUpdated } from '../../../lib/leaderboardEvents';

function areStatsEqual(a: GameStats, b: GameStats) {
  return (
    a.gamesPlayed === b.gamesPlayed &&
    a.gamesWon === b.gamesWon &&
    a.streak === b.streak &&
    a.maxStreak === b.maxStreak
  );
}

function stateSignature(input: {
  gameIndex: number;
  guess: string;
  guesses: string[];
  gameOver: 0 | 1 | 2;
}) {
  return JSON.stringify([
    input.gameIndex,
    input.gameOver,
    input.guess,
    input.guesses.length,
    input.guesses,
  ]);
}

function buildCanonicalStatsFromModeHistory(params: {
  records: Awaited<ReturnType<typeof loadPlayedGames>>;
  gameMode: NonNullable<ReturnType<typeof toGameMode>>;
}): GameStats {
  const modeRecords = params.records
    .filter((record) => record.game_mode === params.gameMode)
    .sort((left, right) => {
      if (left.game_index !== right.game_index) {
        return left.game_index - right.game_index;
      }
      return new Date(left.finished_at).getTime() - new Date(right.finished_at).getTime();
    });

  let gamesPlayed = 0;
  let gamesWon = 0;
  let streak = 0;
  let maxStreak = 0;

  for (const record of modeRecords) {
    gamesPlayed += 1;
    if (record.did_win) {
      gamesWon += 1;
      streak += 1;
      if (streak > maxStreak) {
        maxStreak = streak;
      }
    } else {
      streak = 0;
    }
  }

  return {
    gamesPlayed,
    gamesWon,
    streak,
    maxStreak,
  };
}

export interface GameSessionOptions {
  route: Route;
  gameIndex: number;
  /** Index of today's (latest released) game; only it counts for leaderboards. */
  latestGameIndex: number;
  /** Stored with the finished game in the played-games archive. */
  answerTitle: string;
  /** Outcome after a guess: 0 = still playing, 1 = lost, 2 = won. */
  evaluate: (guesses: string[]) => 0 | 1 | 2;
  /** Adjust archived guesses before showing a game finished on another device. */
  normalizeArchivedGuesses?: (guesses: string[], didWin: boolean) => string[];
}

/**
 * Game-mode-agnostic session state: guesses, local draft cache, cloud sync,
 * stats and the played-games archive. Each mode supplies its own rules
 * (`evaluate`) and renders its own board.
 */
export default function useGameSession({
  route,
  gameIndex,
  latestGameIndex,
  answerTitle,
  evaluate,
  normalizeArchivedGuesses,
}: GameSessionOptions) {
  const { user, isConfigured } = useAuth();
  const gameMode = toGameMode(route.title);
  const storageScopeKey = isConfigured ? (user?.id ?? 'signed_out') : 'local';
  const currentStatsBootstrapKey =
    isConfigured && user && gameMode ? `${user.id}:${gameMode}` : null;
  const currentCompletionBootstrapKey =
    isConfigured && user && gameMode ? `${user.id}:${gameMode}:${gameIndex}` : null;

  /**
   * Local cache snapshot for the selected game index.
   *
   * Contract:
   * - This cache is a draft buffer, not the canonical persisted record.
   * - If the stored index does not match the currently selected index, it is discarded.
   */
  const savedStateSnapshot: StoredGameState = useMemo(() => {
    const canUseStorage = typeof window !== 'undefined';
    const defaultState: StoredGameState = {
      guess: '',
      guesses: [],
      gameOver: 0,
      gameIndex: gameIndex,
      updatedAt: 0,
      syncPending: false,
    };

    if (!canUseStorage) return defaultState;

    const parsed = readStoredGameState(route.title, storageScopeKey);
    if (!parsed) return defaultState;

    if (parsed.gameIndex !== gameIndex) {
      clearStoredGameState(route.title, storageScopeKey);
      return defaultState;
    }

    return {
      guess: parsed.guess,
      guesses: parsed.guesses,
      gameOver: parsed.gameOver,
      gameIndex: parsed.gameIndex,
      updatedAt: parsed.updatedAt,
      syncPending: parsed.syncPending,
    };
  }, [gameIndex, route, storageScopeKey]);

  const savedStats: GameStats = useMemo(() => {
    const canUseStorage = typeof window !== 'undefined';
    const defaultStats: GameStats = {
      gamesPlayed: 0,
      gamesWon: 0,
      streak: 0,
      maxStreak: 0,
    };

    if (!canUseStorage) return defaultStats;

    const key = `${route.title}_stats`;
    const raw = localStorage.getItem(key);
    if (!raw) return defaultStats;

    try {
      const parsed = JSON.parse(raw);
      return {
        gamesPlayed: Number.isFinite(parsed?.gamesPlayed) ? parsed.gamesPlayed : 0,
        gamesWon: Number.isFinite(parsed?.gamesWon) ? parsed.gamesWon : 0,
        streak: Number.isFinite(parsed?.streak) ? parsed.streak : 0,
        maxStreak: Number.isFinite(parsed?.maxStreak) ? parsed.maxStreak : 0,
      };
    } catch {
      localStorage.removeItem(key);
      return defaultStats;
    }
  }, [route]);

  const [guess, setGuess] = useState<string>(savedStateSnapshot.guess);
  const [guesses, setGuesses] = useState<string[]>(savedStateSnapshot.guesses);
  const [gameOver, setGameOver] = useState<0 | 1 | 2>(savedStateSnapshot.gameOver);
  const [stats, setStats] = useState<GameStats>(savedStats);
  const [isSyncPending, setIsSyncPending] = useState<boolean>(savedStateSnapshot.syncPending);
  const [statsBootstrapReadyKey, setStatsBootstrapReadyKey] = useState<string | null>(null);
  const [completionBootstrapReadyKey, setCompletionBootstrapReadyKey] = useState<string | null>(
    null,
  );
  const completionAlreadyAccountedRef = useRef<boolean>(savedStateSnapshot.gameOver > 0);
  const initialRemoteStatsRef = useRef<GameStats | null>(null);
  const remoteStateRef =
    useRef<ReturnType<typeof loadGameState> extends Promise<infer T> ? T : null>(null);
  const lastPersistedStateSignatureRef = useRef<string | null>(null);
  const inFlightStateSignatureRef = useRef<string | null>(null);
  const saveDebounceTimerRef = useRef<number | null>(null);
  const statsIntegrityCheckedKeyRef = useRef<string | null>(null);
  const localUpdatedAtRef = useRef<number>(savedStateSnapshot.updatedAt);
  const localSyncPendingRef = useRef<boolean>(savedStateSnapshot.syncPending);
  const lastStorageScopeRef = useRef<string>(storageScopeKey);
  const normalizeArchivedGuessesRef = useRef(normalizeArchivedGuesses);
  const evaluateRef = useRef(evaluate);
  useEffect(() => {
    normalizeArchivedGuessesRef.current = normalizeArchivedGuesses;
    evaluateRef.current = evaluate;
  });
  const isCompletionHydrated =
    !currentCompletionBootstrapKey || completionBootstrapReadyKey === currentCompletionBootstrapKey;

  useEffect(() => {
    let cancelled = false;

    Promise.resolve().then(() => {
      if (cancelled) return;
      setGuess(savedStateSnapshot.guess);
      setGuesses(savedStateSnapshot.guesses);
      setGameOver(savedStateSnapshot.gameOver);
      setIsSyncPending(savedStateSnapshot.syncPending);
      completionAlreadyAccountedRef.current = savedStateSnapshot.gameOver > 0;
      remoteStateRef.current = null;
      lastPersistedStateSignatureRef.current = null;
      inFlightStateSignatureRef.current = null;
      initialRemoteStatsRef.current = null;
    });

    return () => {
      cancelled = true;
    };
  }, [savedStateSnapshot, storageScopeKey]);

  /**
   * Bootstrap local state from remote storage and apply deterministic conflict resolution.
   *
   * Priority rules:
   * 1) Remote completed state wins over local in-progress state.
   * 2) Otherwise, remote state hydrates when local data is not marked sync-pending and remote
   *    has at least as much guess progress.
   *
   * This keeps DB as canonical while preserving local responsiveness/offline edits.
   */
  useEffect(() => {
    let mounted = true;

    if (!isConfigured || !user || !gameMode) {
      return () => {
        mounted = false;
      };
    }

    loadGameState(user.id, gameMode)
      .then((remoteState) => {
        if (!mounted) return;

        remoteStateRef.current = remoteState;

        if (remoteState?.game_index === gameIndex) {
          const localGuessCount = savedStateSnapshot.guesses.length;
          const remoteGuesses = Array.isArray(remoteState.guesses) ? remoteState.guesses : [];
          const remoteGuessCount = remoteGuesses.length;
          const localCompleted = savedStateSnapshot.gameOver > 0;
          const remoteCompleted = (remoteState.game_over ?? 0) > 0;

          const shouldUseRemote =
            (remoteCompleted && !localCompleted) ||
            (!localSyncPendingRef.current && remoteGuessCount >= localGuessCount);

          if (shouldUseRemote) {
            setGuess(remoteState.guess ?? '');
            setGuesses(remoteGuesses);
            setGameOver(remoteState.game_over ?? 0);
            if ((remoteState.game_over ?? 0) > 0) {
              completionAlreadyAccountedRef.current = true;
            }

            localSyncPendingRef.current = false;
            setIsSyncPending(false);
            localUpdatedAtRef.current = Date.now();
          }
        }
      })
      .catch((error) => {
        console.error('Failed to load remote game state', error);
      });

    loadPlayedGameForIndex({ userId: user.id, gameMode, gameIndex })
      .then((playedRecord) => {
        if (!mounted || !playedRecord) return;

        // Archive completion is canonical for resolved games.
        const archivedGuesses = Array.isArray(playedRecord.guesses) ? playedRecord.guesses : [];
        const normalizedGuesses = normalizeArchivedGuessesRef.current
          ? normalizeArchivedGuessesRef.current(archivedGuesses, playedRecord.did_win)
          : archivedGuesses;

        setGuess('');
        setGuesses(normalizedGuesses);
        setGameOver(playedRecord.did_win ? 2 : 1);
        completionAlreadyAccountedRef.current = true;
        localSyncPendingRef.current = false;
        setIsSyncPending(false);
        localUpdatedAtRef.current = Date.now();
      })
      .catch((error) => {
        console.error('Failed to load played game archive state', error);
      })
      .finally(() => {
        if (!mounted) return;
        setCompletionBootstrapReadyKey(`${user.id}:${gameMode}:${gameIndex}`);
      });

    loadGameStats(user.id, gameMode)
      .then((remoteStats) => {
        if (!mounted || !remoteStats) return;
        initialRemoteStatsRef.current = {
          gamesPlayed: remoteStats.gamesPlayed,
          gamesWon: remoteStats.gamesWon,
          streak: remoteStats.streak,
          maxStreak: remoteStats.maxStreak,
        };
        setStats({
          gamesPlayed: remoteStats.gamesPlayed,
          gamesWon: remoteStats.gamesWon,
          streak: remoteStats.streak,
          maxStreak: remoteStats.maxStreak,
        });
      })
      .catch((error) => {
        console.error('Failed to load remote stats', error);
      })
      .finally(() => {
        if (!mounted) return;
        setStatsBootstrapReadyKey(`${user.id}:${gameMode}`);
      });

    return () => {
      mounted = false;
    };
  }, [
    gameIndex,
    gameMode,
    isConfigured,
    savedStateSnapshot.gameOver,
    savedStateSnapshot.guesses,
    user,
  ]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (!isConfigured || !user || !gameMode) return;

    const key = `${user.id}:all-modes`;
    if (statsIntegrityCheckedKeyRef.current === key) return;
    statsIntegrityCheckedKeyRef.current = key;

    validateGameStatsIntegrity(user.id)
      .then((report) => {
        const mismatches = report.entries.filter((entry) => !entry.matches);
        if (mismatches.length === 0) return;
        console.warn('Game stats integrity mismatch detected', mismatches);
      })
      .catch((error) => {
        console.warn('Failed to run stats integrity validation', error);
      });
  }, [gameMode, isConfigured, user]);

  // Save stats to localStorage whenever they change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(`${route.title}_stats`, JSON.stringify(stats));
  }, [stats, route]);

  useEffect(() => {
    if (!isConfigured || !user || !gameMode) return;
    if (!currentStatsBootstrapKey || statsBootstrapReadyKey !== currentStatsBootstrapKey) return;

    const initialRemoteStats = initialRemoteStatsRef.current;
    if (initialRemoteStats && areStatsEqual(initialRemoteStats, stats)) {
      initialRemoteStatsRef.current = null;
      return;
    }

    saveGameStats(user.id, gameMode, stats).catch((error) => {
      console.error('Failed to save remote stats', error);
    });
  }, [currentStatsBootstrapKey, gameMode, isConfigured, stats, statsBootstrapReadyKey, user]);

  const updateStats = useCallback((gameStatus: number) => {
    setStats((currentStats) => {
      const newGamesPlayed = currentStats.gamesPlayed + 1;
      const newGamesWon = gameStatus === 2 ? currentStats.gamesWon + 1 : currentStats.gamesWon;
      const newStreak = gameStatus === 2 ? currentStats.streak + 1 : 0;
      const newMaxStreak = newStreak > currentStats.maxStreak ? newStreak : currentStats.maxStreak;

      return {
        gamesPlayed: newGamesPlayed,
        gamesWon: newGamesWon,
        streak: newStreak,
        maxStreak: newMaxStreak,
      };
    });
  }, []);

  // Save state to localStorage whenever it changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Avoid carrying old in-memory state into a newly selected auth scope.
    if (lastStorageScopeRef.current !== storageScopeKey) {
      lastStorageScopeRef.current = storageScopeKey;
      return;
    }

    const now = Date.now();
    localUpdatedAtRef.current = now;
    localSyncPendingRef.current = true;

    const state: StoredGameState = {
      guess: guess,
      guesses: guesses,
      gameIndex: gameIndex,
      gameOver: gameOver,
      updatedAt: now,
      syncPending: true,
    };

    writeStoredGameState(route.title, state, storageScopeKey);
  }, [guess, guesses, gameOver, route, gameIndex, storageScopeKey]);

  useEffect(() => {
    if (!isConfigured || !user || !gameMode) return;

    /**
     * Guard against downgrading a remote completed record with a local in-progress snapshot.
     * This can happen after reconnect/reload when local draft lags behind server truth.
     */
    const knownRemote = remoteStateRef.current;
    const remoteIsCompletedSameGame = Boolean(
      knownRemote && knownRemote.game_index === gameIndex && (knownRemote.game_over ?? 0) > 0,
    );
    if (remoteIsCompletedSameGame && gameOver === 0) {
      return;
    }

    const nextSignature = stateSignature({ gameIndex, guess, guesses, gameOver });
    if (nextSignature === lastPersistedStateSignatureRef.current) {
      return;
    }
    if (nextSignature === inFlightStateSignatureRef.current) {
      return;
    }

    if (
      knownRemote &&
      knownRemote.game_index === gameIndex &&
      stateSignature({
        gameIndex,
        guess: knownRemote.guess ?? '',
        guesses: Array.isArray(knownRemote.guesses) ? knownRemote.guesses : [],
        gameOver: (knownRemote.game_over ?? 0) as 0 | 1 | 2,
      }) === nextSignature
    ) {
      lastPersistedStateSignatureRef.current = nextSignature;
      return;
    }

    const nextState = {
      user_id: user.id,
      game_mode: gameMode,
      game_index: gameIndex,
      guess,
      guesses,
      game_over: gameOver,
    } as const;

    if (typeof window !== 'undefined' && saveDebounceTimerRef.current !== null) {
      window.clearTimeout(saveDebounceTimerRef.current);
    }

    if (typeof window === 'undefined') return;

    saveDebounceTimerRef.current = window.setTimeout(() => {
      inFlightStateSignatureRef.current = nextSignature;

      saveGameState(nextState)
        .then(() => {
          remoteStateRef.current = nextState;
          lastPersistedStateSignatureRef.current = nextSignature;
          inFlightStateSignatureRef.current = null;
          localSyncPendingRef.current = false;
          setIsSyncPending(false);

          const parsed = readStoredGameState(route.title, storageScopeKey);
          if (!parsed) return;

          const sameState =
            parsed.gameIndex === gameIndex &&
            parsed.gameOver === gameOver &&
            parsed.guess === guess &&
            parsed.guesses.length === guesses.length &&
            parsed.guesses.every((entry: string, idx: number) => entry === guesses[idx]);

          if (!sameState) return;

          const synced: StoredGameState = {
            guess,
            guesses,
            gameIndex: gameIndex,
            gameOver,
            updatedAt: localUpdatedAtRef.current,
            syncPending: false,
          };

          writeStoredGameState(route.title, synced, storageScopeKey);
        })
        .catch((error) => {
          inFlightStateSignatureRef.current = null;
          console.error('Failed to save remote game state', error);
        });
    }, 250);

    return () => {
      if (saveDebounceTimerRef.current !== null) {
        window.clearTimeout(saveDebounceTimerRef.current);
      }
    };
  }, [
    gameMode,
    gameIndex,
    gameOver,
    guess,
    guesses,
    isConfigured,
    route.title,
    storageScopeKey,
    user,
  ]);

  useEffect(() => {
    if (!isConfigured || !user || !gameMode) return;
    if (gameOver === 0) return;

    recordPlayedGame({
      userId: user.id,
      gameMode,
      gameIndex,
      answerTitle,
      didWin: gameOver === 2,
      guesses,
      leaderboardEligible: gameIndex === latestGameIndex,
    })
      .then(async () => {
        emitLeaderboardUpdated({ gameMode, gameIndex });

        // History play can complete older indexes; rebuild canonical streak from archive order.
        if (gameIndex === latestGameIndex) {
          return;
        }

        const records = await loadPlayedGames(user.id, 5000);
        const canonicalStats = buildCanonicalStatsFromModeHistory({ records, gameMode });
        setStats((current) => (areStatsEqual(current, canonicalStats) ? current : canonicalStats));
      })
      .catch((error) => {
        console.error('Failed to record played game', error);
      });
  }, [answerTitle, gameIndex, gameMode, gameOver, guesses, isConfigured, latestGameIndex, user]);

  /** Append a guess and finish the game if `evaluate` says so. */
  const submitGuess = useCallback(
    (newGuess: string) => {
      if (gameOver > 0) return;
      if (!isCompletionHydrated) return;

      const next = [...guesses, newGuess];
      const outcome = evaluateRef.current(next);
      setGuesses(next);
      setGuess('');

      if (outcome > 0) {
        if (!completionAlreadyAccountedRef.current) {
          completionAlreadyAccountedRef.current = true;
          updateStats(outcome);
        }
        setIsSyncPending(true);
        setGameOver(outcome);
      }
    },
    [gameOver, guesses, isCompletionHydrated, updateStats],
  );

  /** End the game as a loss, optionally padding guesses (e.g. with skips). */
  const giveUp = useCallback(
    (padTo = 0) => {
      if (gameOver > 0) return;
      if (!isCompletionHydrated) return;

      setGuesses((g) => [...g, ...Array.from({ length: Math.max(0, padTo - g.length) }, () => '')]);
      if (!completionAlreadyAccountedRef.current) {
        completionAlreadyAccountedRef.current = true;
        updateStats(1);
      }
      setIsSyncPending(true);
      setGameOver(1);
      setGuess('');
    },
    [gameOver, isCompletionHydrated, updateStats],
  );

  return {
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
  };
}
