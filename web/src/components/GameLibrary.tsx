// /games: your games as a diary, newest first. On a computer it is an open book whose pages turn; on a phone one page
// that grows downwards. The address holds the filters and the page, so other screens can link to a filtered diary.
import { Fragment, useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { botById } from '../data/bots';
import type { GameFilter } from '../lib/gameLibrary';
import { motionReduced } from '../lib/settings';
import { useGameData } from '../state/AppData';
import type { GameSummary } from '../types';
import { Entry } from './diary/Entry';
import { useDiary } from './diary/useDiary';
import { dayTitle } from './diary/words';
import { Glyph } from './Glyph';
import { LibraryTools } from './LibraryTools';
import { OpponentFace } from './OpponentFace';
import { Mascot } from './Reward';
import { useMedia } from './rail/useRail';
import '../styles/_diary.scss';

const FIRST = 7, NEXT = 8; // games on the first two pages, where the newest takes the room of two, and on later ones
const LEFT = 3; // how many of the first ones stand on the left page
const until = (page: number) => FIRST + NEXT * page;
const FILTERS: GameFilter[] = ['all', 'win', 'loss', 'draw'];

/** The games of one page under their days. */
function Games({ games, lead = false }: { games: GameSummary[]; lead?: boolean }) {
  return games.map((game, i) => (
    <Fragment key={game.id}>
      {(!i || games[i - 1].date !== game.date) && <h2 className="diary-day">{dayTitle(game.date)}</h2>}
      <Entry game={game} lead={lead && !i} />
    </Fragment>
  ));
}

export function GameLibrary() {
  const { t } = useTranslation('games');
  const { archive } = useGameData();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const single = useMedia('(max-width: 920px)');
  const q = params.get('q') ?? '', bot = params.get('bot') ?? '', asked = params.get('result');
  const filter = FILTERS.find(name => name === asked) ?? 'all';
  const page = Math.max(0, Math.floor(Number(params.get('page')) || 0));
  const diary = useDiary({ q: q.trim(), result: filter, bot }, until(page));
  const { rows, matched, loading, failed } = diary;
  const counts = bot ? diary.counts : archive.counts, total = counts && counts.win + counts.loss + counts.draw;

  const go = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    if (!('page' in change)) next.delete('page');
    for (const [key, value] of Object.entries(change)) if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  // A page turns once its games are here. When they did not come, the games before them stay.
  const [open, setOpen] = useState(page), [turning, setTurning] = useState<'on' | 'back' | null>(null);
  useEffect(() => {
    if (loading || failed || diary.stale || page === open) return;
    if (!single && !motionReduced()) setTurning(page > open ? 'on' : 'back');
    setOpen(page);
  }, [loading, failed, diary.stale, page, open, single]);
  const from = single || !open ? 0 : until(open - 1), shown = rows.slice(from, until(open));
  const left = single ? shown : shown.slice(0, open ? NEXT / 2 : LEFT), right = single ? [] : shown.slice(left.length);
  const older = matched !== undefined && matched > until(page);

  // The button that turned the page may be gone with it: the keyboard goes on from the other one, or from the first new game.
  const book = useRef<HTMLDivElement>(null), turned = useRef<'on' | 'back' | null>(null);
  useEffect(() => {
    const way = turned.current, find = (selector: string) => book.current?.querySelectorAll<HTMLElement>(selector);
    if (!way) return;
    turned.current = null;
    (find(`.page-turn.is-${way}`)?.[0] ?? find('.page-turn')?.[0] ?? find('.diary-entry')?.[until(open - 1)])?.focus({ preventScroll: true });
  }, [open]);
  const turn = (way: 'on' | 'back') => {
    turned.current = way;
    const next = way === 'on' ? page + 1 : page - 1;
    go({ page: next > 0 ? String(next) : null });
  };

  // Back from a review: the game stands where it stood.
  const card = location.state?.card, seen = useRef(false);
  useEffect(() => {
    if (card == null || seen.current || !shown.length) return;
    seen.current = true;
    document.getElementById(`archive-${card}`)?.scrollIntoView?.({ block: 'center' });
  }, [card, shown.length]);

  const name = bot && (botById(bot)?.name ?? rows[0]?.opponent ?? bot);
  const nothing = !loading && !failed && matched === 0;
  return (
    <section className="coach-hub diary" aria-label={bot ? t('library.botTitle', { name }) : t('library.label')}>
      <LibraryTools />
      <div className="diary-tabs">
        {FILTERS.filter(key => key === 'all' || counts?.[key] || filter === key).map(key => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => go({ result: key === 'all' ? null : key })}>
            {t(`diary.filters.${key}`)}{' '}{counts && <span>{key === 'all' ? total : counts[key]}</span>}
          </button>
        ))}
        {bot ? <button type="button" className="diary-bot" onClick={() => go({ bot: null })} aria-label={t('diary.everyone', { name })}>
          <OpponentFace bot={bot} name={name} size={30} />{name}<Glyph name="cross" />
        </button> : <label className="diary-search"><Glyph name="search" />
          <input id="search" type="search" placeholder={t('library.searchPlaceholder')} aria-label={t('library.searchLabel')} value={q} onChange={e => go({ q: e.target.value })} />
        </label>}
      </div>
      <div ref={book} className={`book${single ? ' is-single' : ''}`} aria-busy={loading}>
        <div className="book-page">
          {left.length > 0 && <Games games={left} lead={!open} />}
          {!left.length && (failed || nothing || loading) && (
            <div className="diary-notice" role={failed ? 'alert' : 'status'}>
              <Mascot pose={failed ? 'confused' : nothing ? 'shrug' : 'magnify'} size={150} />
              <p>{failed ? t('library.loadError') : nothing ? bot && filter === 'all' ? t('library.noBotGames') : t('library.noMatch') : t('index.loading')}</p>
              {failed ? <button type="button" className="button primary" onClick={diary.retry}>{t('library.retry')}</button>
                : nothing && (q || filter !== 'all') && <button type="button" className="button" onClick={() => go({ q: null, result: null })}>{t('diary.showAll')}</button>}
            </div>
          )}
          {left.length > 0 && failed && <p className="diary-more" role="alert">{t('library.loadError')} <button type="button" className="button" onClick={diary.retry}>{t('library.retry')}</button></p>}
          {single && !failed && older && <p className="diary-more"><button type="button" className="button" disabled={loading} onClick={() => turn('on')}>{t('diary.older')}</button></p>}
        </div>
        {!single && (
          <div className="book-page">
            {right.length > 0 && <Games games={right} />}
            {!right.length && !open && left.length > 0 && !older && !q && filter === 'all' && (
              <div className="diary-notice"><Mascot pose="playing" size={150} /><p>{t('diary.nextGame')}</p></div>
            )}
            {open > 0 && <button type="button" className="page-turn is-back" aria-label={t('diary.newer')} disabled={loading} onClick={() => turn('back')}><Glyph name="left" /></button>}
            {older && <button type="button" className="page-turn is-on" aria-label={t('diary.older')} disabled={loading} onClick={() => turn('on')}><Glyph name="right" /></button>}
          </div>
        )}
        {turning && <span className={`book-leaf is-${turning}`} aria-hidden="true" onAnimationEnd={() => setTurning(null)} />}
      </div>
    </section>
  );
}
