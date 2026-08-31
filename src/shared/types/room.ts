export type PlayerId = string;
export type RoomId = string;
export type RoomCode = string;
export type Timestamp = number;

export type GameType = 'spyfall' | 'insider' | 'werewolf';

export type RoomStatus =
  | 'lobby'
  | 'playing'
  | 'accusation'
  | 'questioning'
  | 'reveal'
  | 'result'
  | 'ready'
  | 'assigned'
  | 'night'
  | 'day'
  | 'dayDiscussion'
  | 'voting'
  | 'execution'
  | 'vote'
  | 'vote_result'
  | 'defense'
  | 'confirm_vote'
  | 'confirm_result'
  | 'gameover';

export type PlayerEliminationReason = 'vote' | 'night' | 'werewolf' | 'lover';

export interface Player {
  name: string;
  isHost: boolean;
  connected: boolean;
  joinedAt: Timestamp;
  assigned: boolean;
  alive?: boolean;
  eliminatedBy?: PlayerEliminationReason;
  eliminatedAt?: Timestamp;
}

export interface VoteSummary {
  yes: number;
  no: number;
}

interface SpyfallRoundFields {
  roundId: RoomId;
  roundNumber: number;
  durationSeconds: number;
  startedAt: Timestamp;
  endsAt: Timestamp;
  accusationId?: RoomId;
  suspectUid?: PlayerId;
  accusedAt?: Timestamp;
  lastVoteSummary?: VoteSummary;
}

export interface SpyfallLobbyState {
  status: 'lobby';
  roundNumber: number;
  durationSeconds: number;
}

export interface SpyfallPlayingState extends SpyfallRoundFields {
  status: 'playing';
}

export interface SpyfallAccusationState extends SpyfallRoundFields {
  status: 'accusation';
  accusationId: RoomId;
  suspectUid: PlayerId;
  accusedAt: Timestamp;
}

export interface SpyfallResultState extends SpyfallRoundFields {
  status: 'result';
  winner: 'spy' | 'citizens';
  resultText: string;
  endedAt: Timestamp;
}

export type SpyfallState =
  | SpyfallLobbyState
  | SpyfallPlayingState
  | SpyfallAccusationState
  | SpyfallResultState;

export type SpyfallPrivateState =
  | {
      isSpy: true;
      role: 'SPY';
      location: null;
      roundId: RoomId;
      roundNumber: number;
      voteLocks?: Record<RoomId, true>;
    }
  | {
      isSpy: false;
      role: string;
      location: string;
      roundId: RoomId;
      roundNumber: number;
      voteLocks?: Record<RoomId, true>;
    };

export interface SpyfallHostSecret {
  roundId: RoomId;
  spyUid: PlayerId;
  location: string;
}

export interface SpyfallVote {
  choice: 'yes' | 'no';
  submittedAt: Timestamp;
}

export interface SpyfallGuess {
  uid: PlayerId;
  location: string;
  roundId: RoomId;
  submittedAt: Timestamp;
}

export interface InsiderLobbyState {
  status: 'lobby';
  roundNumber: number;
}

interface InsiderRoundFields {
  roundId: RoomId;
  roundNumber: number;
  assignedAt: Timestamp;
  playerIds: PlayerId[];
}

export interface InsiderQuestioningState extends InsiderRoundFields {
  status: 'questioning';
  durationSeconds: number;
  startedAt: Timestamp;
  endsAt: Timestamp;
}

export interface InsiderRevealState extends InsiderRoundFields {
  status: 'reveal';
  secretWord: string;
  secretFound: boolean;
  revealedAt: Timestamp;
}

export interface InsiderVotingState extends InsiderRoundFields {
  status: 'voting';
  secretWord: string;
  secretFound: boolean;
  revealedAt: Timestamp;
  voteId: RoomId;
  durationSeconds: number;
  startedAt: Timestamp;
  endsAt: Timestamp;
}

export type InsiderWinner = 'insider' | 'commons';

export type InsiderResultReason =
  | 'word-not-found'
  | 'insider-identified'
  | 'insider-escaped'
  | 'vote-tied';

