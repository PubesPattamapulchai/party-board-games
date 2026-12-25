import { useMemo, useState } from 'react';
import type { Navigate } from '../App';
import { CoverArt } from '../shared/art/covers';
import { Icon } from '../shared/art/icons';
import { Button } from '../shared/components';
import { createRoom } from '../shared/services/roomService';
import type { GameType } from '../shared/types/room';

interface CreateRoomPageProps {
  navigate: Navigate;
  search: string;
}

const GAME_LABELS: Readonly<Record<GameType, string>> = {
  spyfall: 'Spyfall',
  insider: 'Insider',
  werewolf: 'Werewolf',
};

function parseGameType(search: string): GameType | null {
  const value = new URLSearchParams(search).get('game');
  return value === 'spyfall' || value === 'insider' || value === 'werewolf' ? value : null;
}

function createOptions(gameType: GameType, hostName: string) {
  switch (gameType) {
    case 'spyfall': return { gameType, hostName } as const;
    case 'insider': return { gameType, hostName } as const;
    case 'werewolf': return { gameType, hostName } as const;
  }
}

export function CreateRoomPage({ navigate, search }: CreateRoomPageProps) {
  const gameType = useMemo(() => parseGameType(search), [search]);
  const [hostName, setHostName] = useState(() => window.localStorage.getItem('party-player-name') ?? '');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  if (!gameType) {
    return (
      <main className="shell shell--centered">
        <section className="surface empty-state">
          <h1>เลือกเกมก่อนสร้างห้อง</h1>
          <Button onClick={() => { navigate('/'); }}>เลือกเกม</Button>
        </section>
      </main>
    );
  }

  const game = GAME_LABELS[gameType];
  const handleCreate = async (): Promise<void> => {
    const normalizedName = hostName.trim();
    if (!normalizedName) {
      setError(new Error('กรุณาใส่ชื่อผู้เล่น'));
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const room = await createRoom(createOptions(gameType, normalizedName));
      window.localStorage.setItem('party-player-name', normalizedName);
      window.sessionStorage.setItem(`party-room:${room.code}`, 'joined');
      navigate(`/room/${room.code}`, { replace: true });
    } catch (createError: unknown) {
      setError(createError instanceof Error ? createError : new Error('สร้างห้องไม่สำเร็จ'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <main className={`shell shell--centered create-page ground--${gameType}`}>
      <section className="surface create-card">
        <div className="create-card__cover">
          <CoverArt banner gameType={gameType} />
          <span aria-hidden="true" className={`lettering wordmark--${gameType}`}>{game}</span>
        </div>
        <button className="text-link" onClick={() => { navigate('/'); }} type="button">
          <Icon name="left" /> เลือกเกมอื่น
        </button>
        <h1>สร้างห้อง {game}</h1>
        <p>ใส่ชื่อที่เพื่อนจะเห็นในห้อง รหัสห้องจะถูกสร้างให้อัตโนมัติ</p>
        <label className="field-label">
          ชื่อผู้เล่น
          <input
            autoComplete="nickname"
            autoFocus
            maxLength={40}
            onChange={(event) => { setHostName(event.currentTarget.value); }}
            onKeyDown={(event) => { if (event.key === 'Enter') void handleCreate(); }}
            placeholder="เช่น Ploy"
            value={hostName}
          />
        </label>
        {error ? <div className="form-error" role="alert">{error.message}</div> : null}
        <Button disabled={!hostName.trim()} loading={creating} onClick={() => { void handleCreate(); }}>
          สร้างห้อง
        </Button>
      </section>
    </main>
  );
}
