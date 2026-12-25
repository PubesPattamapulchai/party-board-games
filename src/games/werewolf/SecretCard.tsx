import type { PlayerId, WerewolfPlayer, WerewolfPrivateState } from '../../shared/types/room';

export interface SecretCardProps {
  secret: WerewolfPrivateState;
  players: Record<PlayerId, WerewolfPlayer>;
  isAlive: boolean;
}

export function SecretCard({ secret, players, isAlive }: SecretCardProps) {
  const { role, teammates, loverUid, lastResult } = secret;
  return (
    <div className={`werewolf-game__secret werewolf-game__secret--${role.cat.toLowerCase()}`}>
      <span>{role.cat}</span>
      <h2>{role.th}</h2><h3>{role.name}</h3>
      <p>{role.ability}</p>
      {lastResult ? (
        <div className="werewolf-game__result-note">ผลคืนที่ {lastResult.night}: {lastResult.text}</div>
      ) : null}
      {loverUid ? (
        <div className="werewolf-game__team">คู่รักของคุณ: {players[loverUid]?.name ?? 'ผู้เล่น'}</div>
      ) : null}
      {teammates && teammates.length > 0 ? (
        <div className="werewolf-game__team">ทีมที่คุณรู้จัก: {teammates.map((mate) => mate.name).join(', ')}</div>
      ) : null}
      {!isAlive ? (
        <div className="werewolf-game__deaths">คุณถูกกำจัดแล้ว จึงใช้พลังและโหวตไม่ได้</div>
      ) : null}
    </div>
  );
}