export interface InsiderResultState extends InsiderRoundFields {
  status: 'result';
  secretWord: string;
  secretFound: boolean;
  revealedAt: Timestamp;
  voteId: RoomId;
  winner: InsiderWinner;
  reason: InsiderResultReason;
  insiderUid: PlayerId;
  suspectedUid?: PlayerId;
  tiedCandidateIds: PlayerId[];
  voteSummary: Record<PlayerId, number>;
  endedAt: Timestamp;
}

export type InsiderState =
  | InsiderLobbyState
  | InsiderQuestioningState
  | InsiderRevealState
  | InsiderVotingState
  | InsiderResultState;

export type InsiderRole = 'MASTER' | 'INSIDER' | 'CITIZEN';

interface InsiderPrivateBase {
  roleTh: string;
  roundId: RoomId;
  roundNumber: number;
  voteLocks?: Record<RoomId, true>;
}

export type InsiderPrivateState =
  | (InsiderPrivateBase & {
      role: 'MASTER' | 'INSIDER';
      secretWord: string;
    })
  | (InsiderPrivateBase & {
      role: 'CITIZEN';
      secretWord: null;
    });

export interface InsiderVote {
  suspectUid: PlayerId;
  submittedAt: Timestamp;
}

export type InsiderVotes = Record<RoomId, Record<PlayerId, InsiderVote>>;

interface WerewolfPlayerBase extends Player {
  revealed: boolean;
}

export interface WerewolfAlivePlayer extends WerewolfPlayerBase {
  life: 'alive';
  alive: true;
  revealed: false;
}

export interface WerewolfDeadPlayer extends WerewolfPlayerBase {
  life: 'dead';
  alive: false;
  eliminatedBy: PlayerEliminationReason;
  eliminatedAt: Timestamp;
  revealedRole?: WerewolfRole;
}

export type WerewolfPlayer = WerewolfAlivePlayer | WerewolfDeadPlayer;

export interface WerewolfRole {
  key: string;
  name: string;
  th: string;
  cat: string;
  action: string;
  ability: string;
}

export interface WerewolfTeammate {
  uid: PlayerId;
  name: string;
}

export interface WerewolfResources {
  lastProtected?: PlayerId;
  witchHealUsed?: boolean;
  witchKillUsed?: boolean;
  princeProtectionUsed?: boolean;
  priestProtectionUsed?: boolean;
  huntressShotUsed?: boolean;
  convertedToWerewolf?: boolean;
}

export type WerewolfActionKind =
  | 'werewolf'
  | 'protect'
  | 'seer'
  | 'aura'
  | 'role-reveal'
  | 'find-seer'
  | 'same-team'
  | 'witch'
  | 'cupid'
  | 'generic';

export interface WerewolfTurnBehavior {
  kind: WerewolfActionKind;
  targetCount: number;
  optional: boolean;
  allowSelf: boolean;
  prompt: string;
}

export interface WerewolfTurnContext {
  wolfTarget?: PlayerId;
  wolfTargetName?: string;
}

export interface WerewolfLobbyTurn {
  active: false;
  state: 'lobby';
}

export interface WerewolfSleepTurn {
  active: false;
  state: 'sleep';
  night: number;
  phaseId?: RoomId;
}

export interface WerewolfActiveTurn {
  active: true;
  state: 'act';
  night: number;
  phaseId: RoomId;
  role: WerewolfRole;
  action: string;
  ability: string;
  behavior: WerewolfTurnBehavior;
  context: WerewolfTurnContext;
  resources: WerewolfResources;
  excludedTargets: PlayerId[];
  result?: string;
  ruleAudit?: 'team-v3';
}

export interface WerewolfDayTurn {
  active: false;
  state: 'day';
  night: number;
}

export interface WerewolfVoteTurn {
  active: false;
  state: 'vote';
  night: number;
  voteId: RoomId;
}

export interface WerewolfEliminatedTurn {
  active: false;
  state: 'eliminated';
}

