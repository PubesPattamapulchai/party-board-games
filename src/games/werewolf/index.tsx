import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../../shared/art/Avatar';
import { Burst } from '../../shared/art/covers';
import { Icon } from '../../shared/art/icons';
import { RoleArt } from '../../shared/art/RoleArt';
import { Button, Modal, PlayerList, RoomCodeDisplay, SecretReveal, Timer } from '../../shared/components';
import {
  advanceWerewolfNight,
  assignWerewolfRolesInRoom,
  closeWerewolfConfirmation,
  closeWerewolfNominations,
  continueWerewolfGame,
  declareWerewolfSpecialWinner,
  removePlayer,
  resetWerewolfGame,
  sendWerewolfPackMessage,
  sendWerewolfPackSignal,
  startWerewolfConfirmation,
  startWerewolfNight,
  startWerewolfVoting,
  submitWerewolfAction,
  submitWerewolfConfirmation,
  submitWerewolfNomination,
  subscribeWerewolfPackChannel,
  type WerewolfPackChannelSnapshot,
} from '../../shared/services/roomService';
import { getServerNow } from '../../shared/services/serverClockService';
import type { PlayerId, WerewolfConfirmChoice } from '../../shared/types/room';
import { getWerewolfPreset, getWerewolfRole, WEREWOLF_ROLES } from './data/roles';
import { SecretCard } from './SecretCard';
import type { WerewolfGameProps } from './types';

type BusyAction =
  | 'remove' | 'assign' | 'night' | 'night-action' | 'advance' | 'vote-start' | 'nominate'
  | 'nomination-close' | 'confirmation-start' | 'confirm' | 'confirmation-close'
  | 'continue' | 'special-win' | 'reset' | null;

interface TargetSelection {
  phaseId: string;
  targetIds: PlayerId[];
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error('Werewolf action failed');
}

function currentRoleLabel(roleKey: string): string {
  const role = getWerewolfRole(roleKey);
  return role ? `${role.th} (${role.name})` : roleKey;
}

function moveRole(roleKeys: readonly string[], index: number, offset: -1 | 1): string[] {
  const destination = index + offset;
  if (destination < 0 || destination >= roleKeys.length) return [...roleKeys];
  const next = [...roleKeys];
  const source = next[index];
  const target = next[destination];
  if (!source || !target) return next;
  next[index] = target;
  next[destination] = source;
  return next;
}

