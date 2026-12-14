// TMDb search proxy for the guess box.
//
// GET /functions/v1/tmdb-search?type=movie|person&query=...
//
// Keeps the TMDb token server-side (secret TMDB_API_TOKEN) and always searches
// with include_adult=false, then drops anything TMDb still flags as adult.
// Results are trimmed to what the guess box renders.
//
// Deploy:  supabase functions deploy tmdb-search
// Secret:  supabase secrets set TMDB_API_TOKEN=<TMDb read access token>

const TMDB_BASE = 'https://api.themoviedb.org/3';
const IMAGE_BASE = 'https://image.tmdb.org/t/p/w92';
const MAX_RESULTS = 10;
const MAX_QUERY_LENGTH = 100;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

type SearchType = 'movie' | 'person';

interface TmdbMovie {
  id: number;
  title?: string;
  original_title?: string;
  poster_path?: string | null;
  adult?: boolean;
  video?: boolean;
}

interface TmdbPerson {
  id: number;
  name?: string;
  profile_path?: string | null;
  adult?: boolean;
}

function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extraHeaders },
  });
}

// Results carry only a name and picture: years, credits or "known for" lists
// would give away answers.
function toMovieResult(movie: TmdbMovie) {
  return {
    id: movie.id,
    kind: 'movie' as const,
    title: movie.title || movie.original_title || '',
    image: movie.poster_path ? `${IMAGE_BASE}${movie.poster_path}` : null,
  };
}

function toPersonResult(person: TmdbPerson) {
  return {
    id: person.id,
    kind: 'person' as const,
    title: person.name ?? '',
    image: person.profile_path ? `${IMAGE_BASE}${person.profile_path}` : null,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  const token = Deno.env.get('TMDB_API_TOKEN');
  if (!token) return json({ error: 'Search is not configured' }, 500);

  const url = new URL(req.url);
  const type = url.searchParams.get('type') as SearchType | null;
  const query = (url.searchParams.get('query') ?? '').trim().slice(0, MAX_QUERY_LENGTH);

  if (type !== 'movie' && type !== 'person') return json({ error: 'Invalid type' }, 400);
  if (query.length < 2) return json({ results: [] });

  const tmdbUrl = new URL(`${TMDB_BASE}/search/${type}`);
  tmdbUrl.searchParams.set('query', query);
  tmdbUrl.searchParams.set('include_adult', 'false');
  tmdbUrl.searchParams.set('language', 'en-US');
  tmdbUrl.searchParams.set('page', '1');

  const response = await fetch(tmdbUrl, {
    headers: { accept: 'application/json', Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return json({ error: 'Search failed' }, 502);

  const payload = (await response.json()) as { results?: unknown[] };
  const raw = Array.isArray(payload.results) ? payload.results : [];

  const results =
    type === 'movie'
      ? (raw as TmdbMovie[])
          .filter((movie) => !movie.adult && !movie.video && (movie.title || movie.original_title))
          .slice(0, MAX_RESULTS)
          .map(toMovieResult)
      : (raw as TmdbPerson[])
          .filter((person) => !person.adult && person.name)
          .slice(0, MAX_RESULTS)
          .map(toPersonResult);

  // TMDb search results change slowly; let browsers and the edge cache them.
  return json({ results }, 200, { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' });
});
