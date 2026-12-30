// The other recorded matches, as posters on the wall of the foyer. Who won stays covered until you ask or have watched it.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { posterArt, posterPaper } from './posterLooks';
import { showFigure } from '../../data/bots';
import { useWatched, type ShowCard } from '../../lib/arenaShows';
import { arenaShowPath } from '../../lib/routes';

/** The sizes the posters hang in, in turn. */
const SIZES = ['large', 'small', 'medium'] as const;

export function Posters({ shows }: { shows: ShowCard[] }) {
  const { t } = useTranslation('arena');
  const watched = useWatched();
  return (
    <section className="foyer" aria-labelledby="foyer-title">
      <h2 id="foyer-title">{t('shows.more')}</h2>
      <ul>
        {shows.map((show, i) => <Poster key={show.slug} show={show} size={SIZES[i % SIZES.length]} seen={watched.has(show.slug)} />)}
      </ul>
    </section>
  );
}

function Poster({ show, size, seen }: { show: ShowCard; size: string; seen: boolean }) {
  const { t } = useTranslation('arena');
  const [asked, setAsked] = useState(false);
  const [white, black] = show.players;
  const winner = show.result === '1-0' ? white : show.result === '0-1' ? black : null;
  return (
    <li className={`poster ${size}`} data-paper={posterPaper(show.slug)}>
      <Link to={arenaShowPath(show.slug)}>{t(`shows.${show.slug}`)}</Link>
      <img className="poster-art" src={posterArt(show.slug)} alt="" width="512" height="512" loading="lazy" />
      <p className="poster-players">
        <img src={showFigure(white)} alt="" width="360" height="480" loading="lazy" />
        <span>{t('show.versus', { white: white.name, black: black.name })}</span>
        <img src={showFigure(black)} alt="" width="360" height="480" loading="lazy" />
      </p>
      {asked || seen
        ? <p className="poster-stamp" role="status">{winner ? t('shows.won', { name: winner.name }) : t('shows.drawn')}</p>
        : <button type="button" className="poster-ask" aria-label={t('shows.askFor', { title: t(`shows.${show.slug}`) })} onClick={() => setAsked(true)}>{t('shows.ask')}</button>}
    </li>
  );
}
