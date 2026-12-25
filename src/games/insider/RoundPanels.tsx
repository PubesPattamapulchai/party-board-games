import { useState } from 'react';
import { Button, Modal, Timer } from '../../shared/components';
import type {
  InsiderPrivateState,
  InsiderQuestioningState,
  InsiderRevealState,
  InsiderRoundState,
  InsiderVotingState,
} from '../../shared/types/insider';
import type { Player, PlayerId } from '../../shared/types/room';
import { INSIDER_ROLE_META } from './data/config';
import { eligibleVoterIds, masterForRound } from './match';

type Players = Record<PlayerId, Player>;

function nameOf(players: Players, playerId: PlayerId): string {
  return players[playerId]?.name ?? 'ผู้เล่น';
}

function AwaitingHost() {
  return <div className="insider-game__status" role="status">รอเครื่อง Host สรุปผล…</div>;
}

export function MatchBar({ state, players }: { state: InsiderRoundState; players: Players }) {
  const { match, roundNumber, masterUid } = state;
  const next = roundNumber < match.totalRounds ? masterForRound(match, roundNumber + 1) : null;
  return (
    <p className="insider-game__match-bar">
      รอบ {roundNumber}/{match.totalRounds} · Master: <strong>{nameOf(players, masterUid)}</strong>
      {next ? ` · ต่อไป: ${nameOf(players, next)}` : ''}
    </p>
  );
}

export interface QuestionPanelProps {
  state: InsiderQuestioningState;
  isMaster: boolean;
  isHost: boolean;
  awaitingHost: boolean;
  busy: boolean;
  onSignal: (found: boolean) => void;
  onSkip: () => void;
}

export function QuestionPanel({
  state, isMaster, isHost, awaitingHost, busy, onSignal, onSkip,
}: QuestionPanelProps) {
  const [answer, setAnswer] = useState<boolean | null>(null);
  const close = (): void => { setAnswer(null); };

  return (
    <section className="insider-game__phase insider-game__stack">
      <h2>{isMaster ? 'ตอบคำถามของทุกคน' : 'ถาม Master เพื่อหาคำลับ'}</h2>
      <Timer endsAt={state.endsAt} label="เวลาถามที่เหลือ" />
      {isMaster ? (
        <>
          <p>เมื่อมีคนตอบถูก หรือทุกคนยอมแพ้ ให้กดบอกผล</p>
          <div className="insider-game__actions">
            <Button disabled={awaitingHost} onClick={() => { setAnswer(true); }}>เจอคำแล้ว</Button>
            <Button disabled={awaitingHost} onClick={() => { setAnswer(false); }} variant="secondary">หาไม่เจอ</Button>
          </div>
        </>
      ) : null}
      {awaitingHost ? <AwaitingHost /> : null}
      {isHost && !awaitingHost ? (
        <div className="insider-game__host-tools">
          <Button loading={busy} onClick={onSkip} variant="ghost">ข้ามรอบนี้</Button>
          <small>ใช้เมื่อ Master ไม่อยู่ ทุกคนได้ 0 แต้ม</small>
        </div>
      ) : null}

      <Modal
        closeLabel="ยกเลิก"
        onClose={close}
        open={answer !== null && !awaitingHost}
        title={answer ? 'มีคนตอบคำลับถูกแล้ว?' : 'ทุกคนหาคำไม่เจอ?'}
      >
        <div className="insider-game__stack">
          <p>{answer ? 'คำลับจะเปิดให้ทุกคนเห็น แล้วไปคุยกันว่าใครคือ Insider' : 'รอบนี้จบทันที และไม่มีใครได้แต้ม'}</p>
          <Button
            loading={busy}
            onClick={() => {
              if (answer !== null) onSignal(answer);
              close();
            }}
          >
            ยืนยัน
          </Button>
        </div>
      </Modal>
    </section>
  );
}

