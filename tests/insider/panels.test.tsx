import { describe, expect, it } from 'vitest';
import { MatchResultPanel, RoundResultPanel } from '../../src/games/insider/ResultPanels';
import {
  MatchBar,
  QuestionPanel,
  RevealPanel,
  RoleCard,
  VotingPanel,
} from '../../src/games/insider/RoundPanels';
import { SetupPanel } from '../../src/games/insider/SetupPanel';
import type {
  InsiderMatch,
  InsiderQuestioningState,
  InsiderRoundResultState,
  InsiderVotingState,
} from '../../src/shared/types/insider';
import type { Player } from '../../src/shared/types/room';
import { render } from '../support/html';

const noop = () => undefined;
const person = (name: string, joinedAt: number, isHost = false): Player => ({
  name, isHost, connected: true, joinedAt, assigned: false,
});
/** The worked example of the design: A is the Host. */
const players = { A: person('เอ', 1, true), B: person('บี', 2), C: person('ซี', 3), D: person('ดี', 4) };
const match: InsiderMatch = {
  matchId: 'm', masterOrder: ['A', 'B', 'C', 'D'], loops: 1, totalRounds: 4,
  scores: { A: 0, B: 0, C: 0, D: 0 },
};
const base = { match, roundId: 'r1', roundNumber: 1, masterUid: 'A' };
const questioning: InsiderQuestioningState = { ...base, status: 'questioning', startedAt: 0, endsAt: 300_000 };
const voting: InsiderVotingState = {
  ...base, status: 'voting', secretWord: 'ช้าง', voteId: 'v1', startedAt: 0, endsAt: 60_000,
};
const result: InsiderRoundResultState = {
  ...base, status: 'roundResult', secretWord: 'ช้าง', insiderUid: 'B', outcome: 'insider-identified',
  votes: { C: 'B', D: 'B', B: 'C' }, gained: { A: 0, B: 0, C: 1, D: 1 }, endedAt: 0,
  match: { ...match, scores: { A: 0, B: 0, C: 1, D: 1 } },
};

describe('SetupPanel', () => {
  const words = Array.from({ length: 40 }, (_, index) => `คำ${String(index)}`).join('\n');
  const setup = (changes: Partial<Parameters<typeof SetupPanel>[0]> = {}) =>
    render(
      <SetupPanel
        busy={false} hostUid="A" isHost loops={1} onLoopsChange={noop} onRemove={noop}
        onStart={noop} onWordTextChange={noop} players={players} wordText={words} {...changes}
      />,
    );

  it('shows the length of the match before it starts', () => {
    const view = setup();
    expect(view.text).toContain('4 คน × 1 วน = 4 รอบ · ถามและโหวตไม่เกิน 24 นาที');
    expect(view.buttons).toContain('เริ่มแมตช์');
    expect(setup({ loops: 3 }).text).toContain('4 คน × 3 วน = 12 รอบ · ถามและโหวตไม่เกิน 72 นาที');
  });

  it('stops the loop buttons at 1 and 5', () => {
    const named = (loops: number) => setup({ loops }).html;
    expect(named(1)).toMatch(/aria-label="ลดจำนวนวน"[^>]*disabled/u);
    expect(named(1)).not.toMatch(/aria-label="เพิ่มจำนวนวน"[^>]*disabled/u);
    expect(named(5)).toMatch(/aria-label="เพิ่มจำนวนวน"[^>]*disabled/u);
  });

  it('lets the Host remove everyone but the Host', () => {
    expect(setup().buttons.filter((label) => label === 'นำออก')).toHaveLength(3);
  });

  it('cannot start with three players and says why', () => {
    const three = { A: players.A, B: players.B, C: players.C };
    const view = setup({ players: three });
    expect(view.buttons).toContain('เริ่มแมตช์ (disabled)');
    expect(view.text).toContain('ต้องมีอย่างน้อย 4 คน (ตอนนี้ 3 คน)');
  });

  it('cannot start with too few different words and says how many are missing', () => {
    const view = setup({ loops: 2, wordText: 'ช้าง\nช้าง\n\n แมว ' });
    expect(view.buttons).toContain('เริ่มแมตช์ (disabled)');
    expect(view.text).toContain('คลังคำลับขาดอีก 6 คำ');
  });

  it('only tells other players to wait', () => {
    const view = setup({ isHost: false });
    expect(view.text).toContain('รอ Host ตั้งค่าแมตช์');
    expect(view.buttons).toEqual([]);
    expect(view.html).not.toContain('<textarea');
  });
});