export function WerewolfGame({ room, currentPlayerId }: WerewolfGameProps) {
  const initialPreset = getWerewolfPreset(Object.keys(room.players).length);
  const assignedKeys = room.state.phase === 'assigned' ? room.state.roleKeys : undefined;
  const [roleKeys, setRoleKeys] = useState<string[]>(() =>
    assignedKeys ?? [...(initialPreset?.roleKeys ?? [])]
  );
  const [roleToAdd, setRoleToAdd] = useState<string>(WEREWOLF_ROLES[0].key);
  const [manualActiveRoleKeys, setManualActiveRoleKeys] = useState<string[]>([]);
  const [nightDuration, setNightDuration] = useState(30);
  const [firstNightSafe, setFirstNightSafe] = useState(true);
  const [secretOpen, setSecretOpen] = useState(false);
  const [targetSelection, setTargetSelection] = useState<TargetSelection | null>(null);
  const [healPhaseId, setHealPhaseId] = useState<string | null>(null);
  const [nomination, setNomination] = useState<{ voteId: string; targetId: string } | null>(null);
  const [confirmation, setConfirmation] = useState<{ confirmId: string; choice: WerewolfConfirmChoice } | null>(null);
  const [submittedVoteId, setSubmittedVoteId] = useState('');
  const [submittedConfirmId, setSubmittedConfirmId] = useState('');
  const [specialWinner, setSpecialWinner] = useState('');
  const [packMessage, setPackMessage] = useState('');
  const [packChannel, setPackChannel] = useState<WerewolfPackChannelSnapshot | null>(null);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [error, setError] = useState<Error | null>(null);

  const isHost = room.hostUid === currentPlayerId;
  const player = room.players[currentPlayerId];
  const secret = room.private[currentPlayerId];
  const playerIds = Object.keys(room.players);
  const alivePlayerIds = playerIds.filter((id) => room.players[id]?.alive === true);
  const isAlive = player?.alive === true;
  const activeTurn = secret?.turn.active ? secret.turn : undefined;
  const selectedTargets = activeTurn && targetSelection?.phaseId === activeTurn.phaseId
    ? targetSelection.targetIds
    : [];
  const canHeal = activeTurn?.behavior.kind === 'witch' &&
    !activeTurn.resources.witchHealUsed && Boolean(activeTurn.context.wolfTarget);
  const willHeal = canHeal && healPhaseId === activeTurn.phaseId;
  const nominationState = room.state.status === 'voting' && room.state.stage === 'nomination'
    ? room.state : undefined;
  const defenseState = room.state.status === 'voting' && room.state.stage === 'defense'
    ? room.state : undefined;
  const confirmationState = room.state.status === 'voting' && room.state.stage === 'confirmation'
    ? room.state : undefined;
  const voteReceiptCount = nominationState
    ? Object.keys(room.voteReceipts?.[nominationState.voteId] ?? {}).length : 0;
  const confirmReceiptCount = confirmationState
    ? Object.keys(room.confirmReceipts?.[confirmationState.confirmId] ?? {}).length : 0;
  const ownVoteLocked = nominationState
    ? submittedVoteId === nominationState.voteId || Boolean(room.voteReceipts?.[nominationState.voteId]?.[currentPlayerId]) : false;
  const ownConfirmLocked = confirmationState
    ? submittedConfirmId === confirmationState.confirmId || Boolean(room.confirmReceipts?.[confirmationState.confirmId]?.[currentPlayerId]) : false;

  const manualRoles = useMemo(() => roleKeys.filter((key, index) => {
    const role = getWerewolfRole(key);
    return role?.mode === 'manual' && roleKeys.indexOf(key) === index;
  }), [roleKeys]);
  const balancePoints = useMemo(() => roleKeys.reduce((sum, key) => {
    const points = getWerewolfRole(key)?.points;
    return sum + (typeof points === 'number' ? points : 0);
  }, 0), [roleKeys]);

  useEffect(() => {
    if (!activeTurn || activeTurn.behavior.kind !== 'werewolf') {
      return undefined;
    }
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    void subscribeWerewolfPackChannel(room.code, activeTurn.phaseId, (channel) => {
      if (!disposed) setPackChannel(channel);
    }).then((stop) => {
      if (disposed) stop();
      else unsubscribe = stop;
    }).catch((subscriptionError: unknown) => {
      if (!disposed) setError(normalizeError(subscriptionError));
    });
    return () => { disposed = true; unsubscribe?.(); };
  }, [activeTurn, room.code]);

  useEffect(() => {
    if (!isHost || room.state.status !== 'night' || room.state.phase !== 'night') return;
    if (!('speechSynthesis' in window)) return;
    const step = room.state.actionSequence?.[room.state.actionIndex ?? 0];
    if (!step) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(`${step.roleTh} ลืมตา ${step.action}`);
    utterance.lang = 'th-TH';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
    return () => { window.speechSynthesis.cancel(); };
  }, [isHost, room.state]);

  async function runAction(action: Exclude<BusyAction, null>, task: () => Promise<void>) {
    setBusyAction(action);
    setError(null);
    try {
      await task();
    } catch (actionError: unknown) {
      setError(normalizeError(actionError));
    } finally {
      setBusyAction(null);
    }
  }

  const handleRemovePlayer = (playerId: PlayerId): void => {
    void runAction('remove', () => removePlayer(room.code, playerId));
  };

  const handleAssign = (): void => {
    void runAction('assign', async () => {
      await assignWerewolfRolesInRoom(room.code, roleKeys, await getServerNow());
      setSecretOpen(true);
    });
  };

  const handleStartNight = (night: number): void => {
    void runAction('night', async () => {
      await startWerewolfNight(
        room.code,
        night,
        nightDuration,
        night === 1 && firstNightSafe,
        manualActiveRoleKeys,
        await getServerNow(),
      );
    });
  };

  const toggleTarget = (targetId: PlayerId): void => {
    if (!activeTurn) return;
    const previous = targetSelection?.phaseId === activeTurn.phaseId ? targetSelection.targetIds : [];
    const targetIds = previous.includes(targetId)
      ? previous.filter((id) => id !== targetId)
      : previous.length < activeTurn.behavior.targetCount ? [...previous, targetId] : previous;
    setTargetSelection({ phaseId: activeTurn.phaseId, targetIds });
  };

  const handleNightAction = (skipped: boolean): void => {
    if (!activeTurn) return;
    void runAction('night-action', async () => {
      await submitWerewolfAction(room.code, activeTurn.phaseId, {
        selected: skipped ? [] : selectedTargets,
        skipped,
        ...(activeTurn.behavior.kind === 'witch' ? { saveWolfTarget: willHeal && !skipped } : {}),
        submittedAt: await getServerNow(),
      });
    });
  };

  const handleAdvanceNight = (): void => {
    void runAction('advance', async () => {
      await advanceWerewolfNight(room.code, await getServerNow());
      setTargetSelection(null);
    });
  };

  const handleContinue = (): void => {
    void runAction('continue', async () => {
      await continueWerewolfGame(room.code, nightDuration, manualActiveRoleKeys, await getServerNow());
    });
  };

  const candidateName = (candidateId: string | undefined): string =>
    candidateId ? (room.players[candidateId]?.name ?? 'ผู้เล่น') : 'ไม่มีผู้ถูกเสนอชื่อ';

  const handleCloseNominations = (): void => {
    if (
      nominationState && voteReceiptCount < nominationState.alivePlayerIds.length &&
      !window.confirm(`ส่งแล้ว ${String(voteReceiptCount)}/${String(nominationState.alivePlayerIds.length)} คน ปิดรอบตอนนี้หรือไม่?`)
    ) return;
    void runAction('nomination-close', async () => {
      await closeWerewolfNominations(room.code, 60, await getServerNow());
    });
  };

  const handleCloseConfirmation = (): void => {
    if (
      confirmationState && confirmReceiptCount < confirmationState.alivePlayerIds.length &&
      !window.confirm(`ส่งแล้ว ${String(confirmReceiptCount)}/${String(confirmationState.alivePlayerIds.length)} คน ปิดรอบตอนนี้หรือไม่?`)
    ) return;
    void runAction('confirmation-close', async () => {
      await closeWerewolfConfirmation(room.code, await getServerNow());
    });
  };

  return (
    <main className="game game--werewolf" data-phase={room.state.phase}>
      <header className="game__header">
        <div><h1 className="lettering wordmark--werewolf">Werewolf</h1><p>คืนนี้ใครจะรอดถึงเช้า</p></div>
        {room.state.phase === 'lobby' ? <RoomCodeDisplay code={room.code} /> : null}
      </header>

      {error ? <div className="game__error" role="alert">{error.message}</div> : null}

      <div className="game__grid">
        <section className={`game__panel game__stack${room.state.phase === 'night' && !activeTurn ? ' game__panel--night' : ''}`}>
          {room.state.phase === 'lobby' ? (
            <section className="game__stack">
              <h2>จัดชุดบทบาท</h2>
              <p>จำนวนบทบาทต้องตรงกับผู้เล่น {playerIds.length} คน ลำดับนี้คือลำดับเรียกตอนกลางคืน</p>
              {isHost ? (
                <>
                  <div className="game__role-add">
                    <select value={roleToAdd} onChange={(event) => { setRoleToAdd(event.currentTarget.value); }}>
                      {WEREWOLF_ROLES
                        .filter((role) => role.name !== 'Moderator' && role.name !== 'The Moderator')
                        .map((role) => <option key={role.key} value={role.key}>{role.th} · {role.name}</option>)}
                    </select>
                    <Button onClick={() => { if (roleToAdd) setRoleKeys((keys) => [...keys, roleToAdd]); }} variant="secondary">เพิ่ม</Button>
                  </div>
                  <ol className="game__role-list">
                    {roleKeys.map((key, index) => (
                      <li key={`${key}-${String(index)}`}>
                        <span>{currentRoleLabel(key)}</span>
                        <div>
                          <button disabled={index === 0} onClick={() => { setRoleKeys((keys) => moveRole(keys, index, -1)); }} type="button" aria-label="เลื่อนขึ้น"><Icon name="up" /></button>
                          <button disabled={index === roleKeys.length - 1} onClick={() => { setRoleKeys((keys) => moveRole(keys, index, 1)); }} type="button" aria-label="เลื่อนลง"><Icon name="down" /></button>
                          <button onClick={() => { setRoleKeys((keys) => keys.filter((_, roleIndex) => roleIndex !== index)); }} type="button" aria-label="เอาบทนี้ออก"><Icon name="close" /></button>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <div className={roleKeys.length === playerIds.length ? 'game__ok' : 'game__warning'}>
                    บทบาท {roleKeys.length} / ผู้เล่น {playerIds.length} · Balance {balancePoints > 0 ? '+' : ''}{balancePoints}
                  </div>
                  <Button disabled={roleKeys.length !== playerIds.length} loading={busyAction === 'assign'} onClick={handleAssign}>
                    สุ่มและแจกบทบาท
                  </Button>
                </>
              ) : <div className="game__notice">รอ Host จัดชุดบทบาท</div>}
            </section>
          ) : null}

          {room.state.phase === 'assigned' ? (
            <section className="game__stack">
              <h2>แจกบทบาทแล้ว</h2>
              <p>แต่ละคนเปิดการ์ดลับของตัวเอง จากนั้นวางอุปกรณ์และหลับตา</p>
              <Button onClick={() => { setSecretOpen(true); }} variant="secondary">ดูการ์ดลับของฉัน</Button>
              {isHost ? (
                <>
                  <label className="game__toggle"><input checked={firstNightSafe} onChange={(event) => { setFirstNightSafe(event.currentTarget.checked); }} type="checkbox" /> คืนแรกปลอดภัย (ไม่ฆ่าและไม่โหวต)</label>
                  <label>เวลาต่อ Role
                    <input max={180} min={5} onChange={(event) => { setNightDuration(event.currentTarget.valueAsNumber); }} type="number" value={nightDuration} />
                  </label>
                  {manualRoles.length > 0 ? <ManualRoleSelector keys={manualRoles} selected={manualActiveRoleKeys} onChange={setManualActiveRoleKeys} /> : null}
                  <Button loading={busyAction === 'night'} onClick={() => { handleStartNight(1); }}>เริ่มคืนที่ 1</Button>
                </>
              ) : <div className="game__notice">รอ Host เริ่มคืนแรก</div>}
            </section>
          ) : null}

          {room.state.status === 'night' && room.state.phase === 'night' ? (
            <section className="game__stack">
              {activeTurn
                ? <h2>ถึงคิวของคุณ · {activeTurn.role.th}</h2>
                : <div className="game__sleep"><h2>{isAlive ? 'หลับตาและรอเรียกบทบาทของคุณ' : 'คุณถูกกำจัดแล้ว จึงดูได้อย่างเดียว'}</h2></div>}
              <Timer endsAt={room.state.endsAt} label="เวลาของบทบาท" onExpire={isHost ? handleAdvanceNight : undefined} />
              <div className="game__progress">
                คืนที่ {room.state.night} · กำลังเรียก: {room.state.actionSequence?.[room.state.actionIndex ?? 0]?.roleTh ?? 'บทถัดไป'} · ลำดับ {room.state.step}/{room.state.total}
              </div>
              <p>{room.state.actionSequence?.[room.state.actionIndex ?? 0]?.action}</p>
              {activeTurn ? (
                <div className="game__action-card">
                  <p>{activeTurn.behavior.prompt}</p>
                  {canHeal ? (
                    <label className="game__toggle"><input checked={willHeal} onChange={(event) => { setHealPhaseId(event.currentTarget.checked ? activeTurn.phaseId : null); }} type="checkbox" /> ใช้ยาช่วย {activeTurn.context.wolfTargetName}</label>
                  ) : null}
                  {activeTurn.behavior.targetCount > 0 ? (
                    <TargetGrid
                      allowSelf={activeTurn.behavior.allowSelf}
                      currentPlayerId={currentPlayerId}
                      excluded={activeTurn.excludedTargets}
                      onToggle={toggleTarget}
                      players={room.players}
                      selected={selectedTargets}
                    />
                  ) : null}
                  {activeTurn.behavior.kind === 'werewolf' ? (
                    <div className="game__pack">
                      <strong>คุยลับในฝูง</strong>
                      <div className="game__signals">
                        {Object.entries(packChannel?.signals ?? {}).map(([uid, signal]) => (
                          <span key={uid}>{room.players[uid]?.name ?? 'หมาป่า'} → {room.players[signal.target]?.name ?? 'เป้าหมาย'}</span>
                        ))}
                      </div>
                      <Button disabled={!selectedTargets[0]} onClick={() => { const target = selectedTargets[0]; if (!target) return; void runAction('night-action', async () => { await sendWerewolfPackSignal(room.code, activeTurn.phaseId, target, await getServerNow()); }); }} variant="ghost">ส่งสัญญาณเป้าหมาย</Button>
                      <div className="game__chat">
                        {Object.entries(packChannel?.messages ?? {}).sort(([, a], [, b]) => a.createdAt - b.createdAt).map(([id, message]) => <div key={id}><b>{room.players[message.senderUid]?.name ?? 'หมาป่า'}:</b> {message.text}</div>)}
                      </div>
                      <div className="game__role-add">
                        <input maxLength={180} onChange={(event) => { setPackMessage(event.currentTarget.value); }} placeholder="ข้อความลับถึงฝูง" value={packMessage} />
                        <Button disabled={!packMessage.trim()} onClick={() => { const text = packMessage; void runAction('night-action', async () => { await sendWerewolfPackMessage(room.code, activeTurn.phaseId, text, await getServerNow()); setPackMessage(''); }); }} variant="secondary">ส่ง</Button>
                      </div>
                    </div>
                  ) : null}
                  <div className="game__actions">
                    {activeTurn.behavior.optional ? <Button disabled={busyAction === 'night-action'} onClick={() => { handleNightAction(true); }} variant="ghost">ไม่ใช้ความสามารถ</Button> : null}
                    <Button
                      disabled={
                        (activeTurn.behavior.targetCount !== selectedTargets.length &&
                          !(willHeal && selectedTargets.length === 0)) || busyAction === 'night-action'
                      }
                      loading={busyAction === 'night-action'}
                      onClick={() => { handleNightAction(false); }}
                    >ยืนยันลับ</Button>
                  </div>
                </div>
              ) : null}
              {isHost ? <Button loading={busyAction === 'advance'} onClick={handleAdvanceNight} variant="secondary">จบลำดับนี้ / ลำดับถัดไป</Button> : null}
            </section>
          ) : null}

          {room.state.phase === 'dayDiscussion' ? (
            <section className="game__stack">
              <h2>รุ่งเช้า · คืนที่ {room.state.night}</h2>
              <div className="splash splash--dawn">
                {room.state.morningDeathIds.length > 0 ? (
                  <div className="splash__cast">
                    {room.state.morningDeathIds.map((id) => <Avatar key={id} mood="dead" seed={id} />)}
                  </div>
                ) : null}
                <p>
                  {room.state.morningDeathIds.length > 0
                    ? `ถูกกำจัด: ${room.state.morningDeathIds.map((id) => candidateName(id)).join(', ')}`
                    : 'คืนนี้ไม่มีผู้ถูกกำจัด'}
                </p>
              </div>
              <p>พูดคุย วิเคราะห์ และห้ามเปิดเผย Role ที่ระบบยังไม่เปิด</p>
              {isHost && room.state.night === 1 && room.state.firstNightNoElimination
                ? <Button loading={busyAction === 'continue'} onClick={handleContinue}>ข้ามโหวตและเริ่มคืนที่ 2</Button>
                : isHost ? <Button loading={busyAction === 'vote-start'} onClick={() => { void runAction('vote-start', async () => { await startWerewolfVoting(room.code, await getServerNow()); }); }}>เริ่มโหวต</Button>
                  : <div className="game__notice">รอ Host เริ่มโหวต</div>}
            </section>
          ) : null}

          {nominationState ? (
            <section className="game__stack">
              <h2>เสนอชื่อผู้ถูกประหาร</h2>
              {isAlive ? (
                <>
                  <TargetGrid allowSelf={false} currentPlayerId={currentPlayerId} excluded={[]} onToggle={(id) => { setNomination({ voteId: nominationState.voteId, targetId: id }); }} players={room.players} selected={nomination?.voteId === nominationState.voteId ? [nomination.targetId] : []} />
                  <Button disabled={!nomination?.targetId || ownVoteLocked} loading={busyAction === 'nominate'} onClick={() => { if (!nomination?.targetId) return; void runAction('nominate', async () => { await submitWerewolfNomination(room.code, nominationState.voteId, nomination.targetId, await getServerNow()); setSubmittedVoteId(nominationState.voteId); }); }}>{ownVoteLocked ? 'ล็อกคะแนนแล้ว' : 'ส่งคะแนนลับ'}</Button>
                </>
              ) : <div className="game__notice">ผู้เล่นที่ตายแล้วโหวตไม่ได้</div>}
              <div className="game__progress">ส่งแล้ว {voteReceiptCount} / {nominationState.alivePlayerIds.length}</div>
              {isHost ? <Button loading={busyAction === 'nomination-close'} onClick={handleCloseNominations} variant="secondary">ปิดรอบและเปิดผล</Button> : null}
            </section>
          ) : null}

          {defenseState ? (
            <section className="game__stack">
              <h2>{candidateName(defenseState.candidateUid)} แก้ตัว</h2>
              <p>คะแนนเสนอชื่อ {defenseState.score} · เปิดคะแนนรอบแรกแล้ว</p>
              <Timer endsAt={defenseState.defenseEndsAt} label="เวลาแก้ตัว" onExpire={isHost ? () => { void runAction('confirmation-start', async () => { await startWerewolfConfirmation(room.code, await getServerNow()); }); } : undefined} />
              {isHost ? <Button loading={busyAction === 'confirmation-start'} onClick={() => { void runAction('confirmation-start', async () => { await startWerewolfConfirmation(room.code, await getServerNow()); }); }}>เปิดโหวตยืนยัน</Button> : null}
            </section>
          ) : null}

          {confirmationState ? (
            <section className="game__stack">
              <h2>กำจัด {candidateName(confirmationState.candidateUid)} หรือไม่?</h2>
              {isAlive ? (
                <div className="game__actions">
                  {(['eliminate', 'pardon'] as const).map((choice) => (
                    <Button
                      disabled={ownConfirmLocked || (secret?.role.name === 'Pacifist' && choice === 'eliminate') || (secret?.role.name === 'Villager Idiot' && choice === 'pardon')}
                      key={choice}
                      onClick={() => { setConfirmation({ confirmId: confirmationState.confirmId, choice }); }}
                      variant={confirmation?.confirmId === confirmationState.confirmId && confirmation.choice === choice ? (choice === 'eliminate' ? 'danger' : 'primary') : 'ghost'}
                    >{choice === 'eliminate' ? 'กำจัด' : 'ให้อภัย'}</Button>
                  ))}
                  <Button disabled={!confirmation || ownConfirmLocked} loading={busyAction === 'confirm'} onClick={() => { if (!confirmation) return; void runAction('confirm', async () => { await submitWerewolfConfirmation(room.code, confirmationState.confirmId, confirmation.choice, await getServerNow()); setSubmittedConfirmId(confirmationState.confirmId); }); }}>ส่งคะแนนลับ</Button>
                </div>
              ) : <div className="game__notice">ผู้เล่นที่ตายแล้วโหวตไม่ได้</div>}
              <div className="game__progress">ส่งแล้ว {confirmReceiptCount} / {confirmationState.alivePlayerIds.length}</div>
              {isHost ? <Button loading={busyAction === 'confirmation-close'} onClick={handleCloseConfirmation} variant="secondary">ปิดรอบและตัดสิน</Button> : null}
            </section>
          ) : null}

          {room.state.phase === 'execution' ? (
            <section className="game__stack">
              <h2>{room.state.eliminated ? `${candidateName(room.state.candidateUid)} ถูกกำจัด` : 'ไม่มีผู้ถูกกำจัด'}</h2>
              <p>กำจัด {room.state.eliminateCount} · ให้อภัย {room.state.pardonCount}{room.state.princeProtected ? ' · Prince ใช้สิทธิ์รอด' : ''}</p>
              <div className="game__notice">ไม่เปิดเผย Role ตามกติกา legacy</div>
              {isHost ? (
                <>
                  <Button loading={busyAction === 'continue'} onClick={handleContinue}>เริ่มคืนถัดไป</Button>
                  <label>ประกาศผู้ชนะเงื่อนไขพิเศษ
                    <input onChange={(event) => { setSpecialWinner(event.currentTarget.value); }} placeholder="ชื่อ Role / ฝ่าย" value={specialWinner} />
                  </label>
                  <Button disabled={!specialWinner.trim()} loading={busyAction === 'special-win'} onClick={() => { void runAction('special-win', async () => { await declareWerewolfSpecialWinner(room.code, specialWinner, await getServerNow()); }); }} variant="ghost">ประกาศผลพิเศษ</Button>
                </>
              ) : null}
            </section>
          ) : null}

          {room.state.phase === 'result' ? (
            <section className="game__winner">
              <div className="splash">
                <Burst />
                {room.state.winner === 'special' ? null : <RoleArt role={room.state.winner === 'werewolves' ? 'wolf' : 'village'} />}
                <h2 className="lettering"><span>{room.state.winnerLabel}</span> <span>ชนะ</span></h2>
              </div>
              {room.state.lastEliminatedIds.length > 0
                ? <div className="game__deaths">{room.state.lastEliminatedIds.map((id) => <Avatar key={id} mood="dead" seed={id} />)}ถูกกำจัดล่าสุด: {room.state.lastEliminatedIds.map((id) => candidateName(id)).join(', ')}</div>
                : null}
              <p>จบเกมโดยยังไม่ส่ง Role ของคนอื่นมาเปิดที่หน้าจอนี้</p>
              {isHost ? <Button loading={busyAction === 'reset'} onClick={() => { void runAction('reset', async () => { await resetWerewolfGame(room.code); setRoleKeys([]); setManualActiveRoleKeys([]); }); }} variant="secondary">จัดเกมใหม่</Button> : null}
            </section>
          ) : null}
        </section>

        <aside className="game__panel game__stack">
          {secret ? (
            <Button onClick={() => { setSecretOpen(true); }} variant="secondary">
              <Icon name="lock" /> ดู Role ของฉัน{secret.lastResult?.night === room.state.night ? ' · มีผลใหม่' : ''}
            </Button>
          ) : null}
          <h2>ผู้เล่น ({alivePlayerIds.length} มีชีวิต / {playerIds.length})</h2>
          <PlayerList
            className={room.state.phase === 'lobby' ? 'player-list--cast' : ''}
            currentPlayerId={currentPlayerId}
            players={room.players}
            {...(isHost && room.state.phase === 'lobby' ? { onRemove: handleRemovePlayer } : {})}
          />
          
        </aside>
      </div>

      <Modal closeLabel="ซ่อนการ์ด" onClose={() => { setSecretOpen(false); }} open={secretOpen && Boolean(secret)} title="การ์ดลับของคุณ">
        {secret ? <SecretReveal key={room.state.phase === 'lobby' ? 'lobby' : secret.role.key}><SecretCard isAlive={isAlive} players={room.players} secret={secret} /></SecretReveal> : null}
      </Modal>
    </main>
  );
}

interface TargetGridProps {
  allowSelf: boolean;
  currentPlayerId: PlayerId;
  excluded: readonly PlayerId[];
  onToggle: (playerId: PlayerId) => void;
  players: WerewolfGameProps['room']['players'];
  selected: readonly PlayerId[];
}

function TargetGrid({ allowSelf, currentPlayerId, excluded, onToggle, players, selected }: TargetGridProps) {
  return <div className="game__targets">{Object.entries(players).filter(([, target]) => target.alive).map(([id, target]) => (
    <button className={selected.includes(id) ? 'game__target game__target--selected' : 'game__target'} disabled={excluded.includes(id) || (!allowSelf && id === currentPlayerId)} key={id} onClick={() => { onToggle(id); }} type="button"><Avatar seed={id} />{target.name}</button>
  ))}</div>;
}

function ManualRoleSelector({ keys, selected, onChange }: { keys: readonly string[]; selected: readonly string[]; onChange: (keys: string[]) => void }) {
  return <fieldset className="game__manual"><legend>Role manual ที่ให้ตื่นคืนนี้</legend>{keys.map((key) => <label key={key}><input checked={selected.includes(key)} onChange={(event) => { onChange(event.currentTarget.checked ? [...selected, key] : selected.filter((value) => value !== key)); }} type="checkbox" /> {currentRoleLabel(key)}</label>)}</fieldset>;
}

export * from './data/roles';
export * from './logic';
export * from './types';

export default WerewolfGame;
