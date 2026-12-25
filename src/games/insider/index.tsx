import { useState } from 'react';
import { Icon } from '../../shared/art/icons';
import { Button, Modal, PlayerList, RoomCodeDisplay, SecretReveal } from '../../shared/components';
import { useServerClock } from '../../shared/hooks/useServerClock';
import { useWakeLock } from '../../shared/hooks/useWakeLock';
import {
  finishInsiderMatchNow,
  openInsiderVoting,
  resetInsiderRoom,
  skipInsiderRoundNow,
  startInsiderMatch,
  startNextInsiderRound,
  submitInsiderSignal,
  submitInsiderVote,
} from '../../shared/services/insiderService';
import { removePlayer } from '../../shared/services/roomService';
import type { InsiderRoom } from '../../shared/types/insider';
import type { PlayerId, RoomCode, RoomId } from '../../shared/types/room';
import { INSIDER_LOOP_LIMITS } from './data/config';
import { INSIDER_WORDS } from './data/words';
import { needsSettling, normalizeInsiderWords } from './match';
import { MatchResultPanel, RoundResultPanel } from './ResultPanels';
import { MatchBar, QuestionPanel, RevealPanel, RoleCard, VotingPanel } from './RoundPanels';
import { SetupPanel } from './SetupPanel';
import { useInsiderJudge } from './useInsiderJudge';

export interface InsiderGameProps {
  room: InsiderRoom;
  currentPlayerId: PlayerId;
}

function deckKey(roomCode: RoomCode): string {
  return `insider:deck:${roomCode}`;
}

function readDeck(roomCode: RoomCode): string {
  try {
    return window.sessionStorage.getItem(deckKey(roomCode)) ?? INSIDER_WORDS.join('\n');
  } catch {
    return INSIDER_WORDS.join('\n');
  }
}

function playerRoomUrl(roomCode: RoomCode): string {
  return new URL(
    `${import.meta.env.BASE_URL}room/${encodeURIComponent(roomCode)}`,
    window.location.origin,
  ).toString();
}

