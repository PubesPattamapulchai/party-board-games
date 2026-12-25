import { isRecord } from './roomCore';

type Fields = Record<string, unknown>;

/** Rewrites every child of a node. Firebase returns nodes with small number keys as arrays. */
function mapChildren(node: unknown, change: (child: Fields) => Fields): Fields {
  if (typeof node !== 'object' || node === null) return {};
  return Object.fromEntries(
    Object.entries(node as Fields).map(([key, child]) => [key, isRecord(child) ? change(child) : child]),
  );
}

function fillTurn(turn: unknown): unknown {
  return isRecord(turn) && turn.active === true
    ? { context: {}, resources: {}, excludedTargets: [], ...turn }
    : turn;
}

function fillState(state: unknown): unknown {
  if (!isRecord(state)) return state;
  switch (state.status) {
    case 'dayDiscussion':
      return { morningDeathIds: [], ...state };
    case 'voting':
      return state.stage === 'nomination' ? state : { firstBallots: {}, ...state };
    case 'execution':
      return { firstBallots: {}, confirmBallots: {}, eliminatedPlayerIds: [], ...state };
    case 'result':
      return { lastEliminatedIds: [], ...state };
    default:
      return state;
  }
}

function fillEngine(engine: Fields): Fields {
  const resolution = isRecord(engine.nightResolution) ? engine.nightResolution : {};
  return {
    ...engine,
    nightResolution: { protectedPlayerIds: [], witchKillIds: [], extraKillIds: [], ...resolution },
    ...(Array.isArray(engine.actionSequence)
      ? {
          actionSequence: engine.actionSequence.map((step: unknown) =>
            isRecord(step) ? { actorIds: [], ...step } : step),
        }
      : {}),
  };
}

/** Firebase does not store {} or [], so this puts back every empty field the game reads. */
export function fillWerewolfDefaults(raw: Fields): Fields {
  return {
    ...raw,
    state: fillState(raw.state),
    private: mapChildren(raw.private, (secret) => ({
      resources: {}, teammates: [], ...secret, turn: fillTurn(secret.turn),
    })),
    ...(isRecord(raw.engine) ? { engine: fillEngine(raw.engine) } : {}),
    ...(raw.actions
      ? {
          actions: mapChildren(raw.actions, (night) =>
            mapChildren(night, (phase) =>
              mapChildren(phase, (action) => ({ selected: [], ...action })))),
        }
      : {}),
  };
}
