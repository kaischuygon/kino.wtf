import { CHALLENGE_EMOJI, type Route } from '../routes';

/**
 * A mode's emoji. Challenge modes reuse their base mode's emoji with a small
 * CHALLENGE_EMOJI badge in the corner. Sizes with the surrounding font.
 */
export default function RouteEmoji({ route }: { route: Route }) {
  // Decorative: every use sits next to the mode's name.
  if (!route.challenge) return <span aria-hidden="true">{route.emoji}</span>;

  return (
    <span className="relative inline-block mr-[0.3em]" aria-hidden="true">
      <span aria-hidden>{route.emoji}</span>
      <span
        aria-hidden
        className="absolute -right-[0.45em] -bottom-[0.15em] text-[0.6em] leading-none"
      >
        {CHALLENGE_EMOJI}
      </span>
    </span>
  );
}
