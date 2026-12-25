import { WerewolfGame } from '../../src/games/werewolf';
import {
  advanceWerewolfNight,
  assignWerewolfRolesInRoom,
  createRoom,
  joinRoom,
  startWerewolfNight,
  submitWerewolfAction,
} from '../../src/shared/services/roomService';
import type { WerewolfPrivateState, WerewolfRoom, WerewolfState } from '../../src/shared/types/room';
import { asUser, fakeDb } from './fakeFirebase';
import { render, type Rendered } from './html';

export interface WerewolfTable {
  code: string;
  state(): WerewolfState;
  secretOf(uid: string): WerewolfPrivateState;
  /** Player ids that hold a role, in id order. */
  who(roleName: string): string[];
  act(uid: string, targets: string[], options?: { skipped?: boolean; saveWolfTarget?: boolean }): Promise<void>;
  advance(): Promise<void>;
  /** The screen of one player, built only from data that player may read. */
  screen(uid: string): Promise<Rendered>;
  /** Fails when any player's screen cannot be drawn. */
  renderAll(): Promise<void>;
}

/** Starts night 1 with wolves allowed to choose a victim. The first player is the Host. */
export async function playWerewolf(roleKeys: readonly string[], uids: readonly string[]): Promise<WerewolfTable> {
  const [host = 'host', ...others] = uids;
  const { code } = await asUser(host, () => createRoom({ gameType: 'werewolf', hostName: host }));
  for (const uid of others) await asUser(uid, () => joinRoom(code, uid));
  await asUser(host, () => assignWerewolfRolesInRoom(code, roleKeys, Date.now()));
  await asUser(host, () => startWerewolfNight(code, 1, 30, false, [], Date.now()));

  const state = () => fakeDb.read(`rooms/${code}/state`) as WerewolfState;
  const secretOf = (uid: string) => fakeDb.read(`rooms/${code}/private/${uid}`) as WerewolfPrivateState;
  const screen = async (uid: string): Promise<Rendered> => {
    const room = (await asUser(uid, () => joinRoom(code, uid))) as WerewolfRoom;
    return render(<WerewolfGame currentPlayerId={uid} room={room} />);
  };

  return {
    code,
    state,
    secretOf,
    screen,
    who: (roleName) => uids.filter((uid) => secretOf(uid).role.name === roleName).sort(),
    act: async (uid, selected, { skipped = false, ...extra } = {}) => {
      const current = state();
      if (current.phase !== 'night' || !('phaseId' in current)) throw new Error(`not night: ${current.phase}`);
      await asUser(uid, () =>
        submitWerewolfAction(code, current.phaseId, { selected, skipped, submittedAt: Date.now(), ...extra }));
    },
    advance: () => asUser(host, () => advanceWerewolfNight(code, Date.now())),
    renderAll: async () => {
      for (const uid of uids) await screen(uid);
    },
  };
}
