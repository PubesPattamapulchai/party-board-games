import type { PlayerId } from '../types/room';
import { shuffle, type RandomSource } from './shuffle';

export interface RoleCount<TRole> {
  role: TRole;
  count: number;
}

export type RoleAssignments<TRole> = Record<PlayerId, TRole>;

export function assignRoles<TRole>(
  playerIds: readonly PlayerId[],
  roleCounts: readonly RoleCount<TRole>[],
  random: RandomSource = Math.random,
): RoleAssignments<TRole> {
  if (new Set(playerIds).size !== playerIds.length) {
    throw new Error('Player IDs must be unique');
  }

  const rolePool: TRole[] = [];

  for (const { role, count } of roleCounts) {
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new RangeError('Role counts must be non-negative safe integers');
    }

    for (let index = 0; index < count; index += 1) {
      rolePool.push(role);
    }
  }

  if (rolePool.length !== playerIds.length) {
    throw new Error(
      `Role count (${String(rolePool.length)}) must equal player count (${String(playerIds.length)})`,
    );
  }

  const shuffledRoles = shuffle(rolePool, random);
  const assignments: RoleAssignments<TRole> = {};

  playerIds.forEach((playerId, index) => {
    if (index >= shuffledRoles.length) {
      throw new Error('A role is missing for a player');
    }

    assignments[playerId] = shuffledRoles[index] as TRole;
  });

  return assignments;
}
