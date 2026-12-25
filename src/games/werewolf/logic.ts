import type {
  PlayerId,
  WerewolfAction,
  WerewolfActionKind,
  WerewolfConfirmBallot,
  WerewolfNightActionStep,
  WerewolfNightResolution,
  WerewolfPlayer,
  WerewolfPrivateState,
  WerewolfRole,
  WerewolfState,
  WerewolfTurnBehavior,
} from '../../shared/types/room';
import { shuffle } from '../../shared/utils/shuffle';
import { getWerewolfRole } from './data/roles';
import type {
  WerewolfAssignmentPlan,
  WerewolfConfirmationTally,
  WerewolfExecutionResult,
  WerewolfNightResult,
  WerewolfNightSequenceOptions,
  WerewolfNightStepResult,
  WerewolfNominationTally,
  WerewolfRoleDefinition,
  WerewolfTransitionEvent,
  WerewolfWinCheck,
} from './types';

const TWO_TARGET_ROLES = new Set(['Cupid', 'Mentalist', 'Hoodlum']);
const NO_TARGET_ROLES = new Set([
  'Mason', 'Minion', 'Ghost', 'Drunk', 'Mayor', 'Hunter', 'Disease', 'Pacifist',
  'Villager', 'Prince', 'Lycan', 'Tough Guy', 'Villager Idiot', 'Moderator',
  'The Moderator', 'Tanner', 'Mad Bomber', 'Cursed',
]);
const OPTIONAL_ROLES = new Set([
  'Witch', 'Priest', 'Troublemaker', 'Huntress', 'Alpha Wolf', 'Alpha Werewolf',
  'Arsonist', 'Apprentice Seer', 'P.I.',
]);
const SELF_TARGET_ROLES = new Set(['Witch', 'Cupid', 'Priest', 'Arsonist']);
const ACTUAL_WOLF_ROLES = new Set([
  'Werewolf', 'Lone Wolf', 'The Lone Wolf', 'Wolf Cub', 'Alpha Wolf',
  'Alpha Werewolf', 'Big Bad Wolf', 'Mystic Wolf', 'Omega Wolf', 'Confused Wolf',
  'German shepherd', 'The Remorseful Werewolf', 'The Fallen Angel',
]);
const SPECIAL_WIN_ROLES = new Set([
  'Tanner', 'Lone Wolf', 'The Lone Wolf', 'Hoodlum', 'Vampire', 'Cult Leader',
  'Turncoat', 'Bloody Mary', 'Vengeful ghost', 'Chef', 'Enchantress', 'Arsonist',
  'Thespian', 'Orphan', 'The Guardian Angel', 'Amnesiac',
]);

export function werewolfRoleKey(role: Pick<WerewolfRole, 'cat' | 'name'>): string {
  return `${role.cat}|${role.name}`;
}

export function isActualWerewolfRole(role: WerewolfRole): boolean {
  return role.cat === 'Werewolves' && ACTUAL_WOLF_ROLES.has(role.name);
}

export function getWerewolfTeam(
  role: WerewolfRole,
  resources: WerewolfPrivateState['resources'] = {},
): 'villagers' | 'werewolves' | `neutral:${string}` {
  if (role.name === 'Cursed') {
    return resources.convertedToWerewolf ? 'werewolves' : 'villagers';
  }
  if (role.cat === 'Villagers' || role.cat === 'Additional') return 'villagers';
  if (role.cat === 'Werewolves') return 'werewolves';
  return `neutral:${role.name}`;
}

export function getWerewolfActionKind(role: WerewolfRole): WerewolfActionKind {
  if (isActualWerewolfRole(role)) return 'werewolf';
  switch (role.name) {
    case 'Bodyguard': return 'protect';
    case 'Seer': return 'seer';
    case 'Aura Seer': return 'aura';
    case 'Mystic Seer': return 'role-reveal';
    case 'Sorcerer':
    case 'The Sorcerer': return 'find-seer';
    case 'Mentalist': return 'same-team';
    case 'Witch': return 'witch';
    case 'Cupid': return 'cupid';
    default: return 'generic';
  }
}

