import { lazy, Suspense, useEffect, useState } from 'react';
import type { Navigate } from '../App';
import { firebaseAuth } from '../lib/firebase';
import { Icon } from '../shared/art/icons';
import { Button } from '../shared/components';
import { useRoom } from '../shared/hooks/useRoom';
import { joinRoom, leaveRoom, removePlayer, trackPresence } from '../shared/services/roomService';
import { isInsiderRoom, isSpyfallRoom, isWerewolfRoom, type GameRoom, type PlayerId } from '../shared/types/room';
import { Lobby } from './Lobby';
import { RemovedNotice } from './RemovedNotice';

const SpyfallGame = lazy(async () => {
  const game = await import('../games/spyfall');
  return { default: game.SpyfallGame };
});
const InsiderGame = lazy(async () => {
  const game = await import('../games/insider');
  return { default: game.InsiderGame };
});
const WerewolfGame = lazy(async () => {
  const game = await import('../games/werewolf');
  return { default: game.WerewolfGame };
});

interface RoomProps {
  navigate: Navigate;
  roomCode: string;
}

interface GameViewProps {
  currentPlayerId: PlayerId;
  room: GameRoom;
}

const GAME_COMPONENTS = {
  spyfall: SpyfallGame,
  insider: InsiderGame,
  werewolf: WerewolfGame,
} as const;

function DynamicGame({ currentPlayerId, room }: GameViewProps) {
  const Game = GAME_COMPONENTS[room.gameType];

  if (isSpyfallRoom(room) && Game === SpyfallGame) {
    return <Game currentPlayerId={currentPlayerId} room={room} />;
  }
  if (isInsiderRoom(room) && Game === InsiderGame) {
    return <Game currentPlayerId={currentPlayerId} room={room} />;
  }
  if (isWerewolfRoom(room) && Game === WerewolfGame) {
    return <Game currentPlayerId={currentPlayerId} room={room} />;
  }
  throw new Error(`Unsupported game type: ${room.gameType}`);
}

function roomSessionKey(roomCode: string): string {
  return `party-room:${roomCode}`;
}

export function Room({ navigate, roomCode }: RoomProps) {
  const normalizedCode = roomCode.trim().toUpperCase();
  const [playerName, setPlayerName] = useState(() => window.localStorage.getItem('party-player-name') ?? '');
  const [ready, setReady] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<Error | null>(null);
  const [showGameSetup, setShowGameSetup] = useState(false);
  const hasRoomSession = window.sessionStorage.getItem(roomSessionKey(normalizedCode)) === 'joined';
  const { room, loading, error } = useRoom(ready ? normalizedCode : null);
  const currentPlayerId = firebaseAuth.currentUser?.uid;
  const wasRemoved = Boolean(room && currentPlayerId && !room.players[currentPlayerId]);

  useEffect(() => {
    if (!wasRemoved) return;
    window.sessionStorage.removeItem(roomSessionKey(normalizedCode));
  }, [normalizedCode, wasRemoved]);

  useEffect(
    () => (ready && !wasRemoved ? trackPresence(normalizedCode) : undefined),
    [normalizedCode, ready, wasRemoved],
  );

  useEffect(() => {
    if (!hasRoomSession || !playerName.trim()) return;
    let active = true;
    void joinRoom(normalizedCode, playerName).then(() => {
      if (active) setReady(true);
    }).catch((resumeError: unknown) => {
      if (active) {
        window.sessionStorage.removeItem(roomSessionKey(normalizedCode));
        setJoinError(resumeError instanceof Error ? resumeError : new Error('กลับเข้าห้องไม่สำเร็จ'));
      }
    });
    return () => { active = false; };
  }, [hasRoomSession, normalizedCode, playerName]);

  const handleJoin = async (): Promise<void> => {
    const normalizedName = playerName.trim();
    if (!normalizedName) {
      setJoinError(new Error('กรุณาใส่ชื่อผู้เล่น'));
      return;
    }
    setJoining(true);
    setJoinError(null);
    try {
      await joinRoom(normalizedCode, normalizedName);
      window.localStorage.setItem('party-player-name', normalizedName);
      window.sessionStorage.setItem(roomSessionKey(normalizedCode), 'joined');
      setReady(true);
    } catch (errorValue: unknown) {
      setJoinError(errorValue instanceof Error ? errorValue : new Error('เข้าห้องไม่สำเร็จ'));
    } finally {
      setJoining(false);
    }
  };

  if (!ready) {
    return (
      <main className="shell shell--centered join-page">
        <section className="surface join-card">
          <button className="text-link" onClick={() => { navigate('/'); }} type="button"><Icon name="left" /> หน้าแรก</button>
          <h1>เข้าห้อง {normalizedCode}</h1>
          <p>ใส่ชื่อของคุณเพื่อเข้าร่วมเกม</p>
          <label className="field-label">ชื่อผู้เล่น
            <input
              autoComplete="nickname"
              autoFocus
              maxLength={40}
              onChange={(event) => { setPlayerName(event.currentTarget.value); }}
              onKeyDown={(event) => { if (event.key === 'Enter') void handleJoin(); }}
              placeholder="ชื่อที่เพื่อนจำได้"
              value={playerName}
            />
          </label>
          {joinError ? <div className="form-error" role="alert">{joinError.message}</div> : null}
          <Button disabled={!playerName.trim()} loading={joining} onClick={() => { void handleJoin(); }}>เข้าห้อง</Button>
        </section>
      </main>
    );
  }

  if (loading || !currentPlayerId) {
    return <main className="shell shell--centered"><div className="route-loader"><span />กำลังเชื่อมต่อห้อง…</div></main>;
  }

  if (error || !room) {
    return (
      <main className="shell shell--centered">
        <section className="surface empty-state">
          <h1>เปิดห้องไม่สำเร็จ</h1>
          <p>{error?.message ?? 'ไม่พบห้องนี้ หรือห้องถูกปิดแล้ว'}</p>
          <Button onClick={() => { window.sessionStorage.removeItem(roomSessionKey(normalizedCode)); setReady(false); }}>ลองเข้าห้องอีกครั้ง</Button>
          <Button onClick={() => { navigate('/'); }} variant="ghost">กลับหน้าแรก</Button>
        </section>
      </main>
    );
  }

  if (wasRemoved) {
    return <RemovedNotice onHome={() => { navigate('/'); }} onRejoin={() => { setReady(false); }} />;
  }

  const inLobby = room.state.status === 'lobby';
  // A Host who refreshed during a game still returns to the setup screen for the next one.
  if (!inLobby && !showGameSetup && room.hostUid === currentPlayerId) setShowGameSetup(true);
  if (inLobby && !showGameSetup) {
    return (
      <Lobby
        currentPlayerId={currentPlayerId}
        onLeave={() => {
          window.sessionStorage.removeItem(roomSessionKey(normalizedCode));
          navigate('/');
          void leaveRoom(normalizedCode).catch(() => undefined);
        }}
        onRemove={(playerId) => removePlayer(normalizedCode, playerId)}
        onStart={() => { setShowGameSetup(true); }}
        room={room}
      />
    );
  }

  return (
    <Suspense fallback={<main className="shell shell--centered"><div className="route-loader"><span />กำลังเปิดเกม…</div></main>}>
      <DynamicGame currentPlayerId={currentPlayerId} room={room} />
    </Suspense>
  );
}
