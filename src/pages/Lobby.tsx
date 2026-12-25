import { useState } from 'react';
import { CoverArt } from '../shared/art/covers';
import { Icon } from '../shared/art/icons';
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
  spyfall: { minimum: 3, label: 'Spyfall', message: 'รออย่างน้อย 3 คน แล้ว Host ตั้งเวลาและเริ่มรอบ' },
  insider: { minimum: 4, label: 'Insider', message: 'ต้องมี 4 คนขึ้นไป แล้ว Host เลือกจำนวนวนและเริ่มแมตช์' },
  werewolf: { minimum: 3, label: 'Werewolf', message: 'รอผู้เล่นให้ครบ แล้ว Host จัดลำดับ Role' },
} as const;

export function Lobby({ currentPlayerId, onLeave, onStart, onRemove, room }: LobbyProps) {
  const [removeError, setRemoveError] = useState<string | null>(null);
  const isHost = room.hostUid === currentPlayerId;
  const meta = GAME_META[room.gameType];
  const connectedCount = Object.values(room.players).filter((player) => player.connected).length;

  return (
    <main className={`shell lobby-page ground--${room.gameType}`}>
      <header className="page-nav">
        <button className="brand-link" onClick={onLeave} type="button"><Icon name="left" /> Party Board Games</button>
        <span className="status-pill">ออนไลน์ {String(connectedCount)} คน</span>
      </header>

      <div className="lobby-layout">
        <section className="surface lobby-hero">
          <div className="lobby-hero__cover">
            <CoverArt banner gameType={room.gameType} />
            <span className={`lettering wordmark--${room.gameType}`}>{meta.label}</span>
          </div>
          <h1>ห้องพร้อมแล้ว</h1>
          <p>ส่งรหัสนี้ให้เพื่อน แล้วรอทุกคนเข้าห้องก่อนเริ่มเกม</p>
          <RoomCodeDisplay code={room.code} copyLabel="คัดลอกรหัส" />
          <div className="lobby-hint">{meta.message}</div>
          {isHost ? (
            <Button className="lobby-start" onClick={onStart}>ตั้งค่าและเริ่มเกม</Button>
          ) : (
            <div className="waiting-indicator">รอ Host เริ่มเกม<span aria-hidden="true">...</span></div>
          )}
        </section>

        <aside className="surface lobby-players">
          <div className="section-heading">
            <h2>ผู้เล่นในห้อง</h2>
            <strong>{String(Object.keys(room.players).length)}</strong>
          </div>
          <PlayerList
            currentPlayerId={currentPlayerId}
            className="player-list--cast"
            players={room.players}
            seats={meta.minimum}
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
          <p className="privacy-note"><Icon name="lock" /> การ์ดลับจะแสดงเฉพาะบนหน้าจอของเจ้าของ Role</p>
        </aside>
      </div>
    </main>
  );
}
