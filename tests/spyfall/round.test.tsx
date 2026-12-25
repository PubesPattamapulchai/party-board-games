import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpyfallGame } from '../../src/games/spyfall';
import { SPYFALL_LOCATIONS } from '../../src/games/spyfall/data/locations';
import {
  checkSpyfallEndCondition,
  createSpyfallAccusation,
  createSpyfallRound,
  resumeSpyfallRound,
} from '../../src/games/spyfall/logic';
import { createRoom, joinRoom, startGame, submitSpyfallGuess } from '../../src/shared/services/roomService';
import type { SpyfallRoom } from '../../src/shared/types/room';
import { asUser, fakeDb } from '../support/fakeFirebase';
import { render } from '../support/html';

const T0 = 1_700_000_000_000;

beforeEach(() => {
  fakeDb.reset();
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
});
afterEach(() => {
  vi.useRealTimers();
});

async function lobby(uids: string[]): Promise<SpyfallRoom> {
  const { code } = await asUser('host', () => createRoom({ gameType: 'spyfall', hostName: 'host' }));
  for (const uid of uids) await asUser(uid, () => joinRoom(code, uid));
  return (await asUser('host', () => joinRoom(code, 'host'))) as SpyfallRoom;
}

describe('starting a round', () => {
  it('needs three players', async () => {
    const two = await lobby(['a']);
    expect(() => createSpyfallRound(two, SPYFALL_LOCATIONS, T0, () => 0)).toThrow('ต้องมีผู้เล่นอย่างน้อย 3 คน');
    const three = await lobby(['a', 'b']);
    expect(createSpyfallRound(three, SPYFALL_LOCATIONS, T0, () => 0).state.status).toBe('playing');
  });

  it('lasts as long as the Host chose', async () => {
    const room = await lobby(['a', 'b']);
    const { state } = createSpyfallRound(room, SPYFALL_LOCATIONS, T0, () => 0, 360);
    expect(state.endsAt - state.startedAt).toBe(360_000);
    expect(state.durationSeconds).toBe(360);
  });

  it('shows the Host the time choices and why a round cannot start', async () => {
    const view = render(<SpyfallGame currentPlayerId="host" room={await lobby(['a'])} />);
    for (const label of ['6 นาที', '8 นาที', '10 นาที', '12 นาที']) expect(view.text).toContain(label);
    expect(view.text).toContain('ต้องมีอย่างน้อย 3 คน (ตอนนี้ 2 คน)');
    expect(view.buttons).toContain('เริ่มรอบ (disabled)');
  });

  it('lets the Host start with three players and hides the choices from the others', async () => {
    const room = await lobby(['a', 'b']);
    expect(render(<SpyfallGame currentPlayerId="host" room={room} />).buttons).toContain('เริ่มรอบ');
    const other = render(<SpyfallGame currentPlayerId="a" room={room} />);
    expect(other.html).not.toContain('<select');
    expect(other.buttons).not.toContain('เริ่มรอบ');
  });
});

describe('removing someone who went home', () => {
  const removeButtons = (room: SpyfallRoom, uid: string) =>
    render(<SpyfallGame currentPlayerId={uid} room={room} />).buttons.filter((label) => label === 'นำออก').length;

  it('is possible for the Host before a round and between rounds only', async () => {
    const room = await lobby(['a', 'b']);
    const { state } = createSpyfallRound(room, SPYFALL_LOCATIONS, T0, () => 0);
    const result = { ...state, status: 'result' as const, winner: 'spy' as const, resultText: '', endedAt: T0 };
    expect(removeButtons(room, 'host')).toBe(2);
    expect(removeButtons({ ...room, state: result }, 'host')).toBe(2);
    expect(removeButtons({ ...room, state }, 'host')).toBe(0);
    expect(removeButtons({ ...room, state: result }, 'a')).toBe(0);
  });
});

describe('a round', () => {
  it('stores the guess of a Spy who is not the Host', async () => {
    const room = await lobby(['a', 'b']);
    let plan = createSpyfallRound(room, SPYFALL_LOCATIONS, T0, Math.random);
    while (plan.hostSecret.spyUid !== 'a') plan = createSpyfallRound(room, SPYFALL_LOCATIONS, T0, Math.random);
    await asUser('host', () => startGame(room.code, { gameType: 'spyfall', ...plan }));
    await asUser('a', () => submitSpyfallGuess(room.code, 'ธนาคาร', plan.state.roundId, T0));
    expect(fakeDb.read(`rooms/${room.code}/spyGuess`)).toMatchObject({ uid: 'a', location: 'ธนาคาร' });
  });

  it('ends when time ran out during an accusation that failed', async () => {
    const room = await lobby(['a', 'b']);
    const { state } = createSpyfallRound(room, SPYFALL_LOCATIONS, T0, () => 0);
    const resumed = resumeSpyfallRound(createSpyfallAccusation(state, 'a', 'x', T0), { yes: 1, no: 1 });
    expect(checkSpyfallEndCondition({ ...room, state: resumed }, { kind: 'timer', now: state.endsAt })).toEqual({
      winner: 'spy', reason: 'timeout',
    });
  });
});