export function getWerewolfTurnBehavior(
  role: WerewolfRole,
  firstNightNoElimination = false,
): WerewolfTurnBehavior {
  const kind = getWerewolfActionKind(role);
  if (kind === 'werewolf' && !firstNightNoElimination) {
    return {
      kind,
      targetCount: 1,
      optional: false,
      allowSelf: false,
      prompt: 'เลือกผู้เล่น 1 คนที่จะถูกกำจัดคืนนี้',
    };
  }
  if (NO_TARGET_ROLES.has(role.name) || (kind === 'werewolf' && firstNightNoElimination)) {
    return {
      kind: kind === 'werewolf' ? 'generic' : kind,
      targetCount: 0,
      optional: false,
      allowSelf: false,
      prompt: 'รับข้อมูลหรือทำขั้นตอนของ Role แล้วกดเสร็จแล้ว',
    };
  }
  const targetCount = TWO_TARGET_ROLES.has(role.name) ? 2 : 1;
  const prompt = kind === 'witch'
    ? 'ใช้ยาช่วย ยาพิษ หรือทั้งสองอย่างก็ได้ ยาพิษให้เลือกผู้เล่น 1 คน'
    : `เลือกผู้เล่น ${String(targetCount)} คน`;
  return {
    kind,
    targetCount,
    optional: OPTIONAL_ROLES.has(role.name),
    allowSelf: SELF_TARGET_ROLES.has(role.name),
    prompt,
  };
}

function requireRole(roleKey: string): WerewolfRoleDefinition {
  const role = getWerewolfRole(roleKey);
  if (!role) throw new Error(`Unknown Werewolf role: ${roleKey}`);
  return role;
}

function isAssignableRole(role: WerewolfRole): boolean {
  return role.name !== 'Moderator' && role.name !== 'The Moderator';
}

export function assignWerewolfRoles(
  players: Record<PlayerId, WerewolfPlayer>,
  roleKeys: readonly string[],
  assignedAt: number,
  random: () => number,
): WerewolfAssignmentPlan {
  const playerIds = Object.keys(players);
  const roles = roleKeys.map(requireRole);
  if (roles.some((role) => !isAssignableRole(role))) {
    throw new Error('Moderator roles cannot be assigned to a player');
  }
  if (playerIds.length !== roles.length) {
    throw new Error(`Role count (${String(roles.length)}) must match player count (${String(playerIds.length)})`);
  }

  const shuffledPlayers = shuffle(playerIds, random);
  const shuffledRoles = shuffle(roles, random);
  const roleByPlayer: Record<PlayerId, WerewolfRoleDefinition> = {};
  shuffledPlayers.forEach((playerId, index) => {
    const role = shuffledRoles[index];
    if (role) roleByPlayer[playerId] = role;
  });

  const nextPlayers: Record<PlayerId, WerewolfPlayer> = {};
  const privateState: Record<PlayerId, WerewolfPrivateState> = {};
  for (const playerId of playerIds) {
    const role = roleByPlayer[playerId];
    const sourcePlayer = players[playerId];
    if (!role) throw new Error(`Player ${playerId} did not receive a role`);
    if (!sourcePlayer) throw new Error(`Player ${playerId} is missing`);
    const teammateIds = playerIds.filter((candidateId) => {
      if (candidateId === playerId) return false;
      const candidateRole = roleByPlayer[candidateId];
      if (!candidateRole) return false;
      if (isActualWerewolfRole(role)) return isActualWerewolfRole(candidateRole);
      if (role.name === 'Minion') return isActualWerewolfRole(candidateRole);
      return role.name === 'Mason' && candidateRole.name === 'Mason';
    });
    nextPlayers[playerId] = {
      ...sourcePlayer,
      assigned: true,
      life: 'alive',
      alive: true,
      revealed: false,
    };
    privateState[playerId] = {
      life: 'alive',
      revealed: false,
      role,
      teammates: teammateIds.map((uid) => ({ uid, name: players[uid]?.name ?? 'ผู้เล่น' })),
      resources: {},
      turn: { active: false, state: 'lobby' },
    };
  }

  return { players: nextPlayers, privateState, roleKeys: [...roleKeys], assignedAt };
}

