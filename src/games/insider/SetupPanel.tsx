import { Button, PlayerList } from '../../shared/components';
import type { Player, PlayerId } from '../../shared/types/room';
import {
  INSIDER_LOOP_LIMITS,
  INSIDER_MATCH_MINIMUM_PLAYERS,
  INSIDER_QUESTION_DURATION_SECONDS,
  INSIDER_VOTE_DURATION_SECONDS,
} from './data/config';
import { normalizeInsiderWords } from './match';

const ROUND_MINUTES = (INSIDER_QUESTION_DURATION_SECONDS + INSIDER_VOTE_DURATION_SECONDS) / 60;

export interface SetupPanelProps {
  players: Record<PlayerId, Player>;
  hostUid: PlayerId;
  isHost: boolean;
  loops: number;
  wordText: string;
  busy: boolean;
  onLoopsChange: (loops: number) => void;
  onWordTextChange: (text: string) => void;
  onRemove: (playerId: PlayerId) => void;
  onStart: () => void;
}

function startProblem(playerCount: number, missingWords: number): string | null {
  if (playerCount < INSIDER_MATCH_MINIMUM_PLAYERS) {
    return `ต้องมีอย่างน้อย ${String(INSIDER_MATCH_MINIMUM_PLAYERS)} คน (ตอนนี้ ${String(playerCount)} คน)`;
  }
  return missingWords > 0 ? `คลังคำลับขาดอีก ${String(missingWords)} คำ` : null;
}

export function SetupPanel({
  players,
  hostUid,
  isHost,
  loops,
  wordText,
  busy,
  onLoopsChange,
  onWordTextChange,
  onRemove,
  onStart,
}: SetupPanelProps) {
  if (!isHost) {
    return <div className="insider-game__status">รอ Host ตั้งค่าแมตช์</div>;
  }

  const playerCount = Object.keys(players).length;
  const rounds = playerCount * loops;
  const wordCount = normalizeInsiderWords(wordText).length;
  const problem = startProblem(playerCount, rounds - wordCount);

  return (
    <section className="insider-game__stack">
      <div>
        <h2>ผู้เล่น {playerCount} คน</h2>
        <p className="insider-game__hint">นำคนที่ไม่ได้เล่นออกก่อนเริ่ม ทุกคนที่เหลือจะได้เป็น Master</p>
      </div>
      <PlayerList currentPlayerId={hostUid} onRemove={onRemove} players={players} />

      <div className="insider-game__loops">
        <strong id="insider-loops">เล่นกี่วน?</strong>
        <div aria-labelledby="insider-loops" className="insider-game__stepper" role="group">
          <button
            aria-label="ลดจำนวนวน"
            className="insider-game__step"
            disabled={loops <= INSIDER_LOOP_LIMITS.min}
            onClick={() => { onLoopsChange(loops - 1); }}
            type="button"
          >
            −
          </button>
          <output aria-live="polite">{loops} วน</output>
          <button
            aria-label="เพิ่มจำนวนวน"
            className="insider-game__step"
            disabled={loops >= INSIDER_LOOP_LIMITS.max}
            onClick={() => { onLoopsChange(loops + 1); }}
            type="button"
          >
            +
          </button>
        </div>
      </div>
      <p className="insider-game__hint">
        {playerCount} คน × {loops} วน = {rounds} รอบ · ถามและโหวตไม่เกิน {rounds * ROUND_MINUTES} นาที
      </p>

      <details className="insider-game__deck">
        <summary>คลังคำลับ {wordCount.toLocaleString('th-TH')} คำ · แตะเพื่อแก้ไข</summary>
        <textarea
          aria-label="คลังคำลับ"
          onChange={(event) => { onWordTextChange(event.currentTarget.value); }}
          value={wordText}
        />
        <small>หนึ่งคำต่อบรรทัด คำซ้ำนับครั้งเดียว</small>
      </details>

      {problem ? <div className="insider-game__status" role="status">{problem}</div> : null}
      <Button disabled={problem !== null} loading={busy} onClick={onStart}>เริ่มแมตช์</Button>
    </section>
  );
}