export function InsiderGame({ room, currentPlayerId }: InsiderGameProps) {
  const [loops, setLoops] = useState<number>(INSIDER_LOOP_LIMITS.initial);
  const [wordText, setWordText] = useState(() => readDeck(room.code));
  const [secretOpenFor, setSecretOpenFor] = useState<RoomId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const { state, players, code } = room;
  const isHost = room.hostUid === currentPlayerId;
  const round = state.status === 'lobby' || state.status === 'result' ? null : state;
  const ownSecret = room.private[currentPlayerId];
  const secret = round && ownSecret?.roundId === round.roundId ? ownSecret : null;

  const now = useServerClock();
  const readyToSettle = now !== null && needsSettling(room, now);
  useInsiderJudge(code, isHost && readyToSettle, setError);
  const wakeLock = useWakeLock(isHost && round !== null);

  const run = (task: () => Promise<void>): void => {
    setBusy(true);
    setError(null);
    void task()
      .catch((taskError: unknown) => {
        setError(taskError instanceof Error ? taskError : new Error('ทำรายการไม่สำเร็จ'));
      })
      .finally(() => { setBusy(false); });
  };

  const changeWordText = (text: string): void => {
    setWordText(text);
    try {
      window.sessionStorage.setItem(deckKey(code), text);
    } catch {
      // Without storage the edited words are only lost on refresh.
    }
  };

  const copyPlayerLink = (): void => {
    const url = playerRoomUrl(code);
    void navigator.clipboard
      .writeText(url)
      .then(() => {
        setLinkCopied(true);
        window.setTimeout(() => { setLinkCopied(false); }, 1_200);
      })
      .catch(() => { window.prompt('คัดลอกลิงก์ผู้เล่น', url); });
  };

  const sharePlayerLink = (): void => {
    const share: unknown = Reflect.get(navigator, 'share');
    if (typeof share !== 'function') {
      copyPlayerLink();
      return;
    }
    const shared: unknown = Reflect.apply(share, navigator, [
      { title: 'Insider', text: `เข้าห้อง Insider รหัส ${code}`, url: playerRoomUrl(code) },
    ]);
    void Promise.resolve(shared).catch((shareError: unknown) => {
      if (!(shareError instanceof DOMException && shareError.name === 'AbortError')) copyPlayerLink();
    });
  };

  const roomTools = (
    <div className="game__room-row">
      <RoomCodeDisplay code={code} copyLabel="คัดลอกรหัส" />
      <Button onClick={copyPlayerLink} variant="secondary">
        {linkCopied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์ผู้เล่น'}
      </Button>
      <Button onClick={sharePlayerLink} variant="secondary">แชร์</Button>
    </div>
  );

  return (
    <main className="game game--insider" data-phase={state.status}>
      <header className="game__header">
        <div>
          <h1 className="lettering">Insider</h1>
          <p>ถามให้เจอคำ แล้วจับคนที่รู้อยู่ก่อนแล้ว</p>
        </div>
      </header>

      {error ? (
        <div className="game__error" role="alert">
          {error.message}
          <Button onClick={() => { setError(null); }} variant="ghost">ปิด</Button>
        </div>
      ) : null}

      <div className="game__grid">
        <section className="game__panel game__stack">
          {round && round.status !== 'roundResult' ? <MatchBar players={players} state={round} /> : null}
          {state.status === 'lobby' ? roomTools : null}

          {state.status === 'lobby' ? (
            <SetupPanel
              busy={busy}
              hostUid={room.hostUid}
              isHost={isHost}
              loops={loops}
              onLoopsChange={setLoops}
              onRemove={(playerId) => { run(() => removePlayer(code, playerId)); }}
              onStart={() => { run(() => startInsiderMatch(code, loops, normalizeInsiderWords(wordText))); }}
              onWordTextChange={changeWordText}
              players={players}
              wordText={wordText}
            />
          ) : null}
          {state.status === 'questioning' ? (
            <QuestionPanel
              awaitingHost={readyToSettle}
              busy={busy}
              isHost={isHost}
              masterUid={state.masterUid}
              isMaster={state.masterUid === currentPlayerId}
              key={state.roundId}
              onSignal={(found) => { run(() => submitInsiderSignal(code, state.roundId, found)); }}
              onSkip={() => { run(() => skipInsiderRoundNow(code, state.roundId)); }}
              state={state}
            />
          ) : null}
          {state.status === 'reveal' ? (
            <RevealPanel
              busy={busy}
              isHost={isHost}
              onOpenVoting={() => { run(() => openInsiderVoting(code, state.roundId)); }}
              state={state}
            />
          ) : null}
          {state.status === 'voting' ? (
            <VotingPanel
              awaitingHost={readyToSettle}
              busy={busy}
              currentPlayerId={currentPlayerId}
              key={state.voteId}
              onVote={(suspectUid) => { run(() => submitInsiderVote(code, state.voteId, suspectUid)); }}
              players={players}
              receiptIds={Object.keys(room.insiderVoteReceipts?.[state.voteId] ?? {})}
              state={state}
            />
          ) : null}
          {state.status === 'roundResult' ? (
            <RoundResultPanel
              busy={busy}
              isHost={isHost}
              onFinish={() => { run(() => finishInsiderMatchNow(code)); }}
              onNextRound={() => { run(() => startNextInsiderRound(code)); }}
              players={players}
              state={state}
            />
          ) : null}
          {state.status === 'result' ? (
            <MatchResultPanel
              busy={busy}
              isHost={isHost}
              onReset={() => { run(() => resetInsiderRoom(code)); }}
              players={players}
              state={state}
            />
          ) : null}

          {round?.status === 'roundResult' ? <MatchBar players={players} state={round} /> : null}
          {round && secret ? (
            <Button onClick={() => { setSecretOpenFor(round.roundId); }} variant="secondary">
              <Icon name="lock" /> ดูการ์ดลับของฉัน
            </Button>
          ) : null}
          {round && isHost && !wakeLock.supported ? (
            <p className="game__hint">เปิดหน้าจอนี้ค้างไว้ระหว่างแมตช์ ถ้าจอดับ เกมจะรอจนกว่าจะเปิดกลับมา</p>
          ) : null}
          {state.status === 'result' ? roomTools : null}
        </section>

        {state.status === 'lobby' && isHost ? null : (
          <aside className="game__panel game__stack">
            <h2>ผู้เล่น ({Object.keys(players).length})</h2>
            <PlayerList currentPlayerId={currentPlayerId} players={players} />
          </aside>
        )}
      </div>

      <Modal
        closeLabel="ซ่อนการ์ด"
        onClose={() => { setSecretOpenFor(null); }}
        open={secret !== null && secretOpenFor === secret.roundId}
        title="การ์ดลับของคุณ"
      >
        {secret ? <SecretReveal key={secret.roundId}><RoleCard secret={secret} /></SecretReveal> : null}
      </Modal>
    </main>
  );
}

export * from './data/config';
export * from './data/words';
export * from './match';

export default InsiderGame;
