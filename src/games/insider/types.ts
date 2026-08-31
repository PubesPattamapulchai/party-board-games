import type {
  InsiderPrivateState,
  InsiderQuestioningState,
  InsiderResultState,
  InsiderRoom,
  InsiderRole,
  InsiderVote,
  PlayerId,
  RoomId,
} from '../../shared/types/room';

export interface InsiderRoleMeta {
  labelTh: string;
  icon: string;
  description: string;
}

export interface InsiderRoundPlan {
  state: InsiderQuestioningState;
  privateState: Record<PlayerId, InsiderPrivateState>;
  secretWord: string;
}

export interface InsiderVoteTally {
  counts: Record<PlayerId, number>;
  eligibleVoterIds: PlayerId[];
  missingVoterIds: PlayerId[];
  tiedCandidateIds: PlayerId[];
  suspectedUid?: PlayerId;
}

export interface InsiderResultPlan {
  state: InsiderResultState;
}

export interface InsiderGameProps {
  room: InsiderRoom;
  currentPlayerId: PlayerId;
}

export interface InsiderVoteSelection {
  voteId: RoomId;
  suspectUid: PlayerId;
}

export type InsiderRoleAssignments = Record<PlayerId, InsiderRole>;
export type InsiderRoundVotes = Record<PlayerId, InsiderVote>;
