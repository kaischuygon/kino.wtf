import { describe, expect, it } from 'vitest';
import {
  challengeShareScore,
  challengeShareTally,
  decodeChallengeGuess,
  resolveChallengeGuess,
  encodeChallengeGuess,
  scoreChallengeGuesses,
} from './useChallengeGame';
import { decodeOrder, encodeOrder, initialOrder } from './useReleaseDatesGame';
import { normalizeTitle } from '../../../lib/tmdbSearch';

describe('challenge guesses', () => {
  it('round-trips ids and titles, including colons in titles', () => {
    const raw = encodeChallengeGuess(603, 'The Matrix: Reloaded');
    expect(raw).toBe('603:The Matrix: Reloaded');
    expect(decodeChallengeGuess(raw)).toEqual({ id: 603, title: 'The Matrix: Reloaded' });
  });

  it('treats unencoded text as an unmatched guess', () => {
    expect(decodeChallengeGuess('Heat')).toEqual({ id: 0, title: 'Heat' });
  });

  it('counts unique correct answers and every miss', () => {
    const valid = new Set([1, 2, 3]);
    const { found, strikes } = scoreChallengeGuesses(
      ['1:A', '9:Wrong', '0:free text', '2:B', '1:A'],
      valid,
    );
    expect([...found]).toEqual([1, 2]);
    expect(strikes).toBe(2);
  });
});

describe('resolving challenge guesses', () => {
  const halloween = { id: 948, title: 'Halloween', link: '' };
  const thing = { id: 1091, title: 'The Thing', link: '' };
  const byId = new Map([halloween, thing].map((c) => [c.id, c]));
  const byTitle = new Map([halloween, thing].map((c) => [normalizeTitle(c.title), c]));
  const pick = (id: number, title: string) => ({ id, kind: 'movie' as const, title });

  it('matches a picked answer by id', () => {
    expect(resolveChallengeGuess(pick(948, 'Halloween'), 'Halloween', byId, byTitle)).toEqual({
      id: 948,
      title: 'Halloween',
    });
  });

  it('counts a same-named pick that is not the answer, using the answer id', () => {
    // The 2018 Halloween picked when the 1978 one is the answer.
    expect(resolveChallengeGuess(pick(424139, 'Halloween'), 'Halloween', byId, byTitle)).toEqual({
      id: 948,
      title: 'Halloween',
    });
  });

  it('matches typed text by name, ignoring case', () => {
    expect(resolveChallengeGuess(null, 'the thing', byId, byTitle)).toEqual({
      id: 1091,
      title: 'The Thing',
    });
  });

  it('keeps a wrong pick as a miss with its own id', () => {
    expect(resolveChallengeGuess(pick(78, 'Blade Runner'), 'Blade Runner', byId, byTitle)).toEqual({
      id: 78,
      title: 'Blade Runner',
    });
  });
});

describe('challenge share score', () => {
  it('always has six squares, one per answer to find', () => {
    expect(challengeShareScore(5)).toBe('🟩🟩🟩🟩🟩🟥');
    expect(challengeShareScore(6)).toBe('🟩🟩🟩🟩🟩🟩');
    expect(challengeShareScore(0)).toBe('🟥🟥🟥🟥🟥🟥');
    expect([...challengeShareScore(3)]).toHaveLength(6);
  });

  it('adds the miss count after the tally', () => {
    expect(challengeShareTally(5, 2)).toBe('5/6, 2 misses');
    expect(challengeShareTally(6, 1)).toBe('6/6, 1 miss');
    expect(challengeShareTally(6, 0)).toBe('6/6, 0 misses');
  });
});

describe('release-date orders', () => {
  const correct = [10, 20, 30, 40, 50, 60];

  it('accepts only permutations of the game movies', () => {
    expect(decodeOrder(encodeOrder([60, 50, 40, 30, 20, 10]), correct)).toEqual([
      60, 50, 40, 30, 20, 10,
    ]);
    expect(decodeOrder('10,20,30', correct)).toBeNull();
    expect(decodeOrder('10,10,30,40,50,60', correct)).toBeNull();
    expect(decodeOrder('10,20,30,40,50,99', correct)).toBeNull();
    expect(decodeOrder('', correct)).toBeNull();
  });

  it('shuffles deterministically per game and never starts solved', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const order = initialOrder(correct, seed);
      expect([...order].sort((a, b) => a - b)).toEqual(correct);
      expect(order).not.toEqual(correct);
      expect(initialOrder(correct, seed)).toEqual(order);
    }
  });
});

describe('normalizeTitle', () => {
  it('ignores case, accents and punctuation', () => {
    expect(normalizeTitle('Amélie')).toBe(normalizeTitle('amelie'));
    expect(normalizeTitle('Spider-Man: No Way Home')).toBe('spider man no way home');
    expect(normalizeTitle('Fast & Furious')).toBe(normalizeTitle('fast and furious'));
  });
});