function isRoleActive(
  role: WerewolfRoleDefinition,
  night: number,
  manualActiveRoleKeys: readonly string[],
): boolean {
  if (role.mode === 'every') return true;
  if (role.mode === 'first') return night === 1;
  if (role.mode === 'manual') return manualActiveRoleKeys.includes(role.key);
  return false;
}

function phaseId(roleKey: string, index: number, now: number, random: () => number): string {
  const token = Math.floor(random() * 0x1_0000_0000).toString(36);
  return `n_${now.toString(36)}_${index.toString(36)}_${token}_${roleKey.length.toString(36)}`;
}

export function buildWerewolfNightSequence(
  roleKeys: readonly string[],
  privateState: Record<PlayerId, WerewolfPrivateState>,
  players: Record<PlayerId, WerewolfPlayer>,
  options: WerewolfNightSequenceOptions,
): WerewolfNightActionStep[] {
  const seen = new Set<string>();
  const sequence: WerewolfNightActionStep[] = [];
  roleKeys.forEach((key, sourceIndex) => {
    const role = requireRole(key);
    if (!isRoleActive(role, options.night, options.manualActiveRoleKeys)) return;
    // Everyone with the same role wakes up together, once.
    if (seen.has(key)) return;
    seen.add(key);
    const actorIds = Object.entries(privateState)
      .filter(([playerId, secret]) =>
        players[playerId]?.alive === true && werewolfRoleKey(secret.role) === key)
      .map(([playerId]) => playerId);
    const firstNightSafe = options.night === 1 && options.firstNightNoElimination;
    sequence.push({
      phaseId: phaseId(key, sourceIndex, options.now, options.random),
      roleKey: key,
      roleName: role.name,
      roleTh: role.th,
      action: firstNightSafe && isActualWerewolfRole(role) && role.firstAction
        ? role.firstAction
        : role.action,
      actorIds,
      behavior: getWerewolfTurnBehavior(role, firstNightSafe),
    });
  });
  return sequence;
}

function uniqueMajority(actions: readonly WerewolfAction[]): PlayerId | undefined {
  const counts = new Map<PlayerId, number>();
  actions.forEach((action) => {
    const target = action.selected[0];
    if (target) counts.set(target, (counts.get(target) ?? 0) + 1);
  });
  if (counts.size === 0) return undefined;
  const highScore = Math.max(...counts.values());
  const leaders = [...counts.entries()].filter(([, score]) => score === highScore);
  return leaders.length === 1 ? leaders[0]?.[0] : undefined;
}

/** What a role learns from its target, or null for roles that only act. */
function informationResult(
  kind: WerewolfActionKind,
  targets: readonly PlayerId[],
  privateState: Record<PlayerId, WerewolfPrivateState>,
  players: Record<PlayerId, WerewolfPlayer>,
): string | null {
  const [firstId = '', secondId = ''] = targets;
  const first = privateState[firstId];
  const second = privateState[secondId];
  if (!first) return null;
  const name = players[firstId]?.name ?? 'เป้าหมาย';
  switch (kind) {
    case 'seer':
      return isActualWerewolfRole(first.role) || first.role.name === 'Lycan'
        ? `${name} เป็นมนุษย์หมาป่า` : `${name} ไม่ใช่มนุษย์หมาป่า`;
    case 'aura':
      return first.role.name === 'Villager' || first.role.name === 'Werewolf'
        ? `${name} ไม่ใช่ Role พิเศษ` : `${name} เป็น Role พิเศษ`;
    case 'role-reveal': return `${name} คือ ${first.role.th} (${first.role.name})`;
    case 'find-seer': return first.role.name === 'Seer' ? `${name} คือ Seer` : `${name} ไม่ใช่ Seer`;
    case 'same-team': {
      if (!second) return null;
      const together = getWerewolfTeam(first.role, first.resources) === getWerewolfTeam(second.role, second.resources);
      return `${name} และ ${players[secondId]?.name ?? 'เป้าหมาย'} ${together ? 'อยู่ฝ่ายเดียวกัน' : 'อยู่คนละฝ่าย'}`;
    }
    default: return null;
  }
}