describe('MatchBar', () => {
  it('shows the round, the Master and who is next', () => {
    expect(render(<MatchBar players={players} state={questioning} />).text).toBe('รอบ 1/4 · Master: เอ · ต่อไป: บี');
  });

  it('has nobody next in the last round', () => {
    const last = { ...questioning, roundNumber: 4, masterUid: 'D' };
    expect(render(<MatchBar players={players} state={last} />).text).toBe('รอบ 4/4 · Master: ดี');
  });
});

describe('QuestionPanel', () => {
  const panel = (isMaster: boolean, isHost: boolean, awaitingHost = false) =>
    render(
      <QuestionPanel
        awaitingHost={awaitingHost} busy={false} isHost={isHost} isMaster={isMaster}
        onSignal={noop} onSkip={noop} state={questioning}
      />,
    );

  it('gives the answer buttons to the Master only and the skip button to the Host only', () => {
    expect(panel(true, false).buttons).toEqual(['เจอคำแล้ว', 'หาไม่เจอ']);
    expect(panel(false, true).buttons).toEqual(['ข้ามรอบนี้']);
    expect(panel(true, true).buttons).toEqual(['เจอคำแล้ว', 'หาไม่เจอ', 'ข้ามรอบนี้']);
    expect(panel(false, false).buttons).toEqual([]);
  });

  it('takes the skip button away once the round is being settled', () => {
    expect(panel(false, true, true).buttons).toEqual([]);
  });

  it('says when it waits for the Host device', () => {
    expect(panel(false, false, true).text).toContain('รอเครื่อง Host สรุปผล');
    expect(panel(true, false, true).buttons).toEqual(['เจอคำแล้ว (disabled)', 'หาไม่เจอ (disabled)']);
    expect(panel(false, false).text).not.toContain('รอเครื่อง Host');
  });
});

describe('RevealPanel', () => {
  const state = { ...base, status: 'reveal' as const, secretWord: 'ช้าง', revealedAt: 0 };
  it('shows the word to everyone and lets the Host open the vote', () => {
    const host = render(<RevealPanel busy={false} isHost onOpenVoting={noop} state={state} />);
    const other = render(<RevealPanel busy={false} isHost={false} onOpenVoting={noop} state={state} />);
    expect(host.text).toContain('ช้าง');
    expect(host.buttons).toEqual(['เปิดโหวตหา Insider']);
    expect(other.text).toContain('รอ Host เปิดโหวต');
    expect(other.buttons).toEqual([]);
  });
});

describe('VotingPanel', () => {
  const panel = (currentPlayerId: string, receiptIds: string[] = ['D']) =>
    render(
      <VotingPanel
        awaitingHost={false} busy={false} currentPlayerId={currentPlayerId} onVote={noop}
        players={players} receiptIds={receiptIds} state={voting}
      />,
    );

  it('offers everyone except yourself and the Master', () => {
    expect(panel('B').buttons).toEqual(['ซี', 'ดี', 'ล็อกคะแนน (disabled)']);
  });

  it('tells the Master they do not vote', () => {
    expect(panel('A').text).toContain('รอบนี้คุณเป็น Master จึงไม่ได้โหวต');
    expect(panel('A').buttons).toEqual([]);
  });

  it('locks after voting', () => {
    expect(panel('D').buttons).toEqual(['บี (disabled)', 'ซี (disabled)', 'ล็อกคะแนนแล้ว ✓ (disabled)']);
  });

  it('shows everyone how many votes are in', () => {
    expect(panel('A').text).toContain('ส่งแล้ว 1/3 คน');
    expect(panel('C').text).toContain('ส่งแล้ว 1/3 คน');
  });

  it('explains to someone outside the match that they have to wait', () => {
    const view = panel('Z');
    expect(view.text).toContain('รอแมตช์หน้า');
    expect(view.buttons).toEqual([]);
  });
});

