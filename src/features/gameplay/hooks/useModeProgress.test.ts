import { describe, expect, it } from 'vitest';
import { modeProgress } from './useModeProgress';

const local = (gameIndex: number, gameOver: 0 | 1 | 2, guesses: string[] = []) => ({
  gameIndex,
  gameOver,
  guesses,
});

describe('modeProgress', () => {
  it('is null when nothing has been released', () => {
    expect(modeProgress({ currentIndex: -1, local: null, played: null })).toBeNull();
  });

  it('reads this browser’s saved state for the current game', () => {
    expect(modeProgress({ currentIndex: 3, local: local(3, 2), played: null })).toBe('won');
    expect(modeProgress({ currentIndex: 3, local: local(3, 1), played: null })).toBe('lost');
    expect(modeProgress({ currentIndex: 3, local: local(3, 0, ['x']), played: null })).toBe(
      'inProgress',
    );
    expect(modeProgress({ currentIndex: 3, local: local(3, 0), played: null })).toBe('notStarted');
  });

  it('ignores saved state from an earlier game', () => {
    expect(modeProgress({ currentIndex: 4, local: local(3, 2), played: null })).toBe('notStarted');
  });

  it('prefers the synced result, so games finished on another device count', () => {
    expect(
      modeProgress({
        currentIndex: 3,
        local: local(3, 0, ['x']),
        played: { game_index: 3, did_win: false },
      }),
    ).toBe('lost');
    expect(
      modeProgress({ currentIndex: 3, local: null, played: { game_index: 3, did_win: true } }),
    ).toBe('won');
  });
});
