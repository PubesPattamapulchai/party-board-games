import type { InsiderRole } from '../../../shared/types/room';
import type { InsiderRoleMeta } from '../types';

import { GAME_PLAYER_LIMITS } from '../../../shared/config/gameLimits';

export const INSIDER_MINIMUM_PLAYERS = GAME_PLAYER_LIMITS.insider.minimum;
export const INSIDER_MAXIMUM_PLAYERS = GAME_PLAYER_LIMITS.insider.maximum;
export const INSIDER_QUESTION_DURATION_SECONDS = 5 * 60;
export const INSIDER_VOTE_DURATION_SECONDS = 60;

export const INSIDER_ROLE_META: Readonly<Record<InsiderRole, InsiderRoleMeta>> = {
  MASTER: {
    labelTh: 'มาสเตอร์',
    icon: '🎙️',
    description: 'คุณเป็นผู้ตอบคำถามของกลุ่ม และคุณรู้คำลับ',
  },
  INSIDER: {
    labelTh: 'อินไซเดอร์',
    icon: '🕵️',
    description: 'คุณรู้คำลับและต้องช่วยชี้นำโดยไม่ให้ถูกจับได้',
  },
  CITIZEN: {
    labelTh: 'คนทั่วไป',
    icon: '👥',
    description: 'คุณไม่รู้คำลับ ช่วยกันถาม Master และตามหา Insider',
  },
};
