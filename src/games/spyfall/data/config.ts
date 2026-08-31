import { GAME_PLAYER_LIMITS } from '../../../shared/config/gameLimits';

export const SPYFALL_MINIMUM_PLAYERS = GAME_PLAYER_LIMITS.spyfall.minimum;
export const SPYFALL_MAXIMUM_PLAYERS = GAME_PLAYER_LIMITS.spyfall.maximum;

export const SPYFALL_DURATION_OPTIONS = [
  { seconds: 360, label: '6 นาที' },
  { seconds: 480, label: '8 นาที' },
  { seconds: 600, label: '10 นาที' },
  { seconds: 720, label: '12 นาที' },
] as const;