describe('RoundResultPanel', () => {
  const panel = (state = result, isHost = true) =>
    render(
      <RoundResultPanel busy={false} isHost={isHost} onFinish={noop} onNextRound={noop} players={players} state={state} />,
    );

  it('shows who voted for whom and where the points came from', () => {
    const view = panel();
    expect(view.text).toContain('จับ Insider ได้!');
    expect(view.text).toContain('Insider คือ บี');
    expect(view.text).toContain('คำลับ: ช้าง');
    expect(view.rows).toEqual(['ผู้เล่น โหวต รอบนี้ รวม', 'ซี บี +1 1', 'ดี บี +1 1', 'บี ซี 0 0', 'เอ Master 0 0']);
  });

  it('shows a player who did not vote', () => {
    expect(panel({ ...result, votes: { D: 'B' }, gained: { A: 0, B: 0, C: 0, D: 1 } }).rows).toContain('ซี ไม่ได้โหวต 0 1');
  });

  it.each([
    ['insider-escaped', { B: 'C' }, 'จับผิดคน Insider รอด'],
    ['vote-tied', { B: 'C', C: 'B' }, 'คะแนนเสมอ Insider รอด'],
    ['vote-tied', {}, 'ไม่มีใครโหวต Insider รอด'],
    ['word-not-found', {}, 'หาคำไม่เจอ ไม่มีใครได้แต้ม'],
    ['round-skipped', {}, 'ข้ามรอบนี้ ไม่มีใครได้แต้ม'],
  ] as const)('explains %s', (outcome, votes, message) => {
    expect(panel({ ...result, outcome, votes }).text).toContain(message);
  });

  it('lets only the Host go on', () => {
    expect(panel().buttons).toEqual(['เริ่มรอบ 2 · Master: บี', 'จบแมตช์ตอนนี้']);
    expect(panel(result, false).buttons).toEqual([]);
  });

  it('goes to the ranking after the last round', () => {
    expect(panel({ ...result, roundNumber: 4, masterUid: 'D' }).buttons).toEqual(['ดูอันดับ']);
  });
});

describe('MatchResultPanel', () => {
  const panel = (scores: Record<string, number>, people: Record<string, Player> = players) =>
    render(
      <MatchResultPanel
        busy={false} isHost onReset={noop} players={people}
        state={{ status: 'result', roundNumber: 4, endedAt: 0, match: { ...match, scores } }}
      />,
    );
  const body = (view: ReturnType<typeof panel>) => view.rows.slice(1);

  it('ranks the worked example and marks the loser', () => {
    const view = panel({ A: 2, B: 0, C: 1, D: 1 });
    expect(view.text).toContain('จบแมตช์ · 4 รอบ');
    expect(body(view)).toEqual(['1 เอ 2', '2 ซี 1', '2 ดี 1', '4 บี 0 แพ้']);
    expect(view.buttons).toEqual(['เล่นแมตช์ใหม่']);
  });

  it('marks everyone on the lowest score', () => {
    expect(body(panel({ A: 1, B: 1, C: 1, D: 1 })).filter((row) => row.endsWith('แพ้'))).toHaveLength(4);
  });

  it('keeps two players with the same name apart', () => {
    const twins = { ...players, C: person('พลอย', 3), D: person('พลอย', 4) };
    expect(body(panel({ A: 2, B: 2, C: 1, D: 0 }, twins))).toEqual(['1 เอ 2', '1 บี 2', '3 พลอย 1', '4 พลอย 0 แพ้']);
  });
});

describe('RoleCard', () => {
  const round = { roundId: 'r1', roundNumber: 1 };
  it('shows the word to the Master and the Insider', () => {
    expect(render(<RoleCard secret={{ ...round, role: 'MASTER', secretWord: 'ช้าง' }} />).text).toContain('ช้าง');
    expect(render(<RoleCard secret={{ ...round, role: 'INSIDER', secretWord: 'ช้าง' }} />).text).toContain('ช้าง');
  });

  it('tells a questioner they have no word instead of showing an empty box', () => {
    const view = render(<RoleCard secret={{ ...round, role: 'CITIZEN' }} />);
    expect(view.text).toContain('คุณไม่ได้รับคำลับ');
    expect(view.text).not.toContain('คำลับของรอบนี้');
  });
});