export function processWerewolfNightStep(
  step: WerewolfNightActionStep,
  actions: Record<PlayerId, WerewolfAction>,
  resolution: WerewolfNightResolution,
  privateState: Record<PlayerId, WerewolfPrivateState>,
  players: Record<PlayerId, WerewolfPlayer>,
): WerewolfNightStepResult {
  const nextResolution: WerewolfNightResolution = {
    ...resolution,
    protectedPlayerIds: [...resolution.protectedPlayerIds],
    witchKillIds: [...resolution.witchKillIds],
    extraKillIds: [...resolution.extraKillIds],
  };
  const nextPrivate = { ...privateState };
  const submitted = step.actorIds.map((id) => actions[id]).filter((action): action is WerewolfAction => Boolean(action));
  const selected = submitted.flatMap((action) => action.selected);

  switch (step.behavior.kind) {
    case 'werewolf': {
      // Without a majority nobody new is chosen, and a victim of an earlier wolf role stays.
      const target = uniqueMajority(submitted);
      if (target) nextResolution.wolfTarget = target;
      break;
    }
    case 'protect': {
      const target = selected[0];
      if (target && !nextResolution.protectedPlayerIds.includes(target)) nextResolution.protectedPlayerIds.push(target);
      step.actorIds.forEach((actorId) => {
        const secret = nextPrivate[actorId];
        if (secret && target) nextPrivate[actorId] = { ...secret, resources: { ...secret.resources, lastProtected: target } };
      });
      break;
    }
    case 'witch': {
      const poisonTarget = selected[0];
      step.actorIds.forEach((actorId) => {
        const action = actions[actorId];
        const secret = nextPrivate[actorId];
        if (!secret || !action || action.skipped) return;
        const resources = { ...secret.resources };
        if (action.saveWolfTarget && !resources.witchHealUsed) {
          nextResolution.witchSaved = true;
          resources.witchHealUsed = true;
        }
        if (poisonTarget && !resources.witchKillUsed) {
          if (!nextResolution.witchKillIds.includes(poisonTarget)) nextResolution.witchKillIds.push(poisonTarget);
          resources.witchKillUsed = true;
        }
        nextPrivate[actorId] = { ...secret, resources };
      });
      break;
    }
    case 'cupid': {
      const first = selected[0];
      const second = selected[1];
      if (first && second && first !== second && nextPrivate[first] && nextPrivate[second]) {
        nextPrivate[first] = { ...nextPrivate[first], loverUid: second };
        nextPrivate[second] = { ...nextPrivate[second], loverUid: first };
      }
      break;
    }
    case 'generic': {
      const target = selected[0];
      if (step.roleName === 'Priest' && target) {
        if (!nextResolution.protectedPlayerIds.includes(target)) nextResolution.protectedPlayerIds.push(target);
        step.actorIds.forEach((id) => {
          const secret = nextPrivate[id];
          if (secret) nextPrivate[id] = { ...secret, resources: { ...secret.resources, priestProtectionUsed: true } };
        });
      }
      if (step.roleName === 'Huntress' && target) {
        if (!nextResolution.extraKillIds.includes(target)) nextResolution.extraKillIds.push(target);
        step.actorIds.forEach((id) => {
          const secret = nextPrivate[id];
          if (secret) nextPrivate[id] = { ...secret, resources: { ...secret.resources, huntressShotUsed: true } };
        });
      }
      break;
    }
    default:
      break;
  }

  step.actorIds.forEach((actorId) => {
    const secret = nextPrivate[actorId];
    const action = actions[actorId];
    if (!secret || !action) return;
    const text = informationResult(step.behavior.kind, action.selected, nextPrivate, players);
    if (text) nextPrivate[actorId] = { ...secret, lastResult: { night: resolution.night, text } };
  });
  return { resolution: nextResolution, privateState: nextPrivate };
}

