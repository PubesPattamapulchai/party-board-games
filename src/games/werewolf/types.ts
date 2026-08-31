import type {
  PlayerId,
  Timestamp,
  WerewolfAction,
  WerewolfConfirmBallot,
  WerewolfNightActionStep,
  WerewolfNightResolution,
  WerewolfPlayer,
  WerewolfPrivateState,
  WerewolfRole,
  WerewolfRoom,
  WerewolfState,
  WerewolfTurnBehavior,
} from '../../shared/types/room';

export type WerewolfRoleMode = 'never' | 'every' | 'first' | 'manual';
export type WerewolfAutomationLevel = 'auto' | 'manual';

export interface WerewolfRoleDefinition extends WerewolfRole {
  points: number | null;
  source: string;
  mode: WerewolfRoleMode;
  firstAction?: string;
  note?: string;
  automation: WerewolfAutomationLevel;
}

export interface WerewolfRolePreset {
  readonly playerCount: number;
  readonly source: 'online' | 'solo';
  readonly roleKeys: readonly string[];
}

export interface WerewolfAssignmentPlan {
  players: Record<PlayerId, WerewolfPlayer>;
  privateState: Record<PlayerId, WerewolfPrivateState>;
  roleKeys: string[];
  assignedAt: Timestamp;
}

export interface WerewolfNightSequenceOptions {
  night: number;
  firstNightNoElimination: boolean;
  manualActiveRoleKeys: readonly string[];
  now: Timestamp;
  random: () => number;
}

export interface WerewolfNightStepResult {
  resolution: WerewolfNightResolution;
  privateState: Record<PlayerId, WerewolfPrivateState>;
}

export interface WerewolfNightResult {
  deadPlayerIds: PlayerId[];
  players: Record<PlayerId, WerewolfPlayer>;
  privateState: Record<PlayerId, WerewolfPrivateState>;
}

export interface WerewolfNominationTally {
  counts: Record<PlayerId, number>;
  candidateUid?: PlayerId;
  topScore: number;
  tied: boolean;
  acceptedBallots: Record<PlayerId, { target: PlayerId }>;
}

export interface WerewolfConfirmationTally {
  eliminateCount: number;
  pardonCount: number;
  acceptedBallots: Record<PlayerId, WerewolfConfirmBallot>;
}

export interface WerewolfExecutionResult {
  eliminated: boolean;
  eliminatedPlayerIds: PlayerId[];
  princeProtected: boolean;
  specialWinner: boolean;
  players: Record<PlayerId, WerewolfPlayer>;
  privateState: Record<PlayerId, WerewolfPrivateState>;
}

export type WerewolfWinner = 'villagers' | 'werewolves' | 'special';

export type WerewolfWinCheck =
  | { ended: false; requiresHostDecision: false }
  | { ended: false; requiresHostDecision: true; specialRoleNames: string[] }
  | {
      ended: true;
      requiresHostDecision: false;
      winner: Exclude<WerewolfWinner, 'special'>;
      reason: 'no-wolf-side' | 'wolf-side-parity';
    };

export type WerewolfTransitionEvent =
  | { type: 'RESET_GAME' }
  | { type: 'ASSIGN_ROLES'; roleKeys: string[]; now: Timestamp }
  | {
      type: 'START_NIGHT';
      night: number;
      durationSeconds: number;
      actionSequence: WerewolfNightActionStep[];
      firstNightNoElimination: boolean;
      now: Timestamp;
    }
  | { type: 'ADVANCE_NIGHT'; now: Timestamp }
  | {
      type: 'FINISH_NIGHT';
      morningDeathIds: PlayerId[];
      firstNightNoElimination: boolean;
      now: Timestamp;
    }
  | { type: 'START_VOTING'; voteId: string; alivePlayerIds: PlayerId[]; now: Timestamp }
  | {
      type: 'CLOSE_NOMINATION';
      tally: WerewolfNominationTally;
      firstBallots: Record<PlayerId, { target: PlayerId }>;
      defenseDurationSeconds: number;
      now: Timestamp;
    }
  | { type: 'START_CONFIRMATION'; confirmId: string; now: Timestamp }
  | {
      type: 'CLOSE_CONFIRMATION';
      tally: WerewolfConfirmationTally;
      eliminatedPlayerIds: PlayerId[];
      princeProtected: boolean;
      now: Timestamp;
    }
  | { type: 'CONTINUE'; winCheck: WerewolfWinCheck; now: Timestamp }
  | { type: 'DECLARE_SPECIAL_WIN'; winnerLabel: string; now: Timestamp };

export interface WerewolfGameProps {
  room: WerewolfRoom;
  currentPlayerId: PlayerId;
}

export interface WerewolfActionSubmission extends Omit<WerewolfAction, 'submittedAt'> {
  submittedAt: Timestamp;
}

export interface WerewolfRoleBehavior extends WerewolfTurnBehavior {
  automation: WerewolfAutomationLevel;
}

export type WerewolfPhase = WerewolfState['phase'];
