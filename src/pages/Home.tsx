import { useState } from 'react';
import type { Navigate } from '../App';
import { Button } from '../shared/components';
import type { GameType } from '../shared/types/room';
import { readRoomCodeInput } from '../shared/utils/routes';

interface HomeProps {
  navigate: Navigate;
}

interface GameCard {
  gameType: GameType;
  title: string;
  eyebrow: string;
  description: string;
  players: string;
  icon: string;
}

const GAMES: readonly GameCard[] = [
  {
    gameType: 'spyfall',
    title: 'Spyfall',
    eyebrow: 'FIND THE SPY',
    description: 'ถามให้เนียน จับพิรุธให้ทัน ก่อนสายลับจะรู้สถานที่ลับ',
    players: '3+ คน · 6–12 นาที',
    icon: '🕵️',
  },
  {
    gameType: 'insider',
    title: 'Insider',
    eyebrow: 'HIDDEN KNOWLEDGE',
    description: 'ช่วยกันเดาคำลับ แล้วตามหาคนที่รู้คำตอบมาตั้งแต่ต้น',
    players: '4+ คน · เลือกจำนวนรอบได้',
    icon: '🎭',
  },
  {
    gameType: 'werewolf',
    title: 'Werewolf',
    eyebrow: 'SURVIVE THE NIGHT',
    description: 'หมู่บ้านหลับใหล บทบาทลับตื่นขึ้น และทุกคะแนนอาจเปลี่ยนเกม',
    players: '3+ คน · หลายรอบ',
    icon: '🌙',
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
        <div className="hero__mark" aria-hidden="true">✦</div>
        <span className="eyebrow">PLAY TOGETHER</span>
        <h1>Party Board Games</h1>
        <p>สามเกม Social Deduction ในเว็บเดียว เปิดห้อง ส่งรหัสให้เพื่อน แล้วเริ่มเล่นบนมือถือได้เลย</p>
      </header>

      <form
        className="surface join-by-code"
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
            <span className="game-card__icon" aria-hidden="true">{game.icon}</span>
            <span className="game-card__eyebrow">{game.eyebrow}</span>
            <strong>{game.title}</strong>
            <span className="game-card__description">{game.description}</span>
            <span className="game-card__meta">{game.players}</span>
            <span className="game-card__action">สร้างห้อง <span aria-hidden="true">→</span></span>
          </button>
        ))}
      </section>

      <footer className="home-footer">Realtime rooms · Private role cards · Mobile first</footer>
    </main>
  );
}
