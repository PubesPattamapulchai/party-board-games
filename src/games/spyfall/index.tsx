import { useEffect, useRef, useState } from 'react';
import { Button, Modal, PlayerList, RoomCodeDisplay, Timer } from '../../shared/components';
import {
  beginSpyfallAccusation,
  finishSpyfallRound,
  removePlayer,
  resumeSpyfallPlaying,
  startGame,
  submitSpyfallGuess,
  submitSpyfallVote,
} from '../../shared/services/roomService';
import { getServerNow } from '../../shared/services/serverClockService';
import type { SpyfallPrivateState, SpyfallVote } from '../../shared/types/room';
import { secureRandom } from '../../shared/utils/random';
import { SPYFALL_DURATION_OPTIONS, SPYFALL_MINIMUM_PLAYERS } from './data/config';
import { SPYFALL_LOCATIONS } from './data/locations';
import {
  checkSpyfallEndCondition,
  createSpyfallAccusation,
  createSpyfallAccusationId,
  createSpyfallResult,
  createSpyfallRound,
  resumeSpyfallRound,
  tallySpyfallVotes,
} from './logic';
import type {
  SpyfallEndEvent,
  SpyfallGameProps,
  SpyfallGuessSelection,
  SpyfallVoteSelection,
} from './types';
import './styles.css';

type BusyAction = 'remove' | 'start' | 'accuse' | 'vote' | 'guess' | 'finish' | null;

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error('Spyfall action failed');
}

function getPrivateState(
  room: SpyfallGameProps['room'],
  playerId: SpyfallGameProps['currentPlayerId'],
): SpyfallPrivateState | undefined {
  return room.private[playerId];
}

