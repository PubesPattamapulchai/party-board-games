import { describe, expect, it } from 'vitest';
import { InsiderGame } from '../../src/games/insider';
import type { InsiderMatch, InsiderRoom, InsiderState } from '../../src/shared/types/insider';
import { render } from '../support/html';

const person = (name: string, joinedAt: number, isHost = false) => ({
  name, isHost, connected: true, joinedAt, assigned: false,
});
const match: InsiderMatch = {
  matchId: 'm', masterOrder: ['A', 'B', 'C', 'D'], loops: 1, totalRounds: 4,
  scores: { A: 0, B: 0, C: 0, D: 0 },
};
/** The Host is A or C, the Master is A, the Insider is B. */
function roomFor(playerId: string, state: InsiderState, hostUid = 'C'): InsiderRoom {
  const round = { roundId: 'r1', roundNumber: 1 };
  const secrets: InsiderRoom['private'] = {
    A: { ...round, role: 'MASTER', secretWord: 'ช้าง' },
    B: { ...round, role: 'INSIDER', secretWord: 'ช้าง' },
    C: { ...round, role: 'CITIZEN' },
    D: { ...round, role: 'CITIZEN' },
  };
  const secret = secrets[playerId];
  return {
    code: 'ABCD', gameType: 'insider', hostUid, createdAt: 1,
    players: {
      A: person('เอ', 1, hostUid === 'A'), B: person('บี', 2), C: person('ซี', 3, hostUid === 'C'), D: person('ดี', 4),
    },
    state,
    private: state.status !== 'lobby' && secret ? { [playerId]: secret } : {},
  };
}
const base = { match, roundId: 'r1', roundNumber: 1, masterUid: 'A' };
const states: InsiderState[] = [
  { status: 'lobby', roundNumber: 0 },
  { ...base, status: 'questioning', startedAt: 0, endsAt: 1 },
  { ...base, status: 'reveal', secretWord: 'ช้าง', revealedAt: 0 },
  { ...base, status: 'voting', secretWord: 'ช้าง', voteId: 'v1', startedAt: 0, endsAt: 1 },
  {
    ...base, status: 'roundResult', secretWord: 'ช้าง', insiderUid: 'B', outcome: 'vote-tied',
    votes: {}, gained: { A: 0, B: 1, C: 0, D: 0 }, endedAt: 0,
  },
  { status: 'result', match, roundNumber: 1, endedAt: 0 },
];
const headings: Record<InsiderState['status'], string> = {
  lobby: 'เล่นกี่วน?',
  questioning: 'ถาม Master เพื่อหาคำลับ',
  reveal: 'คำลับคือ',
  voting: 'ใครคือ Insider?',
  roundResult: 'ไม่มีใครโหวต Insider รอด',
  result: 'จบแมตช์ · 1 รอบ',
};

describe('InsiderGame', () => {
  it.each(states)('shows the $status screen to the Host', (state) => {
    expect(render(<InsiderGame currentPlayerId="C" room={roomFor('C', state)} />).text).toContain(headings[state.status]);
  });

  it.each(states)('renders $status for every player', (state) => {
    for (const playerId of ['A', 'B', 'C', 'D']) {
      expect(render(<InsiderGame currentPlayerId={playerId} room={roomFor(playerId, state)} />).text).toContain('Insider');
    }
  });

  it('shows a questioning Host neither the word nor the Insider', () => {
    const state = states[1];
    if (!state) throw new Error('missing state');
    const { html, text } = render(<InsiderGame currentPlayerId="C" room={roomFor('C', state)} />);
    expect(html).not.toContain('ช้าง');
    expect(text).not.toMatch(/Insider คือ/u);
  });

  it('keeps the round bar on screen during a round only', () => {
    const texts = states.map((state) => render(<InsiderGame currentPlayerId="D" room={roomFor('D', state)} />).text);
    expect(texts.map((text) => text.includes('รอบ 1/4 · Master: เอ'))).toEqual([false, true, true, true, true, false]);
  });

  it('offers the role card only while it belongs to the current round', () => {
    const stale = { ...base, roundId: 'r2', status: 'questioning', startedAt: 0, endsAt: 1 } as const;
    expect(render(<InsiderGame currentPlayerId="B" room={roomFor('B', stale)} />).buttons).not.toContain('🔒 ดูการ์ดลับของฉัน');
    const current = states[1];
    if (!current) throw new Error('missing state');
    expect(render(<InsiderGame currentPlayerId="B" room={roomFor('B', current)} />).buttons).toContain('🔒 ดูการ์ดลับของฉัน');
  });
});