function collectDeathsWithLovers(
  initialDeaths: readonly PlayerId[],
  players: Record<PlayerId, WerewolfPlayer>,
  privateState: Record<PlayerId, WerewolfPrivateState>,
): PlayerId[] {
  const deaths = new Set(initialDeaths.filter((id) => players[id]?.alive === true));
  let changed = true;
  while (changed) {
    changed = false;
    [...deaths].forEach((id) => {
      const lover = privateState[id]?.loverUid;
      if (lover && players[lover]?.alive === true && !deaths.has(lover)) {
        deaths.add(lover);
        changed = true;
      }
    });
  }
  return [...deaths];
}

function markDead(
  playerId: PlayerId,
  reason: 'night' | 'vote' | 'lover',
  now: number,
  players: Record<PlayerId, WerewolfPlayer>,
  privateState: Record<PlayerId, WerewolfPrivateState>,
): void {
  const player = players[playerId];
  const secret = privateState[playerId];
  if (!player || !secret) return;
  players[playerId] = {
    ...player,
    life: 'dead',
    alive: false,
    revealed: false,
    eliminatedBy: reason,
    eliminatedAt: now,
  };
  privateState[playerId] = {
    ...secret,
    life: 'dead',
    revealed: false,
    turn: { active: false, state: 'eliminated' },
  };
}

export function resolveWerewolfNight(
  players: Record<PlayerId, WerewolfPlayer>,
  privateState: Record<PlayerId, WerewolfPrivateState>,
  resolution: WerewolfNightResolution,
  now: number,
): WerewolfNightResult {
  const protectedIds = new Set(resolution.protectedPlayerIds);
  const initialDeaths = new Set<PlayerId>();
  if (resolution.wolfTarget && !resolution.witchSaved && !protectedIds.has(resolution.wolfTarget)) {
    initialDeaths.add(resolution.wolfTarget);
  }
  [...resolution.witchKillIds, ...resolution.extraKillIds].forEach((id) => {
    if (!protectedIds.has(id)) initialDeaths.add(id);
  });
  const deadPlayerIds = collectDeathsWithLovers([...initialDeaths], players, privateState);
  const nextPlayers = { ...players };
  const nextPrivate = { ...privateState };
  deadPlayerIds.forEach((id) => {
    const reason = initialDeaths.has(id) ? 'night' : 'lover';
    markDead(id, reason, now, nextPlayers, nextPrivate);
  });
  return { deadPlayerIds, players: nextPlayers, privateState: nextPrivate };
}

export function tallyWerewolfNominations(
  players: Record<PlayerId, WerewolfPlayer>,
  privateState: Record<PlayerId, WerewolfPrivateState>,
  ballots: Record<PlayerId, { target: PlayerId }>,
): WerewolfNominationTally {
  const acceptedBallots: Record<PlayerId, { target: PlayerId }> = {};
  const counts: Record<PlayerId, number> = {};
  Object.entries(ballots).forEach(([voterId, ballot]) => {
    if (players[voterId]?.alive !== true || players[ballot.target]?.alive !== true || voterId === ballot.target) return;
    acceptedBallots[voterId] = { target: ballot.target };
    const weight = privateState[voterId]?.role.name === 'Mayor' ? 2 : 1;
    counts[ballot.target] = (counts[ballot.target] ?? 0) + weight;
  });
  const highScore = Math.max(0, ...Object.values(counts));
  const leaders = Object.entries(counts).filter(([, score]) => score === highScore).map(([id]) => id);
  return {
    counts,
    candidateUid: leaders.length === 1 ? leaders[0] : undefined,
    topScore: highScore,
    tied: leaders.length !== 1,
    acceptedBallots,
  };
}

