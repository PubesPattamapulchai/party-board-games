import type { Player, PlayerId } from '../types/room';

export interface PlayerListProps {
  players: Record<PlayerId, Player>;
  currentPlayerId?: PlayerId;
  emptyLabel?: string;
  className?: string;
}

export function PlayerList({
  players,
  currentPlayerId,
  emptyLabel = 'Waiting for players…',
  className = '',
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
          <span
            aria-label={player.connected ? 'Online' : 'Offline'}
            className={`player-list__presence player-list__presence--${
              player.connected ? 'online' : 'offline'
            }`}
          />
          <span className="player-list__name">
            {player.name}
            {playerId === currentPlayerId ? ' (you)' : ''}
          </span>
          {player.isHost ? <span className="player-list__host">Host</span> : null}
          {player.alive === false ? <span className="player-list__eliminated">Eliminated</span> : null}
        </li>
      ))}
    </ul>
  );
}
