import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { displayDate } from '../../lib/format';
import { explorePath } from '../../lib/routes';

interface PastGame {
  id: string; date: string; moves: string[]; initialFen: string;
  user_color: 'white' | 'black'; result: string; elo: number | null; resigned: boolean;
}
interface HistoryPage { games: PastGame[]; total: number; record?: { wins: number; draws: number; losses: number } }

/** Mounted only while the selected opponent's history is open. */
function Games({ id, offset, change }: { id: string; offset: number; change: (offset: number) => void }) {
  const { t } = useTranslation('play');
  const { pathname, search } = useLocation();
  const [page, setPage] = useState<HistoryPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    api<HistoryPage>(`api/played/history?bot=${encodeURIComponent(id)}&offset=${offset}`, undefined, abort.signal)
      .then(data => { if (!abort.signal.aborted) setPage(data); })
      .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [id, offset, attempt]);
  if (failed) return <button type="button" className="text-button" onClick={() => {
    setFailed(false); setAttempt(n => n + 1);
  }}>{t('lobby.retryHistory')}</button>;
  if (!page) return <p role="status">{t('lobby.loadingHistory')}</p>;
  if (!page.total) return <p>{t('lobby.emptyHistory')}</p>;
  const end = offset + page.games.length;
  return <>
    {page.record && <p>{t('rivalry.record', page.record)}</p>}
    {page.games.map(game => (
      <Link key={game.id} to={explorePath({ fen: game.initialFen, moves: game.moves, base: game.moves.length,
        from: pathname + search, flipped: game.user_color === 'black' })}>
        <span>{displayDate(game.date)} · {t(game.user_color === 'white' ? 'game.whitePieces' : 'game.blackPieces')}</span>
        <b>{game.result === '1/2-1/2' ? '½–½' : game.result} ›</b>
      </Link>
    ))}
    {(offset > 0 || end < page.total) && <div>
      <button type="button" disabled={!offset} aria-label={t('lobby.previousGames')} onClick={() => change(Math.max(0, offset - 5))}>‹</button>
      <span>{offset + 1}–{end} / {page.total}</span>
      <button type="button" disabled={end >= page.total} aria-label={t('lobby.olderGames')} onClick={() => change(end)}>›</button>
    </div>}
  </>;
}

export function BotHistory({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation('play');
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  return <details className="bot-more bot-history" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t('lobby.history', { name })}</summary>
    {open && <Games key={offset} id={id} offset={offset} change={setOffset} />}
  </details>;
}
