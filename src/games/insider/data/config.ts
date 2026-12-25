import type { InsiderRole } from '../../../shared/types/insider';

export interface InsiderRoleMeta {
  labelTh: string;
  icon: string;
  description: string;
}

export const INSIDER_MINIMUM_PLAYERS = 4;
export const INSIDER_QUESTION_DURATION_SECONDS = 5 * 60;
export const INSIDER_VOTE_DURATION_SECONDS = 60;
export const INSIDER_LOOP_LIMITS = { min: 1, max: 5, initial: 1 } as const;
export const INSIDER_SETTLE_GRACE_MS = 1_000;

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