export function normalizeWerewolfConfirmChoice(
  role: WerewolfRole,
  choice: WerewolfConfirmBallot['choice'],
): WerewolfConfirmBallot['choice'] {
  if (role.name === 'Pacifist') return 'pardon';
  if (role.name === 'Villager Idiot') return 'eliminate';
  return choice;
}

export function tallyWerewolfConfirmations(
  players: Record<PlayerId, WerewolfPlayer>,
  privateState: Record<PlayerId, WerewolfPrivateState>,
  ballots: Record<PlayerId, WerewolfConfirmBallot>,
): WerewolfConfirmationTally {
  let eliminateCount = 0;
  let pardonCount = 0;
  const acceptedBallots: Record<PlayerId, WerewolfConfirmBallot> = {};
  Object.entries(ballots).forEach(([voterId, ballot]) => {
    const secret = privateState[voterId];
    if (players[voterId]?.alive !== true || !secret) return;
    const choice = normalizeWerewolfConfirmChoice(secret.role, ballot.choice);
    acceptedBallots[voterId] = { choice };
    const weight = secret.role.name === 'Mayor' ? 2 : 1;
    if (choice === 'eliminate') eliminateCount += weight;
    else pardonCount += weight;
  });
  return { eliminateCount, pardonCount, acceptedBallots };
}

export function resolveWerewolfExecution(
  candidateUid: PlayerId,
  tally: WerewolfConfirmationTally,
  players: Record<PlayerId, WerewolfPlayer>,
  privateState: Record<PlayerId, WerewolfPrivateState>,
  now: number,
): WerewolfExecutionResult {
  const candidate = players[candidateUid];
  const secret = privateState[candidateUid];
  if (!candidate || !candidate.alive || !secret) throw new Error('Candidate is not alive');
  let eliminated = tally.eliminateCount > tally.pardonCount;
  let princeProtected = false;
  const nextPlayers = { ...players };
  const nextPrivate = { ...privateState };
  if (eliminated && secret.role.name === 'Prince' && !secret.resources.princeProtectionUsed) {
    eliminated = false;
    princeProtected = true;
    nextPrivate[candidateUid] = {
      ...secret,
      resources: { ...secret.resources, princeProtectionUsed: true },
    };
  }
  const eliminatedPlayerIds = eliminated
    ? collectDeathsWithLovers([candidateUid], nextPlayers, nextPrivate)
    : [];
  eliminatedPlayerIds.forEach((id) => {
    markDead(id, id === candidateUid ? 'vote' : 'lover', now, nextPlayers, nextPrivate);
  });
  return {
    eliminated,
    eliminatedPlayerIds,
    princeProtected,
    specialWinner: eliminated && secret.role.name === 'Tanner',
    players: nextPlayers,
    privateState: nextPrivate,
  };
}