export interface RevealPanelProps {
  state: InsiderRevealState;
  isHost: boolean;
  busy: boolean;
  onOpenVoting: () => void;
}

export function RevealPanel({ state, isHost, busy, onOpenVoting }: RevealPanelProps) {
  return (
    <section className="insider-game__phase insider-game__stack">
      <h2>คำลับคือ “{state.secretWord}”</h2>
      <p>คุยกันว่าใครรู้คำนี้อยู่ก่อนแล้ว พร้อมเมื่อไหร่ค่อยเปิดโหวต</p>
      {isHost ? (
        <Button loading={busy} onClick={onOpenVoting}>เปิดโหวตหา Insider</Button>
      ) : (
        <div className="insider-game__status">รอ Host เปิดโหวต</div>
      )}
    </section>
  );
}

export interface VotingPanelProps {
  state: InsiderVotingState;
  players: Players;
  currentPlayerId: PlayerId;
  receiptIds: readonly PlayerId[];
  awaitingHost: boolean;
  busy: boolean;
  onVote: (suspectUid: PlayerId) => void;
}

/** Give it key={voteId} so the choice does not carry over to the next vote. */
export function VotingPanel({
  state, players, currentPlayerId, receiptIds, awaitingHost, busy, onVote,
}: VotingPanelProps) {
  const [suspectUid, setSuspectUid] = useState<PlayerId | null>(null);
  const voters = eligibleVoterIds(state.match, state.masterUid);
  const locked = receiptIds.includes(currentPlayerId);
  const isMaster = state.masterUid === currentPlayerId;

  return (
    <section className="insider-game__phase insider-game__stack">
      <h2>ใครคือ Insider?</h2>
      <Timer endsAt={state.endsAt} label="เวลาโหวตที่เหลือ" />
      {voters.includes(currentPlayerId) ? (
        <>
          <div className="insider-game__suspects">
            {voters.filter((playerId) => playerId !== currentPlayerId).map((playerId) => (
              <button
                aria-pressed={suspectUid === playerId}
                className={`insider-game__suspect${suspectUid === playerId ? ' insider-game__suspect--selected' : ''}`}
                disabled={locked || awaitingHost}
                key={playerId}
                onClick={() => { setSuspectUid(playerId); }}
                type="button"
              >
                {nameOf(players, playerId)}
              </button>
            ))}
          </div>
          <Button
            disabled={!suspectUid || locked || awaitingHost}
            loading={busy}
            onClick={() => { if (suspectUid) onVote(suspectUid); }}
          >
            {locked ? 'ล็อกคะแนนแล้ว ✓' : 'ล็อกคะแนน'}
          </Button>
        </>
      ) : (
        <div className="insider-game__status">
          {isMaster ? 'รอบนี้คุณเป็น Master จึงไม่ได้โหวต' : 'แมตช์นี้เริ่มไปแล้ว รอแมตช์หน้า'}
        </div>
      )}
      <p className="insider-game__hint">
        ส่งแล้ว {receiptIds.filter((playerId) => voters.includes(playerId)).length}/{voters.length} คน
      </p>
      {awaitingHost ? <AwaitingHost /> : null}
    </section>
  );
}

export function RoleCard({ secret }: { secret: InsiderPrivateState }) {
  const meta = INSIDER_ROLE_META[secret.role];
  return (
    <div className={`insider-game__secret insider-game__secret--${secret.role.toLowerCase()}`}>
      <span aria-hidden="true" className="insider-game__role-icon">{meta.icon}</span>
      <strong>{meta.labelTh}</strong>
      <p>{meta.description}</p>
      {secret.role === 'CITIZEN' ? (
        <div className="insider-game__no-secret">คุณไม่ได้รับคำลับ</div>
      ) : (
        <div className="insider-game__word">
          <span>คำลับของรอบนี้</span>
          <strong>{secret.secretWord}</strong>
        </div>
      )}
    </div>
  );
}
