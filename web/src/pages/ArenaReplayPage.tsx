// /arena/:match/:game — watch one game of an Arena match again, move by move.
import '../styles/_arena.scss';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BoardWorkspace } from '../components/BoardWorkspace';
import { arenaFigure } from '../data/bots';
import { api } from '../lib/api';
import { START_FEN } from '../lib/format';
import { arenaOwnPath } from '../lib/routes';
import type { ArenaMatch, ArenaStatus, Move } from '../types';

/** A saved match, or the one being played now, which is only saved when it ends. */
async function loadMatch(id: string, signal: AbortSignal): Promise<ArenaMatch> {
  const { match } = await api<ArenaStatus>('api/arena', undefined, signal);
  return match?.id === id ? match : api<ArenaMatch>(`api/arena/matches/${encodeURIComponent(id)}`, undefined, signal);
}

export function ArenaReplayPage() {
  const { match: id = '', game: number = '' } = useParams();
  const { t } = useTranslation('arena');
  const [replay, setReplay] = useState<{ match: ArenaMatch; number: number; moves: Move[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const back = arenaOwnPath(id);

  useEffect(() => {
    const controller = new AbortController();
    setReplay(null);
    setFailed(false);
    setCursor(0);
    void (async () => {
      const match = await loadMatch(id, controller.signal);
      const moves = match.games.find(row => row.number === Number(number))?.moves;
      if (!moves?.length) throw new Error('No such game');
      const line = await api<{ moves: Move[] }>('api/line', { initialFen: START_FEN, moves }, controller.signal);
      if (!controller.signal.aborted) setReplay({ match, number: Number(number), moves: line.moves });
    })().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [id, number]);

  if (failed) return <div className="page-empty"><h2>{t('replay.unavailable')}</h2><Link className="button" to={back}>{t('replay.back')}</Link></div>;
  const game = replay?.match.games.find(row => row.number === replay.number);
  if (!replay || !game) return <p className="page-status" role="status">{t('replay.loading')}</p>;

  const white = replay.match.players[game.white], black = replay.match.players[1 - game.white];
  return (
    <BoardWorkspace mode="replay" initialFen={START_FEN} moves={replay.moves} cursor={cursor}
      onGo={ply => setCursor(Math.max(0, Math.min(replay.moves.length, ply)))} flipped={flipped} onFlip={() => setFlipped(!flipped)}
      players={{
        white: { name: white.name, detail: t('games.white'), avatar: arenaFigure(white) },
        black: { name: black.name, detail: t('games.black'), avatar: arenaFigure(black) },
      }}
      movable={false} autoplay resultText={game.result}
      headerActions={<Link className="button" to={back}>{t('replay.back')}</Link>}
      phoneHead={{ title: `${white.name} – ${black.name}`, sub: game.result, back }} />
  );
}