export function checkWerewolfWin(
  players: Record<PlayerId, WerewolfPlayer>,
  privateState: Record<PlayerId, WerewolfPrivateState>,
): WerewolfWinCheck {
  const aliveIds = Object.keys(players).filter((id) => players[id]?.alive === true);
  const specialRoleNames = [...new Set(aliveIds
    .map((id) => privateState[id]?.role.name)
    .filter((name): name is string => typeof name === 'string' && SPECIAL_WIN_ROLES.has(name)) )];
  const unresolvedNeutral = aliveIds
    .map((id) => privateState[id])
    .filter((secret): secret is WerewolfPrivateState => Boolean(secret))
    .filter((secret) => getWerewolfTeam(secret.role, secret.resources).startsWith('neutral:'))
    .map((secret) => secret.role.name);
  const manualRoles = [...new Set([...specialRoleNames, ...unresolvedNeutral])];
  if (manualRoles.length > 0) {
    return { ended: false, requiresHostDecision: true, specialRoleNames: manualRoles };
  }
  const wolfCount = aliveIds.filter((id) => {
    const secret = privateState[id];
    return secret && getWerewolfTeam(secret.role, secret.resources) === 'werewolves';
  }).length;
  const villageCount = aliveIds.filter((id) => {
    const secret = privateState[id];
    return secret && getWerewolfTeam(secret.role, secret.resources) === 'villagers';
  }).length;
  if (wolfCount === 0) {
    return { ended: true, requiresHostDecision: false, winner: 'villagers', reason: 'no-wolf-side' };
  }
  if (wolfCount >= villageCount) {
    return { ended: true, requiresHostDecision: false, winner: 'werewolves', reason: 'wolf-side-parity' };
  }
  return { ended: false, requiresHostDecision: false };
}

