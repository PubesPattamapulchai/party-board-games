import { Avatar } from '../art/Avatar';
import type { Player, PlayerId } from '../types/room';

export interface PlayerListProps {
  players: Record<PlayerId, Player>;
  currentPlayerId?: PlayerId;
  emptyLabel?: string;
  className?: string;
  /** Adds a remove button to everyone except the Host. */
  onRemove?: (playerId: PlayerId) => void;
  /** Shows empty seats up to this number. */
  seats?: number;
}

export function PlayerList({
  players,
  currentPlayerId,
  emptyLabel = 'ยังไม่มีผู้เล่น',
  className = '',
  onRemove,
  seats = 0,
}: PlayerListProps) {
  const entries = Object.entries(players).sort(
    ([, left], [, right]) => left.joinedAt - right.joinedAt,
  );

  if (entries.length === 0) {
    return <p className={['player-list__empty', className].filter(Boolean).join(' ')}>{emptyLabel}</p>;
  }

  return (
    <ul className={['player-list', className].filter(Boolean).join(' ')}>
      {entries.map(([playerId, player]) => (
        <li className="player-list__item" key={playerId}>
          <Avatar mood={player.alive === false ? 'dead' : 'calm'} seed={playerId} />
          <span
            aria-label={player.connected ? 'ออนไลน์' : 'ออฟไลน์'}
            role="img"
            className={`player-list__presence player-list__presence--${
              player.connected ? 'online' : 'offline'
            }`}
          />
          <span className="player-list__name">
            {player.name}
            {playerId === currentPlayerId ? ' (คุณ)' : ''}
          </span>
          {player.isHost ? <span className="player-list__host">Host</span> : null}
          {player.alive === false ? <span className="player-list__eliminated">ตายแล้ว</span> : null}
          {onRemove && !player.isHost ? (
            <button
              aria-label={`นำ ${player.name} ออก`}
              className="player-list__remove"
              onClick={() => { onRemove(playerId); }}
              type="button"
            >
              นำออก
            </button>
          ) : null}
        </li>
      ))}
      {Array.from({ length: Math.max(0, seats - entries.length) }, (_, index) => (
        <li className="player-list__item player-list__item--empty" key={`seat-${String(index)}`}>
          <span aria-hidden="true">?</span>
          <span className="player-list__name">รอเพื่อน</span>
        </li>
      ))}
    </ul>
  );
}
