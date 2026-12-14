import type { Route } from '../routes';
import { GAME_MODES, type GameMode } from './gamePersistence';

export function toGameMode(routeTitle: Route['title']): GameMode | null {
  return (GAME_MODES as string[]).includes(routeTitle) ? (routeTitle as GameMode) : null;
}
