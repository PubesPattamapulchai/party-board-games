import { useState } from 'react';
import type { Navigate } from '../App';
import { CoverArt } from '../shared/art/covers';
import { Button } from '../shared/components';
import type { GameType } from '../shared/types/room';
import { readRoomCodeInput } from '../shared/utils/routes';

interface HomeProps {
  navigate: Navigate;
}

interface GameCard {
  gameType: GameType;
  title: string;
  description: string;
  players: string;
  line?: string;
}

const GAMES: readonly GameCard[] = [
  {
    gameType: 'spyfall',
    title: 'Spyfall',
    description: 'ถามให้เนียน จับพิรุธให้ทัน ก่อนสายลับจะรู้สถานที่ลับ',
    players: '3+ คน · 6–12 นาที',
  },
  {
    gameType: 'insider',
    title: 'Insider',
    description: 'ช่วยกันเดาคำลับ แล้วตามหาคนที่รู้คำตอบมาตั้งแต่ต้น',
    players: '4+ คน · เลือกจำนวนรอบได้',
  },
  {
    gameType: 'werewolf',
    title: 'Werewolf',
    description: 'หมู่บ้านหลับใหล บทบาทลับตื่นขึ้น และทุกคะแนนอาจเปลี่ยนเกม',
    players: '3+ คน · หลายรอบ',
    line: 'คืนนี้… มีคนไม่ตื่น',
  },
];

export function Home({ navigate }: HomeProps) {
  const [codeText, setCodeText] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const joinRoom = (): void => {
    const result = readRoomCodeInput(codeText);
    if ('error' in result) {
      setCodeError(result.error);
      return;
    }
    navigate(`/room/${result.code}`);
  };

  return (
    <main className="shell home-page">
      <header className="hero">
        <h1 className="lettering">Party Board <span>Games</span></h1>
        <p>เปิดห้อง ส่งรหัสให้เพื่อน แล้วเริ่มเล่นบนมือถือได้เลย</p>
      </header>

      <form
        className="balloon join-by-code"
        onSubmit={(event) => {
          event.preventDefault();
          joinRoom();
        }}
      >
        <label className="field-label">รหัสห้อง
          <input
            autoCapitalize="characters"
            autoComplete="off"
            enterKeyHint="go"
            onChange={(event) => {
              setCodeText(event.currentTarget.value);
              setCodeError(null);
            }}
            placeholder="เช่น AB2C"
            spellCheck={false}
            value={codeText}
          />
        </label>
        <Button type="submit">เข้าห้อง</Button>
        {codeError ? <div className="form-error" role="alert">{codeError}</div> : null}
      </form>

      <section aria-label="เลือกเกม" className="game-grid">
        {GAMES.map((game) => (
          <button
            className={`game-card game-card--${game.gameType}`}
            key={game.gameType}
            onClick={() => { navigate(`/create?game=${game.gameType}`); }}
            type="button"
          >
            <CoverArt gameType={game.gameType} />
            <strong className={`lettering wordmark--${game.gameType}`}>{game.title}</strong>
            {game.line ? <span aria-hidden="true" className="balloon game-card__line">{game.line}</span> : null}
            <span className="game-card__caption">
              <span className="game-card__description">{game.description}</span>
              <span className="game-card__meta">{game.players}</span>
            </span>
            <span className="game-card__action">สร้างห้อง</span>
          </button>
        ))}
      </section>

    </main>
  );
}
