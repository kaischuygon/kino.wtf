/** Validates the `?game=N` search param (1-based) shared by every game route. */
export function validateGameSearch(search: Record<string, unknown>): { game: number | undefined } {
  const gameValue =
    typeof search.game === 'number'
      ? search.game
      : typeof search.game === 'string' && search.game.trim() !== ''
        ? Number(search.game)
        : undefined;

  if (typeof gameValue !== 'number' || !Number.isFinite(gameValue) || gameValue < 1) {
    return { game: undefined };
  }

  return { game: Math.floor(gameValue) };
}
