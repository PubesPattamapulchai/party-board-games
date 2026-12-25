import type { Player, PlayerId, RoomCode, RoomId, Timestamp, VoteReceipts } from './room';

export interface InsiderMatch {
  matchId: RoomId;
  /** Seat order, shuffled once per match. Everyone is Master once per loop in this order. */
  masterOrder: PlayerId[];
  loops: number;
  totalRounds: number;
  /** Holds every player, including those on 0. Security Rules use it as the match roster. */
  scores: Record<PlayerId, number>;
}

interface InsiderRoundBase {
  match: InsiderMatch;
  roundId: RoomId;
  roundNumber: number;
  masterUid: PlayerId;
}

export interface InsiderLobbyState {
  status: 'lobby';
  roundNumber: number;
}

export interface InsiderQuestioningState extends InsiderRoundBase {
  status: 'questioning';
  startedAt: Timestamp;
  endsAt: Timestamp;
}

export interface InsiderRevealState extends InsiderRoundBase {
  status: 'reveal';
  secretWord: string;
  revealedAt: Timestamp;
}

export interface InsiderVotingState extends InsiderRoundBase {
  status: 'voting';
  secretWord: string;
  voteId: RoomId;
  startedAt: Timestamp;
  endsAt: Timestamp;
}

export type InsiderOutcome =
  | 'word-not-found'
  | 'round-skipped'
  | 'insider-identified'
  | 'insider-escaped'
  | 'vote-tied';

export interface InsiderRoundResultState extends InsiderRoundBase {
  status: 'roundResult';
  secretWord: string;
  insiderUid: PlayerId;
  outcome: InsiderOutcome;
  /** Accepted votes: voter to suspect. */
  votes: Record<PlayerId, PlayerId>;
  /** Points from this round only. They are already included in match.scores. */
  gained: Record<PlayerId, number>;
  endedAt: Timestamp;
}

export interface InsiderResultState {
  status: 'result';
  match: InsiderMatch;
  /** Rounds played, which is lower than match.totalRounds when the Host ended the match early. */
  roundNumber: number;
  endedAt: Timestamp;
}

export type InsiderRoundState =
  | InsiderQuestioningState
  | InsiderRevealState
  | InsiderVotingState
  | InsiderRoundResultState;

export type InsiderState = InsiderLobbyState | InsiderRoundState | InsiderResultState;

export type InsiderRole = 'MASTER' | 'INSIDER' | 'CITIZEN';

interface InsiderPrivateBase {
  roundId: RoomId;
  roundNumber: number;
}

export type InsiderPrivateState =
  | (InsiderPrivateBase & { role: 'MASTER' | 'INSIDER'; secretWord: string })
  | (InsiderPrivateBase & { role: 'CITIZEN' });

/** Only the Host device can read this. The word of round n is words[n - 1]. */
export interface InsiderHostSecret {
  words: string[];
  roundId: RoomId;
  insiderUid: PlayerId;
}

export interface InsiderRoom {
  code: RoomCode;
  gameType: 'insider';
  hostUid: PlayerId;
  createdAt: Timestamp;
  players: Record<PlayerId, Player>;
  state: InsiderState;
  private: Record<PlayerId, InsiderPrivateState>;
  /** Round to the Master's answer: was the word found? */
  insiderSignals?: Record<RoomId, boolean>;
  insiderVoteReceipts?: VoteReceipts;
}
