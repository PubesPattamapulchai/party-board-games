import { RoleArt, type RolePortrait } from '../../shared/art/RoleArt';
import type { PlayerId, WerewolfPlayer, WerewolfPrivateState } from '../../shared/types/room';

export interface SecretCardProps {
  secret: WerewolfPrivateState;
  players: Record<PlayerId, WerewolfPlayer>;
  isAlive: boolean;
}

const TEAM_PORTRAITS: Readonly<Record<string, RolePortrait>> = {
  Villagers: 'village', Additional: 'village', Werewolves: 'wolf',
};
const TEAM_LABELS: Readonly<Record<string, string>> = {
  Villagers: 'ฝ่ายชาวบ้าน', Additional: 'ฝ่ายชาวบ้าน', Werewolves: 'ฝ่ายมนุษย์หมาป่า',
};

export function SecretCard({ secret, players, isAlive }: SecretCardProps) {
  const { role, teammates, loverUid, lastResult } = secret;
  return (
    <div className={`game__secret game__secret--${role.cat.toLowerCase()}`}>
      <RoleArt role={TEAM_PORTRAITS[role.cat] ?? 'other'} />
      <h2>{role.th}</h2><h3>{role.name}</h3>
      <p>{TEAM_LABELS[role.cat] ?? 'ฝ่ายอิสระ'}</p>
      <p>{role.ability}</p>
      {lastResult ? (
        <div className="game__result-note">ผลคืนที่ {lastResult.night}: {lastResult.text}</div>
      ) : null}
      {loverUid ? (
        <div className="game__team">คู่รักของคุณ: {players[loverUid]?.name ?? 'ผู้เล่น'}</div>
      ) : null}
      {teammates && teammates.length > 0 ? (
        <div className="game__team">ทีมที่คุณรู้จัก: {teammates.map((mate) => mate.name).join(', ')}</div>
      ) : null}
      {!isAlive ? (
        <div className="game__deaths">คุณถูกกำจัดแล้ว จึงใช้พลังและโหวตไม่ได้</div>
      ) : null}
    </div>
  );
}