export type WerewolfTurn =
  | WerewolfLobbyTurn
  | WerewolfSleepTurn
  | WerewolfActiveTurn
  | WerewolfDayTurn
  | WerewolfVoteTurn
  | WerewolfEliminatedTurn;

interface WerewolfPrivateBase {
  role: WerewolfRole;
  teammates?: WerewolfTeammate[];
  resources: WerewolfResources;
  turn: WerewolfTurn;
  loverUid?: PlayerId;
  loverName?: string;
}

export type WerewolfPrivateState =
  | (WerewolfPrivateBase & {
      life: 'alive';
      revealed: false;
    })
  | (WerewolfPrivateBase & {
      life: 'dead';
      revealed: boolean;
    });

export interface WerewolfFirstBallot {
  target: PlayerId;
}

export type WerewolfConfirmChoice = 'eliminate' | 'pardon';

export interface WerewolfConfirmBallot {
  choice: WerewolfConfirmChoice;
}

interface WerewolfStateBase {
  status: RoomStatus;
  phase: string;
  night: number;
}

export interface WerewolfLobbyState extends WerewolfStateBase {
  status: 'lobby';
  phase: 'lobby';
}

export interface WerewolfAssignedState extends WerewolfStateBase {
  status: 'assigned';
  phase: 'assigned';
  assignedAt?: Timestamp;
  roleKeys?: string[];
}

export interface WerewolfNightStartState extends WerewolfStateBase {
  status: 'night';
  phase: 'night_start';
}

export interface WerewolfNightState extends WerewolfStateBase {
  status: 'night';
  phase: 'night';
  phaseId: RoomId;
  step: number;
  total: number;
  durationSeconds: number;
  startedAt?: Timestamp;
  endsAt?: Timestamp;
  actionIndex?: number;
  actionSequence?: WerewolfPublicNightActionStep[];
  firstNightNoElimination?: boolean;
}

export interface WerewolfPublicNightActionStep {
  phaseId: RoomId;
  roleKey: string;
  roleName: string;
  roleTh: string;
  action: string;
  duplicate: boolean;
  behavior: WerewolfTurnBehavior;
}

export interface WerewolfNightActionStep extends WerewolfPublicNightActionStep {
  actorIds: PlayerId[];
}

export interface WerewolfDayDiscussionState extends WerewolfStateBase {
  status: 'dayDiscussion';
  phase: 'dayDiscussion';
  morningDeathIds: PlayerId[];
  startedAt: Timestamp;
  firstNightNoElimination: boolean;
}

interface WerewolfVotingBase extends WerewolfStateBase {
  status: 'voting';
  phase: 'voting';
  voteId: RoomId;
  alivePlayerIds: PlayerId[];
}

export interface WerewolfNominationState extends WerewolfVotingBase {
  stage: 'nomination';
  startedAt: Timestamp;
}

export interface WerewolfVotingDefenseState extends WerewolfVotingBase {
  stage: 'defense';
  candidateUid: PlayerId;
  score: number;
  firstBallots: Record<PlayerId, WerewolfFirstBallot>;
  defenseEndsAt: Timestamp;
  startedAt: Timestamp;
}

export interface WerewolfVotingConfirmationState extends WerewolfVotingBase {
  stage: 'confirmation';
  candidateUid: PlayerId;
  confirmId: RoomId;
  firstBallots: Record<PlayerId, WerewolfFirstBallot>;
  startedAt: Timestamp;
}

export type WerewolfVotingPhaseState =
  | WerewolfNominationState
  | WerewolfVotingDefenseState
  | WerewolfVotingConfirmationState;

export interface WerewolfExecutionState extends WerewolfStateBase {
  status: 'execution';
  phase: 'execution';
  candidateUid?: PlayerId;
  eliminated: boolean;
  eliminateCount: number;
  pardonCount: number;
  firstBallots: Record<PlayerId, WerewolfFirstBallot>;
  confirmBallots: Record<PlayerId, WerewolfConfirmBallot>;
  eliminatedPlayerIds: PlayerId[];
  princeProtected: boolean;
  closedAt: Timestamp;
  roleRevealed: false;
}

