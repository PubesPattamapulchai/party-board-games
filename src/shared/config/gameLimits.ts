import type { GameType } from '../types/room';

export interface GamePlayerLimit { readonly minimum: number; readonly maximum: number; }

export const GAME_PLAYER_LIMITS: Readonly<Record<GameType, GamePlayerLimit>> = {
  spyfall: { minimum: 3, maximum: 8 },
  insider: { minimum: 3, maximum: 6 },
  werewolf: { minimum: 4, maximum: 20 },
};

export function gamePlayerLimitText(gameType: GameType): string {
  const { minimum, maximum } = GAME_PLAYER_LIMITS[gameType];
  return `${String(minimum)}–${String(maximum)} คน`;
}
