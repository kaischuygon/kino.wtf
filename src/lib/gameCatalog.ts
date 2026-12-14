import type { GameMode } from './gamePersistence';
import { supabase } from './supabase';

export interface GameData {
  answer: {
    id: number;
    title: string;
    image: string;
    URL: string;
  };
  hints: {
    title: string;
    image: string;
    link: string;
    year?: number;
  }[];
  trivia: {
    label: string;
    value: string;
  }[];
}

/** A valid answer in the actor/movie challenges: a movie or a cast member. */
export interface ChallengeCredit {
  id: number;
  title: string;
  image?: string | null;
  link: string;
  year?: number | null;
  /** TMDb vote count (actor challenge), used to rank well-known credits. */
  votes?: number;
  /** Character name (movie challenge). */
  character?: string | null;
}

/** actorChallenge: answer is the actor. movieChallenge: answer is the movie. */
export interface ChallengeGameData {
  answer: {
    id: number;
    title: string;
    image: string;
    URL: string;
    year?: number | null;
  };
  /** Every accepted answer, best known first. */
  credits: ChallengeCredit[];
}

export interface ReleaseDatesMovie {
  id: number;
  title: string;
  year: number;
  release_date: string;
  image: string;
  URL: string;
}

export interface ReleaseDatesGameData {
  answer: { id: number; title: string };
  /** In release order (oldest first). */
  movies: ReleaseDatesMovie[];
}

export function isValidGameData(value: unknown): value is GameData {
  if (!value || typeof value !== 'object') return false;
  const game = value as GameData;
  return Boolean(game.answer?.title && Array.isArray(game.hints) && Array.isArray(game.trivia));
}

export function isValidChallengeGameData(value: unknown): value is ChallengeGameData {
  if (!value || typeof value !== 'object') return false;
  const game = value as ChallengeGameData;
  return Boolean(
    game.answer?.title &&
    typeof game.answer.id === 'number' &&
    Array.isArray(game.credits) &&
    game.credits.length >= 6,
  );
}

export function isValidReleaseDatesGameData(value: unknown): value is ReleaseDatesGameData {
  if (!value || typeof value !== 'object') return false;
  const game = value as ReleaseDatesGameData;
  return Boolean(
    game.answer?.title &&
    Array.isArray(game.movies) &&
    game.movies.length >= 2 &&
    game.movies.every((movie) => typeof movie?.id === 'number' && movie.title),
  );
}

export async function loadPublicGameCatalog<T = GameData>(input: {
  gameMode: GameMode;
  maxIndex?: number | null;
  validate?: (value: unknown) => value is T;
}): Promise<T[]> {
  if (!supabase) return [];
  const validate = input.validate ?? (isValidGameData as unknown as (value: unknown) => value is T);

  const { data, error } = await supabase.rpc('get_public_game_catalog', {
    p_game_mode: input.gameMode,
    p_max_index:
      typeof input.maxIndex === 'number' && Number.isFinite(input.maxIndex)
        ? Math.max(0, Math.floor(input.maxIndex))
        : null,
  });

  if (error) throw error;

  const rows = (data ?? []) as Array<{
    game_index: number;
    game_data: unknown;
  }>;

  return rows
    .sort((left, right) => Number(left.game_index ?? 0) - Number(right.game_index ?? 0))
    .map((row) => row.game_data)
    .filter(validate);
}