export interface WerewolfResultState extends WerewolfStateBase {
  status: 'result';
  phase: 'result';
  winner: 'villagers' | 'werewolves' | 'special';
  winnerLabel: string;
  reason: 'no-wolf-side' | 'wolf-side-parity' | 'tanner-executed' | 'manual-special';
  endedAt: Timestamp;
  roleRevealed: boolean;
}

export interface WerewolfNightTransitionState extends WerewolfStateBase {
  status: 'night';
  phase: 'night_transition';
  phaseId: RoomId;
  step?: number;
  total?: number;
  durationSeconds?: number;
}

export interface WerewolfDayState extends WerewolfStateBase {
  status: 'day';
  phase: 'day';
  morningDeaths?: string[];
  roleRevealed?: false;
  updatedAt?: Timestamp;
}

export interface WerewolfVoteState extends WerewolfStateBase {
  status: 'vote';
  phase: 'vote';
  voteId: RoomId;
  startedAt?: Timestamp;
}

export interface WerewolfVoteRevealState extends WerewolfStateBase {
  status: 'vote';
  phase: 'vote_reveal';
  voteId: RoomId;
  startedAt?: Timestamp;
  closedAt: Timestamp;
}

export interface WerewolfVoteResultState extends WerewolfStateBase {
  status: 'vote_result';
  phase: 'vote_result';
  voteResult: 'tie' | 'eliminated';
  firstBallots?: Record<PlayerId, WerewolfFirstBallot>;
  candidateUid?: PlayerId;
  eliminatedName?: string;
  roleRevealed: false;
  closedAt?: Timestamp;
}

export interface WerewolfDefenseState extends WerewolfStateBase {
  status: 'defense';
  phase: 'defense';
  voteId: RoomId;
  candidateUid: PlayerId;
  score: number;
  defenseEndsAt: Timestamp;
  firstBallots: Record<PlayerId, WerewolfFirstBallot>;
  startedAt: Timestamp;
}

export interface WerewolfConfirmVoteState extends WerewolfStateBase {
  status: 'confirm_vote';
  phase: 'confirm_vote';
  voteId: RoomId;
  confirmId: RoomId;
  candidateUid: PlayerId;
  firstBallots: Record<PlayerId, WerewolfFirstBallot>;
  startedAt: Timestamp;
}

export interface WerewolfConfirmRevealState extends WerewolfStateBase {
  status: 'confirm_vote';
  phase: 'confirm_reveal';
  voteId: RoomId;
  confirmId: RoomId;
  candidateUid: PlayerId;
  firstBallots: Record<PlayerId, WerewolfFirstBallot>;
  startedAt: Timestamp;
  closedAt: Timestamp;
}

export interface WerewolfConfirmResultState extends WerewolfStateBase {
  status: 'confirm_result';
  phase: 'confirm_result';
  candidateUid: PlayerId;
  eliminated: boolean;
  eliminateCount: number;
  pardonCount: number;
  confirmBallots: Record<PlayerId, WerewolfConfirmBallot>;
  firstBallots: Record<PlayerId, WerewolfFirstBallot>;
  closedAt: Timestamp;
  roleRevealed: false;
  gameOver?: true;
  winner?: string;
}

export interface WerewolfGameOverState extends WerewolfStateBase {
  status: 'gameover';
  phase: 'gameover';
  winner: string;
  roleRevealed?: false;
  endedAt?: Timestamp;
  reason?: 'no-wolf-side' | 'wolf-side-parity';
}

export type WerewolfState =
  | WerewolfLobbyState
  | WerewolfAssignedState
  | WerewolfNightStartState
  | WerewolfNightState
  | WerewolfNightTransitionState
  | WerewolfDayDiscussionState
  | WerewolfVotingPhaseState
  | WerewolfExecutionState
  | WerewolfResultState
  | WerewolfDayState
  | WerewolfVoteState
  | WerewolfVoteRevealState
  | WerewolfVoteResultState
  | WerewolfDefenseState
  | WerewolfConfirmVoteState
  | WerewolfConfirmRevealState
  | WerewolfConfirmResultState
  | WerewolfGameOverState;

