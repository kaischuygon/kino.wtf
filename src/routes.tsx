export interface Route {
  title: string;
  emoji: string;
  link: string;
  description: string;
  frequency: 'daily' | 'weekly' | null;
  /** Challenge variant of another mode: shown with that mode's emoji plus CHALLENGE_EMOJI. */
  challenge?: boolean;
}

/** Marks the challenge variants of a mode, next to the mode's own emoji. */
export const CHALLENGE_EMOJI = '🎯';

/** Emoji as plain text, for places that can't render RouteEmoji (e.g. share text). */
export function routeEmojiText(route: Route) {
  return route.challenge ? `${route.emoji}${CHALLENGE_EMOJI}` : route.emoji;
}

const routes: Route[] = [
  { title: 'home', emoji: '🍿', link: '/', description: '', frequency: null },
  {
    title: 'actors',
    emoji: '🎭',
    link: '/actors',
    description: 'Guess the actor from their filmography.',
    frequency: 'daily',
  },
  {
    title: 'actorChallenge',
    emoji: '🎭',
    link: '/actors/challenge',
    description: 'Name 6 movies the actor has been in.',
    frequency: 'weekly',
    challenge: true,
  },
  {
    title: 'movies',
    emoji: '🎞️',
    link: '/movies',
    description: 'Guess the movie from the castlist.',
    frequency: 'daily',
  },
  {
    title: 'movieChallenge',
    emoji: '🎞️',
    link: '/movies/challenge',
    description: 'Name 6 actors in the movie.',
    frequency: 'weekly',
    challenge: true,
  },
  {
    title: 'directors',
    emoji: '🎥',
    link: '/directors',
    description: 'Guess the director from their films.',
    frequency: 'weekly',
  },
  {
    title: 'releaseDates',
    emoji: '📅',
    link: '/release-dates',
    description: 'Put the movies in release order.',
    frequency: 'daily',
  },
];

export type RouteTitle =
  'home' | 'actors' | 'movies' | 'directors' | 'releaseDates' | 'actorChallenge' | 'movieChallenge';

export const getRoute = (title: RouteTitle) => {
  return routes.find((r) => r.title === title) ?? routes[0];
};

export default routes;
