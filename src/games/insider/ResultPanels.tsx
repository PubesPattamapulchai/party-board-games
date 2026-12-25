import { Avatar } from '../../shared/art/Avatar';
import { Burst } from '../../shared/art/covers';
import { Button } from '../../shared/components';
import type { InsiderResultState, InsiderRoundResultState } from '../../shared/types/insider';
import type { Player, PlayerId } from '../../shared/types/room';
import { eligibleVoterIds, masterForRound, rankInsiderPlayers } from './match';

type Players = Record<PlayerId, Player>;

function nameOf(players: Players, playerId: PlayerId): string {
  return players[playerId]?.name ?? 'ผู้เล่น';
}

function outcomeMessage(state: InsiderRoundResultState): string {
  switch (state.outcome) {
    case 'insider-identified': return 'จับ Insider ได้!';
    case 'insider-escaped': return 'จับผิดคน Insider รอด';
    case 'vote-tied':
      return Object.keys(state.votes).length === 0 ? 'ไม่มีใครโหวต Insider รอด' : 'คะแนนเสมอ Insider รอด';
    case 'word-not-found': return 'หาคำไม่เจอ ไม่มีใครได้แต้ม';
    case 'round-skipped': return 'ข้ามรอบนี้ ไม่มีใครได้แต้ม';
  }
}

export interface RoundResultPanelProps {
  state: InsiderRoundResultState;
  players: Players;
  isHost: boolean;
  busy: boolean;
  onNextRound: () => void;
  onFinish: () => void;
}

export function RoundResultPanel({
  state, players, isHost, busy, onNextRound, onFinish,
}: RoundResultPanelProps) {
  const { match, masterUid, votes, gained, roundNumber } = state;
  const voted = state.outcome !== 'word-not-found' && state.outcome !== 'round-skipped';
  const voters = eligibleVoterIds(match, masterUid).sort(
    (left, right) => (gained[right] ?? 0) - (gained[left] ?? 0),
  );
  const isLastRound = roundNumber >= match.totalRounds;

  const voteOf = (playerId: PlayerId): string => {
    if (playerId === masterUid) return 'Master';
    if (!voted) return '–';
    const suspectUid = votes[playerId];
    return suspectUid ? nameOf(players, suspectUid) : 'ไม่ได้โหวต';
  };

  return (
    <section className="game__result game__stack">
      <div className="splash">
        <Burst />
        <Avatar mood={state.outcome === 'insider-identified' ? 'sad' : 'smug'} seed={state.insiderUid} />
        <h2 className="lettering">{outcomeMessage(state)}</h2>
      </div>
      <div className="game__facts">
        <p>Insider คือ <strong>{nameOf(players, state.insiderUid)}</strong></p>
        <p>คำลับ: <strong>{state.secretWord}</strong></p>
      </div>
      <table className="game__scores">
        <thead>
          <tr><th scope="col">ผู้เล่น</th><th scope="col">โหวต</th><th scope="col">รอบนี้</th><th scope="col">รวม</th></tr>
        </thead>
        <tbody>
          {[...voters, masterUid].map((playerId) => {
            const points = gained[playerId] ?? 0;
            return (
              <tr className={points > 0 ? 'game__row--gained' : undefined} key={playerId}>
                <th scope="row"><span className="game__who"><Avatar seed={playerId} />{nameOf(players, playerId)}</span></th>
                <td>{voteOf(playerId)}</td>
                <td>{points > 0 ? `+${String(points)}` : '0'}</td>
                <td>{match.scores[playerId] ?? 0}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {isHost ? (
        <div className="game__stack">
          {isLastRound ? (
            <Button loading={busy} onClick={onFinish}>ดูอันดับ</Button>
          ) : (
            <>
              <Button loading={busy} onClick={onNextRound}>
                เริ่มรอบ {roundNumber + 1} · Master: {nameOf(players, masterForRound(match, roundNumber + 1))}
              </Button>
              <Button disabled={busy} onClick={onFinish} variant="ghost">จบแมตช์ตอนนี้</Button>
            </>
          )}
        </div>
      ) : (
        <div className="game__status">
          {isLastRound ? 'รอ Host เปิดอันดับ' : 'รอ Host เริ่มรอบถัดไป'}
        </div>
      )}
    </section>
  );
}

export interface MatchResultPanelProps {
  state: InsiderResultState;
  players: Players;
  isHost: boolean;
  busy: boolean;
  onReset: () => void;
}

export function MatchResultPanel({ state, players, isHost, busy, onReset }: MatchResultPanelProps) {
  const standings = rankInsiderPlayers(state.match);
  const losers = standings.filter((standing) => standing.isLoser);
  return (
    <section className="game__result game__stack">
      <h2>จบแมตช์ · {state.roundNumber} รอบ</h2>
      <div className="splash splash--losers">
        <Burst />
        <p className="lettering">แต้มน้อยสุด!</p>
        <ul className="splash__cast">
          {losers.map(({ playerId }) => (
            <li key={playerId}><Avatar mood="sad" seed={playerId} /><span>{nameOf(players, playerId)}</span></li>
          ))}
        </ul>
      </div>
      <table className="game__scores game__scores--final">
        <thead>
          <tr><th scope="col">อันดับ</th><th scope="col">ผู้เล่น</th><th scope="col">แต้ม</th></tr>
        </thead>
        <tbody>
          {standings.map(({ playerId, rank, score, isLoser }) => (
            <tr className={isLoser ? 'game__row--loser' : undefined} key={playerId}>
              <td>{rank}</td>
              <th scope="row"><span className="game__who"><Avatar mood={isLoser ? 'sad' : 'calm'} seed={playerId} />{nameOf(players, playerId)}</span></th>
              <td>{score}{isLoser ? <span className="game__loser">แพ้</span> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {isHost ? (
        <Button loading={busy} onClick={onReset}>เล่นแมตช์ใหม่</Button>
      ) : (
        <div className="game__status">รอ Host เปิดแมตช์ใหม่</div>
      )}
    </section>
  );
}