export interface WerewolfAction {
  selected: PlayerId[];
  skipped: boolean;
  saveWolfTarget?: boolean;
  submittedAt: Timestamp;
}

export interface WerewolfTeamSignal {
  target: PlayerId;
  updatedAt: Timestamp;
}

export interface WerewolfTeamMessage {
  senderUid: PlayerId;
  text: string;
  createdAt: Timestamp;
}

export interface WerewolfVote extends WerewolfFirstBallot {
  submittedAt: Timestamp;
}

export interface WerewolfConfirmVote extends WerewolfConfirmBallot {
  submittedAt: Timestamp;
}

export type SpyfallVotes = Record<RoomId, Record<PlayerId, SpyfallVote>>;
export type WerewolfActions = Record<number, Record<RoomId, Record<PlayerId, WerewolfAction>>>;
export type WerewolfTeamSignals = Record<
  number,
  Record<RoomId, Record<string, Record<PlayerId, WerewolfTeamSignal>>>
>;
export type WerewolfTeamChat = Record<
  number,
  Record<RoomId, Record<string, Record<RoomId, WerewolfTeamMessage>>>
>;
export type WerewolfVotes = Record<RoomId, Record<PlayerId, WerewolfVote>>;
export type WerewolfConfirmVotes = Record<RoomId, Record<PlayerId, WerewolfConfirmVote>>;
export type VoteReceipts = Record<RoomId, Record<PlayerId, true>>;

export interface WerewolfNightResolution {
  night: number;
  wolfTarget?: PlayerId;
  protectedPlayerIds: PlayerId[];
  witchSaved: boolean;
  witchKillIds: PlayerId[];
  extraKillIds: PlayerId[];
}

export interface WerewolfEngineState {
  roleKeys: string[];
  actionSequence?: WerewolfNightActionStep[];
  nightResolution: WerewolfNightResolution;
  firstNightNoElimination: boolean;
}

export type GameState = SpyfallState | InsiderState | WerewolfState;
export type GamePrivateState = SpyfallPrivateState | InsiderPrivateState | WerewolfPrivateState;

export interface Room {
  code: RoomCode;
  gameType: GameType;
  hostUid: PlayerId;
  createdAt: Timestamp;
  players: Record<PlayerId, Player>;
  state: GameState;
  private: Record<PlayerId, GamePrivateState>;
}

export interface SpyfallRoom extends Room {
  gameType: 'spyfall';
  state: SpyfallState;
  private: Record<PlayerId, SpyfallPrivateState>;
  hostSecret?: SpyfallHostSecret;
  spyVotes?: SpyfallVotes;
  spyGuess?: SpyfallGuess;
}

export interface InsiderRoom extends Room {
  gameType: 'insider';
  state: InsiderState;
  private: Record<PlayerId, InsiderPrivateState>;
  insiderVotes?: InsiderVotes;
  insiderVoteReceipts?: VoteReceipts;
}

export interface WerewolfRoom extends Room {
  gameType: 'werewolf';
  players: Record<PlayerId, WerewolfPlayer>;
  state: WerewolfState;
  private: Record<PlayerId, WerewolfPrivateState>;
  actions?: WerewolfActions;
  teamSignals?: WerewolfTeamSignals;
  teamChat?: WerewolfTeamChat;
  votes?: WerewolfVotes;
  voteReceipts?: VoteReceipts;
  confirmVotes?: WerewolfConfirmVotes;
  confirmReceipts?: VoteReceipts;
  engine?: WerewolfEngineState;
}

export type GameRoom = SpyfallRoom | InsiderRoom | WerewolfRoom;

export function isSpyfallRoom(room: Room): room is SpyfallRoom {
  return room.gameType === 'spyfall';
}

export function isInsiderRoom(room: Room): room is InsiderRoom {
  return room.gameType === 'insider';
}

export function isWerewolfRoom(room: Room): room is WerewolfRoom {
  return room.gameType === 'werewolf';
}
