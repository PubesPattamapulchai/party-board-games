import { useState } from 'react';
import { Button, PlayerList, RoomCodeDisplay } from '../shared/components';
import type { GameRoom, PlayerId } from '../shared/types/room';

export interface LobbyProps {
  currentPlayerId: PlayerId;
  onLeave: () => void;
  onStart: () => void;
  onRemove: (playerId: PlayerId) => Promise<void>;
  room: GameRoom;
}

const GAME_META = {
  spyfall: { icon: '🕵️', label: 'Spyfall', message: 'รออย่างน้อย 3 คน แล้ว Host ตั้งเวลาและเริ่มรอบ' },
  insider: { icon: '🎭', label: 'Insider', message: 'ต้องมี 4 คนขึ้นไป แล้ว Host เลือกจำนวนวนและเริ่มแมตช์' },
  werewolf: { icon: '🌙', label: 'Werewolf', message: 'รอผู้เล่นให้ครบ แล้ว Host จัดลำดับ Role' },
} as const;

export function Lobby({ currentPlayerId, onLeave, onStart, onRemove, room }: LobbyProps) {
  const [removeError, setRemoveError] = useState<string | null>(null);
  const isHost = room.hostUid === currentPlayerId;
  const meta = GAME_META[room.gameType];
  const connectedCount = Object.values(room.players).filter((player) => player.connected).length;

  return (
    <main className={`shell lobby-page lobby-page--${room.gameType}`}>
      <header className="page-nav">
        <button className="brand-link" onClick={onLeave} type="button">✦ Party Board Games</button>
        <span className="status-pill"><i /> {String(connectedCount)} online</span>
      </header>

      <div className="lobby-layout">
        <section className="surface lobby-hero">
          <div className="lobby-hero__icon" aria-hidden="true">{meta.icon}</div>
          <span className="eyebrow">{meta.label} ROOM</span>
          <h1>ห้องพร้อมแล้ว</h1>
          <p>ส่งรหัสนี้ให้เพื่อน แล้วรอทุกคนเข้าห้องก่อนเริ่มเกม</p>
          <RoomCodeDisplay code={room.code} copyLabel="คัดลอกรหัส" />
          <div className="lobby-hint">{meta.message}</div>
          {isHost ? (
            <Button className="lobby-start" onClick={onStart}>ตั้งค่าและเริ่มเกม</Button>
          ) : (
            <div className="waiting-indicator"><span /><span /><span /> รอ Host เริ่มเกม</div>
          )}
        </section>

        <aside className="surface lobby-players">
          <div className="section-heading">
            <div><span className="eyebrow">PLAYERS</span><h2>ผู้เล่นในห้อง</h2></div>
            <strong>{String(Object.keys(room.players).length)}</strong>
          </div>
          <PlayerList
            currentPlayerId={currentPlayerId}
            players={room.players}
            {...(isHost
              ? {
                  onRemove: (playerId: PlayerId) => {
                    setRemoveError(null);
                    onRemove(playerId).catch((error: unknown) => {
                      setRemoveError(error instanceof Error ? error.message : 'นำผู้เล่นออกไม่สำเร็จ');
                    });
                  },
                }
              : {})}
          />
          {removeError ? <div className="form-error" role="alert">{removeError}</div> : null}
          <p className="privacy-note">🔒 การ์ดลับจะแสดงเฉพาะบนหน้าจอของเจ้าของ Role</p>
        </aside>
      </div>
    </main>
  );
}