function assertPhase(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function lastEliminated(state: WerewolfState): PlayerId[] {
  if (state.phase === 'dayDiscussion') return state.morningDeathIds;
  return state.phase === 'execution' ? state.eliminatedPlayerIds : [];
}

/** The only function allowed to change a Werewolf phase. */
export function transitionWerewolfPhase(
  state: WerewolfState,
  event: WerewolfTransitionEvent,
): WerewolfState {
  switch (event.type) {
    case 'RESET_GAME':
      assertPhase(state.phase === 'result', `Cannot reset game from ${state.phase}`);
      return { status: 'lobby', phase: 'lobby', night: 1 };
    case 'ASSIGN_ROLES':
      assertPhase(state.phase === 'lobby' || state.phase === 'result', `Cannot assign roles from ${state.phase}`);
      return {
        status: 'assigned', phase: 'assigned', night: 1,
        assignedAt: event.now, roleKeys: event.roleKeys,
      };
    case 'START_NIGHT': {
      assertPhase(
        ['assigned', 'dayDiscussion', 'execution'].includes(state.phase),
        `Cannot start night from ${state.phase}`,
      );
      const first = event.actionSequence[0];
      if (!first) {
        return {
          status: 'dayDiscussion', phase: 'dayDiscussion', night: event.night,
          morningDeathIds: [], startedAt: event.now,
          firstNightNoElimination: event.firstNightNoElimination,
        };
      }
      const publicSequence = event.actionSequence.map((step) => ({
        phaseId: step.phaseId,
        roleKey: step.roleKey,
        roleName: step.roleName,
        roleTh: step.roleTh,
        action: step.action,
        behavior: step.behavior,
      }));
      return {
        status: 'night', phase: 'night', night: event.night,
        phaseId: first.phaseId, step: 1, total: event.actionSequence.length,
        actionIndex: 0, actionSequence: publicSequence,
        durationSeconds: event.durationSeconds, startedAt: event.now,
        endsAt: event.now + event.durationSeconds * 1000,
        firstNightNoElimination: event.firstNightNoElimination,
      };
    }
    case 'ADVANCE_NIGHT': {
      assertPhase(state.status === 'night' && state.phase === 'night', `Cannot advance night from ${state.phase}`);
      if (state.status !== 'night' || state.phase !== 'night') return state;
      const nextIndex = (state.actionIndex ?? 0) + 1;
      const nextStep = state.actionSequence?.[nextIndex];
      if (!nextStep) throw new Error('No remaining night action; finish the night instead');
      return {
        ...state,
        phaseId: nextStep.phaseId,
        step: nextIndex + 1,
        actionIndex: nextIndex,
        startedAt: event.now,
        endsAt: event.now + state.durationSeconds * 1000,
      };
    }
    case 'FINISH_NIGHT':
      assertPhase(state.status === 'night', `Cannot finish night from ${state.phase}`);
      return {
        status: 'dayDiscussion', phase: 'dayDiscussion', night: state.night,
        morningDeathIds: event.morningDeathIds, startedAt: event.now,
        firstNightNoElimination: event.firstNightNoElimination,
      };
    case 'START_VOTING':
      assertPhase(state.phase === 'dayDiscussion', `Cannot vote from ${state.phase}`);
      return {
        status: 'voting', phase: 'voting', stage: 'nomination', night: state.night,
        voteId: event.voteId, alivePlayerIds: event.alivePlayerIds, startedAt: event.now,
      };
    case 'CLOSE_NOMINATION': {
      assertPhase(state.status === 'voting' && state.stage === 'nomination', `Cannot close nomination from ${state.phase}`);
      if (state.status !== 'voting' || state.stage !== 'nomination') return state;
      if (!event.tally.candidateUid) {
        return {
          status: 'execution', phase: 'execution', night: state.night,
          eliminated: false, eliminateCount: 0, pardonCount: 0,
          firstBallots: event.firstBallots, confirmBallots: {}, eliminatedPlayerIds: [],
          princeProtected: false, closedAt: event.now, roleRevealed: false,
        };
      }
      return {
        ...state,
        stage: 'defense',
        candidateUid: event.tally.candidateUid,
        score: event.tally.topScore,
        firstBallots: event.firstBallots,
        defenseEndsAt: event.now + event.defenseDurationSeconds * 1000,
        startedAt: event.now,
      };
    }
    case 'START_CONFIRMATION':
      assertPhase(state.status === 'voting' && state.stage === 'defense', `Cannot confirm from ${state.phase}`);
      if (state.status !== 'voting' || state.stage !== 'defense') return state;
      return {
        status: 'voting', phase: 'voting', stage: 'confirmation', night: state.night,
        voteId: state.voteId, alivePlayerIds: state.alivePlayerIds,
        candidateUid: state.candidateUid, confirmId: event.confirmId,
        firstBallots: state.firstBallots, startedAt: event.now,
      };
    case 'CLOSE_CONFIRMATION':
      assertPhase(state.status === 'voting' && state.stage === 'confirmation', `Cannot execute from ${state.phase}`);
      if (state.status !== 'voting' || state.stage !== 'confirmation') return state;
      return {
        status: 'execution', phase: 'execution', night: state.night,
        candidateUid: state.candidateUid,
        eliminated: event.eliminatedPlayerIds.includes(state.candidateUid),
        eliminateCount: event.tally.eliminateCount,
        pardonCount: event.tally.pardonCount,
        firstBallots: state.firstBallots,
        confirmBallots: event.tally.acceptedBallots,
        eliminatedPlayerIds: event.eliminatedPlayerIds,
        princeProtected: event.princeProtected,
        closedAt: event.now,
        roleRevealed: false,
      };
    case 'CONTINUE':
      assertPhase(state.phase === 'execution' || state.phase === 'dayDiscussion', `Cannot continue from ${state.phase}`);
      if (event.winCheck.ended) {
        return {
          status: 'result', phase: 'result', night: state.night,
          winner: event.winCheck.winner,
          lastEliminatedIds: lastEliminated(state),
          winnerLabel: event.winCheck.winner === 'villagers' ? 'ฝ่ายชาวบ้าน' : 'ฝ่ายมนุษย์หมาป่า',
          reason: event.winCheck.reason,
          endedAt: event.now,
          roleRevealed: false,
        };
      }
      return transitionWerewolfPhase(state, {
        type: 'START_NIGHT', night: state.night + 1, durationSeconds: 30,
        actionSequence: [], firstNightNoElimination: false, now: event.now,
      });
    case 'DECLARE_SPECIAL_WIN':
      return {
        status: 'result', phase: 'result', night: state.night,
        winner: 'special', winnerLabel: event.winnerLabel,
        lastEliminatedIds: lastEliminated(state),
        reason: 'manual-special', endedAt: event.now, roleRevealed: false,
      };
  }
}
