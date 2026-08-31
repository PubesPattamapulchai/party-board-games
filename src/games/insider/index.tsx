import { useMemo, useState } from 'react';
import { Button, Modal, PlayerList, RoomCodeDisplay, Timer } from '../../shared/components';
import {
  beginInsiderVoting,
  finishInsiderRound,
  getInsiderVotesForResolution,
  revealInsiderWord,
  startGame,
  submitInsiderVote,
} from '../../shared/services/roomService';
import { getServerNow } from '../../shared/services/serverClockService';
import type { InsiderPrivateState } from '../../shared/types/room';
import {
  INSIDER_QUESTION_DURATION_SECONDS,
  INSIDER_ROLE_META,
  INSIDER_VOTE_DURATION_SECONDS,
} from './data/config';
import { INSIDER_WORDS } from './data/words';
import {
  createInsiderResult,
  createInsiderReveal,
  createInsiderRound,
  createInsiderVoteId,
  createInsiderVoting,
  isInsiderVoteComplete,
  normalizeInsiderWords,
} from './logic';
import type { InsiderGameProps, InsiderVoteSelection } from './types';
import './styles.css';

type BusyAction = 'start' | 'reveal' | 'begin-vote' | 'vote' | 'result' | null;

const UINT32_RANGE = 0x1_0000_0000;

function secureRandom(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return (values[0] ?? 0) / UINT32_RANGE;
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error('Insider action failed');
}

function frozenDeckKey(roomCode: string): string {
  return `insider:frozen-words:${roomCode}`;
}

function playerRoomUrl(roomCode: string): URL {
  return new URL(
    `${import.meta.env.BASE_URL}room/${encodeURIComponent(roomCode)}`,
    window.location.origin,
  );
}

function readFrozenWords(roomCode: string): string[] {
  try {
    const stored = window.sessionStorage.getItem(frozenDeckKey(roomCode));
    if (!stored) {
      return [];
    }
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) && parsed.every((word) => typeof word === 'string')
      ? normalizeInsiderWords(parsed.join('\n'))
      : [];
  } catch {
    return [];
  }
}

function resultMessage(room: InsiderGameProps['room']): string {
  if (room.state.status !== 'result') {
    return '';
  }

  const insiderName = room.players[room.state.insiderUid]?.name ?? 'Insider';
  switch (room.state.reason) {
    case 'word-not-found':
      return `หาคำลับไม่สำเร็จ • ฝ่าย Insider ชนะ (${insiderName})`;
    case 'insider-identified':
      return `จับ Insider สำเร็จ • ฝ่าย Commons ชนะ • ${insiderName} คือ Insider`;
    case 'insider-escaped': {
      const suspectName = room.state.suspectedUid
        ? (room.players[room.state.suspectedUid]?.name ?? 'ผู้เล่นคนอื่น')
        : 'ผู้เล่นคนอื่น';
      return `โหวตผิดเป็น ${suspectName} • ฝ่าย Insider ชนะ (${insiderName})`;
    }
    case 'vote-tied':
      return `คะแนนเสมอ • ฝ่าย Insider ชนะ (${insiderName})`;
  }
}

function getPrivateState(
  room: InsiderGameProps['room'],
  currentPlayerId: InsiderGameProps['currentPlayerId'],
): InsiderPrivateState | undefined {
  return room.private[currentPlayerId];
}

