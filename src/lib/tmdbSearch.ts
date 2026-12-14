import { isSupabaseConfigured } from './supabase';

/**
 * Guess box search, backed by TMDb through the `tmdb-search` Supabase Edge
 * Function (supabase/functions/tmdb-search). The function holds the TMDb token
 * and only returns non-adult movies and people.
 */
export type TmdbSearchKind = 'movie' | 'person';

export interface TmdbSearchResult {
  id: number;
  kind: TmdbSearchKind;
  title: string;
  image?: string | null;
}

const MIN_QUERY_LENGTH = 2;
const MAX_CACHE_ENTRIES = 200;
const cache = new Map<string, Promise<TmdbSearchResult[]>>();

function isSearchResult(value: unknown): value is TmdbSearchResult {
  if (!value || typeof value !== 'object') return false;
  const result = value as TmdbSearchResult;
  return (
    typeof result.id === 'number' &&
    (result.kind === 'movie' || result.kind === 'person') &&
    typeof result.title === 'string' &&
    result.title.trim() !== ''
  );
}

export function normalizeSearchQuery(query: string) {
  return query.trim().replace(/\s+/g, ' ').toLowerCase();
}

export async function searchTmdb(kind: TmdbSearchKind, query: string): Promise<TmdbSearchResult[]> {
  const normalized = normalizeSearchQuery(query);
  if (!isSupabaseConfigured || normalized.length < MIN_QUERY_LENGTH) return [];

  const key = `${kind}:${normalized}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const url = new URL(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/tmdb-search`);
  url.searchParams.set('type', kind);
  url.searchParams.set('query', normalized);

  // Not abortable on purpose: the promise is cached and shared between callers.
  const request = fetch(url, {
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_KEY,
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_KEY}`,
    },
  })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Search failed (${response.status})`);
      const payload = (await response.json()) as { results?: unknown[] };
      return (payload.results ?? []).filter(isSearchResult);
    })
    .catch((error) => {
      cache.delete(key);
      throw error;
    });

  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, request);
  return request;
}

/** Lowercase, strip accents and punctuation, for lenient title comparison. */
export function normalizeTitle(title: string) {
  return title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
