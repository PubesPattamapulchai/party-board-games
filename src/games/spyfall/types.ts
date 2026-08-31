import type {
  PlayerId,
  RoomId,
  SpyfallHostSecret,
  SpyfallPlayingState,
  SpyfallPrivateState,
  SpyfallResultState,
  SpyfallRoom,
  SpyfallVote,
  VoteSummary,
} from '../../shared/types/room';

export interface SpyfallLocation {
  readonly name: string;
  readonly roles: readonly string[];
}

export interface SpyfallRoundPlan {
  state: SpyfallPlayingState;
  privateState: Record<PlayerId, SpyfallPrivateState>;
  hostSecret: SpyfallHostSecret;
}

export interface SpyfallVoteTally extends VoteSummary {
  eligibleVoterIds: PlayerId[];
  missingVoterIds: PlayerId[];
  unanimous: boolean;
}

export type SpyfallWinner = 'spy' | 'citizens';

export type SpyfallResolutionReason =
  | 'timeout'
  | 'host-ended'
  | 'spy-guessed-correctly'
  | 'spy-guessed-incorrectly'
  | 'spy-accused'
  | 'citizen-accused';

export interface SpyfallResolution {
  winner: SpyfallWinner;
  reason: SpyfallResolutionReason;
}

export type SpyfallEndEvent =
  | {
      kind: 'timer';
      now: number;
    }
  | {
      kind: 'host-ended';
    }
  | {
      kind: 'spy-guess';
      guessedLocation: string;
    }
  | {
      kind: 'accusation';
      suspectUid: PlayerId;
      tally: SpyfallVoteTally;
    };

export interface SpyfallResultPlan {
  state: SpyfallResultState;
  resolution: SpyfallResolution;
}

export interface SpyfallGameProps {
  room: SpyfallRoom;
  currentPlayerId: PlayerId;
}

export interface SpyfallVoteSelection {
  accusationId: RoomId;
  choice: SpyfallVote['choice'];
}

export interface SpyfallGuessSelection {
  roundId: RoomId;
  location: string;
}