export function InsiderGame({ room, currentPlayerId }: InsiderGameProps) {
  const [secretOpen, setSecretOpen] = useState(false);
  const [wordEditor, setWordEditor] = useState(() => INSIDER_WORDS.join('\n'));
  const [frozenWords, setFrozenWords] = useState(() => readFrozenWords(room.code));
  const [secretFoundSelection, setSecretFoundSelection] = useState<boolean | null>(null);
  const [voteSelection, setVoteSelection] = useState<InsiderVoteSelection | null>(null);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [error, setError] = useState<Error | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const currentPlayer = room.players[currentPlayerId];
  const privateState = getPrivateState(room, currentPlayerId);
  const isHost = room.hostUid === currentPlayerId;
  const playerIds = Object.keys(room.players);
  const roundPlayerIds = room.state.status === 'lobby' ? playerIds : room.state.playerIds;
  const wordCount = useMemo(() => normalizeInsiderWords(wordEditor).length, [wordEditor]);
  const currentRoundId = room.state.status === 'lobby' ? undefined : room.state.roundId;
  const hasCurrentPrivate = Boolean(
    privateState && currentRoundId && privateState.roundId === currentRoundId,
  );
  const votingState = room.state.status === 'voting' ? room.state : null;
  const receiptIds = votingState
    ? Object.keys(room.insiderVoteReceipts?.[votingState.voteId] ?? {})
    : [];
  const allVotesSubmitted = votingState
    ? isInsiderVoteComplete(votingState.playerIds, receiptIds)
    : false;
  const selectedSuspectUid =
    votingState && voteSelection?.voteId === votingState.voteId
      ? voteSelection.suspectUid
      : '';
  const voteLocked = Boolean(
    votingState && privateState?.voteLocks?.[votingState.voteId],
  );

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

  const getDeckForRound = (): string[] => {
    if (frozenWords.length > 0) {
      return frozenWords;
    }

    const prepared = normalizeInsiderWords(wordEditor);
    if (prepared.length === 0) {
      throw new Error('กรุณาใส่คำลับอย่างน้อย 1 คำ');
    }
    window.sessionStorage.setItem(frozenDeckKey(room.code), JSON.stringify(prepared));
    setFrozenWords(prepared);
    setWordEditor('');
    return prepared;
  };

  const handleStartRound = (): void => {
    void runAction('start', async () => {
      const now = await getServerNow();
      const plan = createInsiderRound(
        room,
        getDeckForRound(),
        now,
        secureRandom,
        INSIDER_QUESTION_DURATION_SECONDS,
      );
      await startGame(room.code, {
        gameType: 'insider',
        state: plan.state,
        privateState: plan.privateState,
      });
      setSecretOpen(false);
      setSecretFoundSelection(null);
      setVoteSelection(null);
    });
  };

  const handleReveal = (secretFound: boolean): void => {
    if (room.state.status !== 'questioning' || privateState?.role !== 'MASTER') {
      return;
    }

    const questioningState = room.state;
    const secretWord = privateState.secretWord;
    void runAction('reveal', async () => {
      const now = await getServerNow();
      const state = createInsiderReveal(questioningState, secretWord, secretFound, now);
      await revealInsiderWord(room.code, questioningState.roundId, state);
      setSecretFoundSelection(null);
    });
  };

  const handleBeginVoting = (): void => {
    if (room.state.status !== 'reveal') {
      return;
    }

    const revealState = room.state;
    void runAction('begin-vote', async () => {
      const now = await getServerNow();
      const voteId = createInsiderVoteId(now, secureRandom);
      const state = createInsiderVoting(
        revealState,
        voteId,
        now,
        INSIDER_VOTE_DURATION_SECONDS,
      );
      await beginInsiderVoting(room.code, state);
      setVoteSelection(null);
    });
  };

  const handleSubmitVote = (): void => {
    if (!votingState || !selectedSuspectUid || voteLocked) {
      return;
    }

    void runAction('vote', async () => {
      const now = await getServerNow();
      await submitInsiderVote(room.code, votingState.voteId, selectedSuspectUid, now);
    });
  };

  const handlePublishResult = (): void => {
    if (!votingState || privateState?.role !== 'INSIDER') {
      return;
    }

    void runAction('result', async () => {
      const votes = await getInsiderVotesForResolution(room.code, votingState.voteId);
      const now = await getServerNow();
      const plan = createInsiderResult(
        votingState,
        currentPlayerId,
        votes,
        votingState.playerIds,
        now,
      );
      await finishInsiderRound(room.code, plan.state);
    });
  };

  const handleCopyPlayerLink = (): void => {
    const url = playerRoomUrl(room.code);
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

  const handleSharePlayerLink = (): void => {
    const url = playerRoomUrl(room.code);
    const share: unknown = Reflect.get(navigator, 'share');
    if (typeof share === 'function') {
      const shareResult: unknown = Reflect.apply(share, navigator, [{
          title: 'Insider Room',
          text: `เข้าห้อง Insider รหัส ${room.code}`,
          url: url.toString(),
        }]);
      void Promise.resolve(shareResult).catch((shareError: unknown) => {
        if (!(shareError instanceof DOMException && shareError.name === 'AbortError')) {
          setError(normalizeError(shareError));
        }
      });
      return;
    }
    handleCopyPlayerLink();
  };

  if (!currentPlayer) {
    return <div className="insider-game__error">ไม่พบผู้เล่นปัจจุบันในห้องนี้</div>;
  }

  return (
    <main className="insider-game">
      <header className="insider-game__header">
        <div className="insider-game__logo" aria-hidden="true">◈</div>
        <div>
          <h1>Insider</h1>
          <p>ถามให้เจอคำ แล้วจับคนที่รู้อยู่ก่อนแล้ว</p>
        </div>
      </header>

      {error ? (
        <div className="insider-game__error" role="alert">
          {error.message}
          <Button onClick={() => { setError(null); }} variant="ghost">ปิด</Button>
        </div>
      ) : null}

      <div className="insider-game__grid">
        <section className="insider-game__panel insider-game__stack">
          <div className="insider-game__room-row">
            <RoomCodeDisplay code={room.code} copyLabel="คัดลอกรหัส" />
            <Button onClick={handleCopyPlayerLink} variant="secondary">
              {linkCopied ? 'คัดลอกแล้ว ✓' : 'คัดลอกลิงก์ผู้เล่น'}
            </Button>
            <Button onClick={handleSharePlayerLink} variant="secondary">แชร์</Button>
          </div>

          <div className="insider-game__pills">
            <span>{isHost ? 'Host' : 'Player'}</span>
            <span>คุณ: {currentPlayer.name}</span>
            <span>{currentPlayer.connected ? 'ออนไลน์' : 'ออฟไลน์'}</span>
          </div>

          {hasCurrentPrivate ? (
            <Button onClick={() => { setSecretOpen(true); }} variant="secondary">
              🔒 แตะเพื่อดูการ์ดลับ
            </Button>
          ) : (
            <div className="insider-game__status">รอ Host เริ่มรอบ</div>
          )}

          {room.state.status === 'lobby' && isHost ? (
            <section className="insider-game__stack">
              {frozenWords.length === 0 ? (
                <label className="insider-game__deck">
                  <span>คลังคำลับ • {wordCount.toLocaleString('th-TH')} คำ</span>
                  <textarea
                    aria-label="คลังคำลับ"
                    onChange={(event) => { setWordEditor(event.currentTarget.value); }}
                    value={wordEditor}
                  />
                  <small>หนึ่งคำต่อบรรทัด • คำซ้ำจะถูกตัดออก • ล็อกหลังเริ่มรอบ</small>
                  <Button
                    onClick={() => { setWordEditor(INSIDER_WORDS.join('\n')); }}
                    variant="ghost"
                  >
                    คืนค่าคำเริ่มต้น
                  </Button>
                </label>
              ) : (
                <div className="insider-game__status">
                  ล็อกคลังคำแล้ว {frozenWords.length.toLocaleString('th-TH')} คำ
                </div>
              )}
              <Button
                disabled={playerIds.length < 3 || playerIds.length > 6 || wordCount === 0}
                loading={busyAction === 'start'}
                onClick={handleStartRound}
              >
                🎲 สุ่ม Role + คำลับ
              </Button>
            </section>
          ) : null}

          {room.state.status === 'questioning' ? (
            <section className="insider-game__phase insider-game__stack">
              <span className="insider-game__eyebrow">QUESTIONING</span>
              <h2>ถาม Master เพื่อหาคำลับ</h2>
              <Timer
                endsAt={room.state.endsAt}
                label="เวลาถามคำลับที่เหลือ"
                onExpire={() => { handleReveal(false); }}
              />
              {privateState?.role === 'MASTER' ? (
                <div className="insider-game__stack">
                  <p>เมื่อกลุ่มตอบคำลับได้ ให้ Master ยืนยันผล</p>
                  <div className="insider-game__actions">
                    <Button
                      onClick={() => { setSecretFoundSelection(true); }}
                      variant="secondary"
                    >
                      เจอคำแล้ว
                    </Button>
                    <Button
                      onClick={() => { setSecretFoundSelection(false); }}
                      variant="danger"
                    >
                      หมดเวลา / ไม่เจอคำ
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {room.state.status === 'reveal' ? (
            <section className="insider-game__phase insider-game__stack">
              <span className="insider-game__eyebrow">REVEAL</span>
              <h2>คำลับคือ “{room.state.secretWord}”</h2>
              <p>{room.state.secretFound ? 'กลุ่มหาคำสำเร็จ' : 'กลุ่มหาคำไม่สำเร็จ'}</p>
              {isHost ? (
                <Button loading={busyAction === 'begin-vote'} onClick={handleBeginVoting}>
                  เปิดโหวตหา Insider
                </Button>
              ) : (
                <div className="insider-game__status">รอ Host เปิดโหวต</div>
              )}
            </section>
          ) : null}

          {votingState ? (
            <section className="insider-game__phase insider-game__stack">
              <span className="insider-game__eyebrow">VOTING</span>
              <h2>ใครคือ Insider?</h2>
              <Timer
                endsAt={votingState.endsAt}
                label="เวลาโหวตที่เหลือ"
                onExpire={privateState?.role === 'INSIDER' ? handlePublishResult : undefined}
              />
              {hasCurrentPrivate && roundPlayerIds.includes(currentPlayerId) ? (
                <>
                  <div className="insider-game__suspects">
                    {votingState.playerIds.map((playerId) => (
                      <button
                        className={
                          selectedSuspectUid === playerId
                            ? 'insider-game__suspect insider-game__suspect--selected'
                            : 'insider-game__suspect'
                        }
                        disabled={voteLocked}
                        key={playerId}
                        onClick={() => {
                          setVoteSelection({ voteId: votingState.voteId, suspectUid: playerId });
                        }}
                        type="button"
                      >
                        {room.players[playerId]?.name ?? 'ผู้เล่น'}
                      </button>
                    ))}
                  </div>
                  <Button
                    disabled={!selectedSuspectUid || voteLocked}
                    loading={busyAction === 'vote'}
                    onClick={handleSubmitVote}
                  >
                    {voteLocked ? 'ล็อกคะแนนแล้ว ✓' : 'ล็อกคะแนน'}
                  </Button>
                </>
              ) : (
                <div className="insider-game__status">
                  คุณเข้าหลังเริ่มรอบ กรุณารอ Host สุ่มรอบใหม่
                </div>
              )}
              <div className="insider-game__status">
                ส่งแล้ว {receiptIds.length}/{votingState.playerIds.length} คน
              </div>
              {privateState?.role === 'INSIDER' && allVotesSubmitted ? (
                <Button loading={busyAction === 'result'} onClick={handlePublishResult} variant="danger">
                  เปิดผลโหวต
                </Button>
              ) : null}
            </section>
          ) : null}

          {room.state.status === 'result' ? (
            <section className="insider-game__result insider-game__stack">
              <span className="insider-game__eyebrow">RESULT</span>
              <h2>{room.state.winner === 'commons' ? 'Commons ชนะ' : 'Insider ชนะ'}</h2>
              <p>{resultMessage(room)}</p>
              <p>คำลับ: <strong>{room.state.secretWord}</strong></p>
              {isHost ? (
                <Button loading={busyAction === 'start'} onClick={handleStartRound}>
                  🎲 สุ่มรอบใหม่
                </Button>
              ) : null}
            </section>
          ) : null}
        </section>

        <aside className="insider-game__panel insider-game__stack">
          <h2>ผู้เล่น ({playerIds.length} / 6)</h2>
          <PlayerList players={room.players} currentPlayerId={currentPlayerId} />
          <div className="insider-game__legend">
            <span>🎙️ Master รู้คำ</span>
            <span>🕵️ Insider รู้คำ</span>
            <span>👥 Commons ไม่รู้คำ</span>
          </div>
        </aside>
      </div>

      <Modal
        closeLabel="ซ่อนการ์ด"
        onClose={() => { setSecretOpen(false); }}
        open={secretOpen && hasCurrentPrivate}
        title="การ์ดลับของคุณ"
      >
        {privateState ? (
          <div className={`insider-game__secret insider-game__secret--${privateState.role.toLowerCase()}`}>
            <span className="insider-game__role-icon">{INSIDER_ROLE_META[privateState.role].icon}</span>
            <strong>{privateState.role}</strong>
            <h3>{INSIDER_ROLE_META[privateState.role].labelTh}</h3>
            <p>{INSIDER_ROLE_META[privateState.role].description}</p>
            {privateState.secretWord === null ? (
              <div className="insider-game__no-secret">คุณไม่ได้รับคำลับ</div>
            ) : (
              <div className="insider-game__word">
                <span>SECRET WORD</span>
                <strong>{privateState.secretWord}</strong>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <Modal
        onClose={() => { setSecretFoundSelection(null); }}
        open={secretFoundSelection !== null && room.state.status === 'questioning'}
        title="ยืนยันผลการถาม"
      >
        <div className="insider-game__stack">
          <p>
            {secretFoundSelection
              ? 'ยืนยันว่ากลุ่มหาคำลับสำเร็จแล้ว?'
              : 'ยืนยันว่าหมดเวลาหรือกลุ่มหาคำลับไม่สำเร็จ?'}
          </p>
          <Button
            loading={busyAction === 'reveal'}
            onClick={() => { handleReveal(secretFoundSelection ?? false); }}
            variant={secretFoundSelection ? 'primary' : 'danger'}
          >
            ยืนยันและเปิดคำลับ
          </Button>
        </div>
      </Modal>
    </main>
  );
}

export * from './data/config';
export * from './data/words';
export * from './logic';
export * from './types';

export default InsiderGame;
