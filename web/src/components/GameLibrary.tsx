import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { gamePath } from '../lib/routes';
import { botById } from '../data/bots';
import { countResults, FIRST_PAGE, gamesPage, resultOf, type GameFilter, type GameResult } from '../lib/gameLibrary';
import { useGameData } from '../state/AppData';
import { LibraryTools } from './LibraryTools';
import type { GameSummary } from '../types';
import { Glyph } from './Glyph';

const MORE = 12;
const EMPTY: GameSummary[] = [];

interface Results {
  source: GameSummary[];
  query: string;
  filter: GameFilter;
  bot: string;
  counts?: Record<GameResult, number>;
  rows: GameSummary[];
  matched?: number;
  failed?: boolean;
}

/** Searchable list of archived games. The address holds the filters, so any screen can link to a filtered list. */
export function GameLibrary({ activeId }: { activeId?: string }) {
  const { t } = useTranslation('games');
  const { games, archive, gamesError, reloadGames } = useGameData();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const bot = params.get('bot') ?? '';
  const result = params.get('result');
  const filter: GameFilter = result === 'win' || result === 'loss' || result === 'draw' ? result : 'all';
  const limit = Number(location.state?.limit) || FIRST_PAGE;
  const update = (q: string, outcome: GameFilter, count = FIRST_PAGE) => {
    const next = new URLSearchParams();
    if (bot) next.set('bot', bot);
    if (q) next.set('q', q);
    if (outcome !== 'all') next.set('result', outcome);
    setParams(next, { replace: true, preventScrollReset: true, state: { limit: count } });
  };
  const [results, setResults] = useState<Results | null>(null);
  const query = search.trim().toLowerCase();
  const complete = games.length >= archive.total;
  const current = results?.source === games && results.query === query && results.filter === filter && results.bot === bot ? results : null;
  const botGames = complete && bot ? games.filter(g => g.bot_id === bot) : games;
  const rows = complete
    ? botGames.filter(g => (g.opponent ?? '').toLowerCase().includes(query) && (filter === 'all' || resultOf(g) === filter))
    : current?.rows ?? (bot || query || filter !== 'all' ? EMPTY : games);
  const matched = complete ? rows.length : current?.matched ??
    (bot || query ? undefined : filter === 'all' ? archive.total : archive.counts[filter]);
  // The record stays up while another result is being fetched.
  const counts = !bot ? undefined : complete ? countResults(botGames) : results?.source === games && results.bot === bot ? results.counts : undefined;
  const botName = bot && (botById(bot)?.name ?? rows[0]?.opponent ?? bot);
  const loading = !complete && !current?.failed && !gamesError &&
    (matched === undefined || rows.length < Math.min(limit, matched));

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    const { signal } = controller;
    const pageRequest = { offset: rows.length, limit: Math.min(MORE, limit - rows.length), q: query, result: filter, ...(bot ? { bot } : {}) };
    const timer = setTimeout(async () => {
      try {
        const data = await gamesPage(pageRequest, signal);
        if (signal.aborted) return;
        if (data.revision !== archive.revision) {
          // An import shifted the offsets. Refresh the snapshot before appending any rows.
          setParams(params, { replace: true, state: { limit: FIRST_PAGE } });
          await reloadGames();
          return;
        }
        if (data.matched == null || (!data.games.length && rows.length < data.matched)) throw new Error();
        setResults({ source: games, query, filter, bot, counts: data.counts, rows: [...rows, ...data.games], matched: data.matched });
      } catch {
        if (!signal.aborted) setResults({ source: games, query, filter, bot, counts, rows, matched, failed: true });
      }
    }, query && !rows.length ? 180 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- counts is only carried over
  }, [loading, query, filter, bot, rows, limit, archive.revision, games, matched, reloadGames, params, setParams]);

  useEffect(() => {
    if (!loading && location.state?.card != null) {
      document.getElementById('archive-' + location.state.card)?.scrollIntoView?.({ block: 'center' });
    }
  }, [loading, location.state]);

  return (
    <section className="library-section" aria-label={t('library.label')}>
      <div className="library-heading">
        <h2>{bot ? t('library.botTitle', { name: botName }) : <>{t('library.title')} <span id="game-count">{archive.total}</span></>}</h2>
        {!bot && <label className="search"><span><Glyph name="search" /></span><input id="search" placeholder={t('library.searchPlaceholder')} aria-label={t('library.searchLabel')}
          value={search} onChange={e => update(e.target.value, filter)} /></label>}
      </div>
      {bot ? <p className="library-bot">
        {counts && <span>{t('library.record', counts)}</span>}
        <Link className="text-button" to="/games">{t('library.everyone')}</Link>
      </p> : <LibraryTools />}
      <div className="library-filters">
        {(['all', 'win', 'loss', 'draw'] as GameFilter[]).map(key => (
          <button key={key} type="button" className={filter === key ? 'active' : ''} aria-pressed={filter === key}
            onClick={() => update(search, key)}>{t(`library.filters.${key}`)}</button>
        ))}
        <span id="library-summary" aria-live="polite">{matched !== undefined && t('library.summary', { count: matched })}</span>
      </div>
      {gamesError
        ? <p className="empty-moves">{t('library.loadError')} <button type="button" className="text-button" onClick={reloadGames}>{t('library.retry')}</button></p>
        : (
          <div id="game-cards" className="game-cards" aria-busy={loading}>
            {rows.length ? rows.slice(0, limit).map(g => {
              const result = g.user_result === 1 ? 'win' : g.user_result === 0 ? 'loss' : 'draw';
              return (
                <Link key={g.id} id={'archive-' + g.id} to={gamePath(g.id)}
                  state={{ returnTo: '/games' + location.search, library: { limit, card: g.id } }} className={`game-card${String(activeId) === String(g.id) ? ' active' : ''}`}
                  aria-label={t('library.cardLabel', { opponent: g.opponent, date: g.date })}>
                  <div className="card-top">
                    <span className={`result-badge ${result}`}>{t(`library.results.${result}`)}</span>
                    <span>{(g.date || t('library.undated')).replaceAll('.', ' / ')}</span>
                  </div>
                  <h3><span>{t('library.vs')}</span> {g.opponent}</h3>
                  <div className="card-bottom"><span>{g.user_color === 'white' ? t('library.asWhite') : t('library.asBlack')} · {t('library.moves', { count: Math.ceil((g.plies || 0) / 2) })}</span></div>
                </Link>
              );
            }) : matched === 0 && <p className="empty-moves">{t(bot && !query && filter === 'all' ? 'library.noBotGames' : 'library.noMatch')}</p>}
          </div>
        )}
      {loading && <p className="empty-moves" role="status">{t('index.loading')}</p>}
      {!gamesError && current?.failed && <p className="empty-moves" role="alert">{t('library.loadError')}{' '}
        <button type="button" className="text-button" onClick={() => setResults({ ...current, failed: false })}>{t('library.retry')}</button>
      </p>}
      {!gamesError && !loading && !current?.failed && matched !== undefined && matched > limit &&
        <button id="load-more" type="button" className="text-button" onClick={() => update(search, filter, limit + MORE)}>{t('library.showMore')}</button>}
    </section>
  );
}