export function SpyfallGame({ room, currentPlayerId }: SpyfallGameProps) {
  const [secretOpen, setSecretOpen] = useState(false);
  const [accusationOpen, setAccusationOpen] = useState(false);
  const [suspectUid, setSuspectUid] = useState('');
  const [voteSelection, setVoteSelection] = useState<SpyfallVoteSelection | null>(null);
  const [guessSelection, setGuessSelection] = useState<SpyfallGuessSelection | null>(null);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [error, setError] = useState<Error | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [durationSeconds, setDurationSeconds] = useState(room.state.durationSeconds);
  const resolvingGuessRef = useRef<string | null>(null);

  const currentPlayer = room.players[currentPlayerId];
  const privateState = getPrivateState(room, currentPlayerId);
  const isHost = room.hostUid === currentPlayerId;
  const playerIds = Object.keys(room.players);
  const currentRoundId = room.state.status === 'lobby' ? undefined : room.state.roundId;
  const playingRoundId = room.state.status === 'playing' ? room.state.roundId : null;
  const hasCurrentSecret = Boolean(
    privateState?.roundId &&
      (room.state.status === 'lobby' || privateState.roundId === room.state.roundId),
  );

  const accusationState = room.state.status === 'accusation' ? room.state : null;
  const accusationVotes = accusationState
    ? (room.spyVotes?.[accusationState.accusationId] ?? {})
    : {};
  const voteTally = accusationState
    ? tallySpyfallVotes(playerIds, accusationState.suspectUid, accusationVotes)
    : null;
  const selectedVoteChoice =
    accusationState && voteSelection?.accusationId === accusationState.accusationId
      ? voteSelection.choice
      : null;
  const voteLocked = Boolean(
    accusationState &&
      (privateState?.voteLocks?.[accusationState.accusationId] ||
        accusationVotes[currentPlayerId]),
  );
  const isSuspect = accusationState?.suspectUid === currentPlayerId;
  const selectedGuess =
    currentRoundId && guessSelection?.roundId === currentRoundId
      ? guessSelection.location
      : '';
  const guessSubmitted = Boolean(
    currentRoundId && room.spyGuess?.roundId === currentRoundId,
  );
  const suspectCandidates = Object.entries(room.players);
  const activeSuspectUid = room.players[suspectUid]
    ? suspectUid
    : (suspectCandidates[0]?.[0] ?? '');

  async function runAction(action: Exclude<BusyAction, null>, task: () => Promise<void>) {
    setBusyAction(action);
    setError(null);
    try {
      await task();
    } catch (actionError: unknown) {
      setError(normalizeError(actionError));
    } finally {
      setBusyAction(null);
    }
  }

  async function finishFromEvent(event: SpyfallEndEvent): Promise<void> {
    const resolution = checkSpyfallEndCondition(room, event);
    if (!resolution || room.state.status === 'lobby' || room.state.status === 'result') {
      return;
    }

    const result = createSpyfallResult(room, resolution, await getServerNow());
    await finishSpyfallRound(room.code, room.state.roundId, result.state);
  }

  useEffect(() => {
    const guess = room.spyGuess;
    if (
      !isHost ||
      room.state.status !== 'playing' ||
      !guess ||
      guess.roundId !== room.state.roundId ||
      resolvingGuessRef.current === guess.roundId
    ) {
      return;
    }

    resolvingGuessRef.current = guess.roundId;
    const resolution = checkSpyfallEndCondition(room, {
      kind: 'spy-guess',
      guessedLocation: guess.location,
    });

    if (!resolution) {
      return;
    }

    const { roundId } = room.state;
    void getServerNow()
      .then((now) =>
        finishSpyfallRound(room.code, roundId, createSpyfallResult(room, resolution, now).state),
      )
      .catch((resolutionError: unknown) => {
        resolvingGuessRef.current = null;
        setError(normalizeError(resolutionError));
      });
  }, [isHost, room]);

  const handleStartRound = (): void => {
    void runAction('start', async () => {
      const plan = createSpyfallRound(
        room, SPYFALL_LOCATIONS, await getServerNow(), secureRandom, durationSeconds,
      );
      await startGame(room.code, {
        gameType: 'spyfall',
        state: plan.state,
        privateState: plan.privateState,
        hostSecret: plan.hostSecret,
      });
      setSecretOpen(false);
    });
  };

  const handleBeginAccusation = (): void => {
    if (room.state.status !== 'playing' || !activeSuspectUid) {
      return;
    }

    const playingState = room.state;

    void runAction('accuse', async () => {
      const now = await getServerNow();
      const state = createSpyfallAccusation(
        playingState,
        activeSuspectUid,
        createSpyfallAccusationId(now),
        now,
      );
      await beginSpyfallAccusation(room.code, state);
      setAccusationOpen(false);
    });
  };

  const handleSubmitVote = (): void => {
    if (!accusationState || !selectedVoteChoice || voteLocked || isSuspect) {
      return;
    }

    void runAction('vote', async () => {
      await submitSpyfallVote(
        room.code,
        accusationState.accusationId,
        selectedVoteChoice,
        await getServerNow(),
      );
    });
  };

  const handleCloseVote = (): void => {
    if (!accusationState || !voteTally) {
      return;
    }

    if (
      voteTally.missingVoterIds.length > 0 &&
      !window.confirm(
        `ยังขาด ${String(voteTally.missingVoterIds.length)} คะแนน ปิดโหวตหรือไม่?`,
      )
    ) {
      return;
    }

    void runAction('finish', async () => {
      const resolution = checkSpyfallEndCondition(room, {
        kind: 'accusation',
        suspectUid: accusationState.suspectUid,
        tally: voteTally,
      });

      if (resolution) {
        const result = createSpyfallResult(room, resolution, await getServerNow());
        await finishSpyfallRound(room.code, accusationState.roundId, result.state);
        return;
      }

      await resumeSpyfallPlaying(
        room.code,
        accusationState.accusationId,
        resumeSpyfallRound(accusationState, voteTally),
      );
    });
  };

  const handleSubmitGuess = (): void => {
    if (
      room.state.status !== 'playing' ||
      !privateState?.isSpy ||
      !selectedGuess ||
      guessSubmitted
    ) {
      return;
    }

    const roundId = room.state.roundId;

    if (!window.confirm(`ยืนยันว่าเดาสถานที่เป็น “${selectedGuess}” ?`)) {
      return;
    }

    void runAction('guess', async () => {
      await submitSpyfallGuess(room.code, selectedGuess, roundId, await getServerNow());
    });
  };

  const handleTimerExpire = (): void => {
    if (!isHost || room.state.status !== 'playing') {
      return;
    }

    void runAction('finish', async () => {
      await finishFromEvent({ kind: 'timer', now: await getServerNow() });
    });
  };

  const handleHostEnd = (): void => {
    if (!isHost || room.state.status === 'lobby' || room.state.status === 'result') {
      return;
    }

    void runAction('finish', async () => {
      await finishFromEvent({ kind: 'host-ended' });
    });
  };

  const handleRemovePlayer = (playerId: string): void => {
    void runAction('remove', () => removePlayer(room.code, playerId));
  };

  const handleCopyPlayerLink = (): void => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', room.code);

    void navigator.clipboard
      .writeText(url.toString())
      .then(() => {
        setLinkCopied(true);
        window.setTimeout(() => {
          setLinkCopied(false);
        }, 1_200);
      })
      .catch(() => {
        window.prompt('คัดลอกลิงก์ผู้เล่น', url.toString());
      });
  };

  const missingPlayers = playerIds.length < SPYFALL_MINIMUM_PLAYERS;
  const startControls = isHost ? (
    <div className="spyfall-game__stack">
      <label className="spyfall-game__duration">
        เวลาต่อรอบ
        <select
          onChange={(event) => { setDurationSeconds(Number(event.currentTarget.value)); }}
          value={durationSeconds}
        >
          {SPYFALL_DURATION_OPTIONS.map(({ seconds, label }) => (
            <option key={seconds} value={seconds}>{label}</option>
          ))}
        </select>
      </label>
      {missingPlayers ? (
        <div className="spyfall-game__status" role="status">
          ต้องมีอย่างน้อย {SPYFALL_MINIMUM_PLAYERS} คน (ตอนนี้ {playerIds.length} คน)
        </div>
      ) : null}
      <Button disabled={missingPlayers} loading={busyAction === 'start'} onClick={handleStartRound}>
        {room.state.status === 'result' ? 'เริ่มรอบใหม่' : 'เริ่มรอบ'}
      </Button>
    </div>
  ) : null;

  if (!currentPlayer) {
    return <div className="spyfall-game__error">ไม่พบผู้เล่นปัจจุบันในห้องนี้</div>;
  }

  return (
    <main className="spyfall-game">
      <header className="spyfall-game__header">
        <div className="spyfall-game__logo" aria-hidden="true">
          🕵️
        </div>
        <div>
          <h1>Spyfall Connected</h1>
          <p>ถามให้จับพิรุธ แต่อย่าเผยสถานที่ให้ Spy รู้ตัว</p>
        </div>
      </header>

      {error ? (
        <div className="spyfall-game__error" role="alert">
          {error.message}
          <Button
            onClick={() => {
              setError(null);
            }}
            variant="ghost"
          >
            ปิด
          </Button>
        </div>
      ) : null}

      <div className="spyfall-game__grid">
        <section className="spyfall-game__panel spyfall-game__stack">
          <div className="spyfall-game__room-row">
            <RoomCodeDisplay code={room.code} copyLabel="คัดลอกรหัส" />
            <Button onClick={handleCopyPlayerLink} variant="secondary">
              {linkCopied ? 'คัดลอกแล้ว ✓' : 'คัดลอกลิงก์ผู้เล่น'}
            </Button>
          </div>

          <div className="spyfall-game__pills">
            <span>{isHost ? 'Host' : 'Player'}</span>
            <span>คุณ: {currentPlayer.name}</span>
            <span>{currentPlayer.connected ? 'ออนไลน์' : 'ออฟไลน์'}</span>
          </div>

          {hasCurrentSecret ? (
            <Button
              onClick={() => {
                setSecretOpen(true);
              }}
              variant="secondary"
            >
              🔒 แตะเพื่อดูการ์ดลับ
            </Button>
          ) : (
            <div className="spyfall-game__status">รอ Host เริ่มรอบ</div>
          )}

          {room.state.status === 'playing' ? (
            <div className="spyfall-game__stack">
              <Timer endsAt={room.state.endsAt} onExpire={handleTimerExpire} />
              {isHost ? (
                <div className="spyfall-game__actions">
                  <Button
                    onClick={() => {
                      setAccusationOpen(true);
                    }}
                    variant="danger"
                  >
                    กล่าวหา Spy
                  </Button>
                  <Button onClick={handleHostEnd} loading={busyAction === 'finish'}>
                    จบรอบโดย Host
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {accusationState ? (
            <div className="spyfall-game__vote spyfall-game__stack">
              <h2>
                {room.players[accusationState.suspectUid]?.name ?? 'ผู้เล่น'} เป็น Spy หรือไม่?
              </h2>
              {isSuspect ? (
                <div className="spyfall-game__status">
                  คุณถูกกล่าวหาว่าเป็น Spy และไม่มีสิทธิ์โหวตในข้อกล่าวหานี้
                </div>
              ) : (
                <>
                  <div className="spyfall-game__actions">
                    {(['yes', 'no'] satisfies SpyfallVote['choice'][]).map((choice) => (
                      <Button
                        disabled={voteLocked}
                        key={choice}
                        onClick={() => {
                          setVoteSelection({
                            accusationId: accusationState.accusationId,
                            choice,
                          });
                        }}
                        variant={choice === 'yes' ? 'danger' : 'secondary'}
                      >
                        {choice === 'yes' ? 'ใช่ เป็น Spy' : 'ไม่ใช่'}
                        {selectedVoteChoice === choice && !voteLocked ? ' ✓' : ''}
                      </Button>
                    ))}
                  </div>
                  <Button
                    disabled={!selectedVoteChoice || voteLocked}
                    loading={busyAction === 'vote'}
                    onClick={handleSubmitVote}
                  >
                    {voteLocked ? 'ล็อกคะแนนแล้ว ✓' : 'ล็อกคะแนน'}
                  </Button>
                </>
              )}

              {isHost && voteTally ? (
                <div className="spyfall-game__stack">
                  <div className="spyfall-game__status">
                    ส่งแล้ว {String(voteTally.eligibleVoterIds.length - voteTally.missingVoterIds.length)}/
                    {String(voteTally.eligibleVoterIds.length)} คน
                  </div>
                  <Button onClick={handleCloseVote} loading={busyAction === 'finish'}>
                    ปิดโหวตและเปิดผล
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {playingRoundId && privateState?.isSpy ? (
            <section className="spyfall-game__guess spyfall-game__stack">
              <h2>คุณเป็น Spy — เดาสถานที่</h2>
              <p>เลือกได้หนึ่งครั้งต่อรอบ เดาถูก Spy ชนะ เดาผิดฝ่ายผู้เล่นชนะ</p>
              <div className="spyfall-game__locations">
                {SPYFALL_LOCATIONS.map((location) => (
                  <button
                    className={
                      selectedGuess === location.name
                        ? 'spyfall-game__location spyfall-game__location--selected'
                        : 'spyfall-game__location'
                    }
                    disabled={guessSubmitted}
                    key={location.name}
                    onClick={() => {
                      setGuessSelection({
                        roundId: playingRoundId,
                        location: location.name,
                      });
                    }}
                    type="button"
                  >
                    {location.name}
                  </button>
                ))}
              </div>
              <Button
                disabled={!selectedGuess || guessSubmitted}
                loading={busyAction === 'guess'}
                onClick={handleSubmitGuess}
                variant="danger"
              >
                {guessSubmitted ? 'ส่งคำตอบแล้ว' : 'ยืนยันคำตอบ'}
              </Button>
            </section>
          ) : null}

          {room.state.status === 'result' ? (
            <section className="spyfall-game__result spyfall-game__stack">
              <strong>{room.state.resultText}</strong>
              {startControls}
            </section>
          ) : null}

          {room.state.status === 'lobby' ? startControls : null}
        </section>

        <aside className="spyfall-game__panel spyfall-game__stack">
          <h2>ผู้เล่น ({String(playerIds.length)} คน)</h2>
          <PlayerList
            currentPlayerId={currentPlayerId}
            players={room.players}
            {...(isHost && (room.state.status === 'lobby' || room.state.status === 'result')
              ? { onRemove: handleRemovePlayer }
              : {})}
          />
          <div className="spyfall-game__status">
            ผู้เล่นทั่วไปเห็นสถานที่เดียวกันและบทบาทย่อยของตัวเอง ส่วน Spy ไม่รู้สถานที่
          </div>
        </aside>
      </div>

      <Modal
        onClose={() => {
          setSecretOpen(false);
        }}
        open={secretOpen && hasCurrentSecret}
        title="การ์ดลับของคุณ"
      >
        {privateState?.isSpy ? (
          <div className="spyfall-game__secret spyfall-game__secret--spy">
            <strong>🕵️ SPY</strong>
            <p>คุณไม่รู้สถานที่ ฟังคำตอบและหาจังหวะเดาสถานที่</p>
          </div>
        ) : privateState ? (
          <div className="spyfall-game__secret">
            <span>สถานที่</span>
            <strong>{privateState.location}</strong>
            <p>บทบาทของคุณ: {privateState.role}</p>
          </div>
        ) : null}
      </Modal>

      <Modal
        onClose={() => {
          setAccusationOpen(false);
        }}
        open={accusationOpen && isHost && room.state.status === 'playing'}
        title="กล่าวหาใครว่าเป็น Spy?"
      >
        <div className="spyfall-game__stack">
          <select
            aria-label="ผู้ต้องสงสัย"
            onChange={(event) => {
              setSuspectUid(event.currentTarget.value);
            }}
            value={activeSuspectUid}
          >
            {suspectCandidates.map(([playerId, player]) => (
              <option key={playerId} value={playerId}>
                {player.name}
              </option>
            ))}
          </select>
          <Button onClick={handleBeginAccusation} loading={busyAction === 'accuse'} variant="danger">
            เปิดโหวตยืนยัน
          </Button>
        </div>
      </Modal>
    </main>
  );
}

export * from './data/locations';
export * from './data/config';
export * from './logic';
export * from './types';

export default SpyfallGame;
