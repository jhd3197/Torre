// /arena — recorded matches between language models and engines, played on a stage as if they were happening now.
// /arena/watch/<slug> is one of them. Your own matches are at /arena/own (ArenaOwnPage).
import '../styles/_arena-show.scss';
import { useEffect, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { HowMade } from '../components/arena/HowMade';
import { Posters } from '../components/arena/Posters';
import { EmptyStage, ShowStage } from '../components/arena/Show';
import { legendFigure } from '../data/legends';
import { api } from '../lib/api';
import { loadShow, SHOWS, useWatched, type Show } from '../lib/arenaShows';
import { arenaOwnPath } from '../lib/routes';
import type { ArenaPlayer, ArenaStatus } from '../types';

export function ArenaPage() {
  const { t } = useTranslation('arena');
  const { slug } = useParams();
  const [params] = useSearchParams();
  const watched = useWatched();
  const card = slug ? SHOWS.find(show => show.slug === slug) : SHOWS[0];
  const name = card?.slug;
  const [show, setShow] = useState<Show | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const running = useRunningMatch();

  useEffect(() => {
    if (!name) return;
    let left = false;
    setFailed(false);
    loadShow(name).then(found => { if (!left) setShow(found); }, () => { if (!left) setFailed(true); });
    window.scrollTo?.({ top: 0 });
    return () => { left = true; };
  }, [name, attempt]);

  // Matches used to be opened here, and old links still are.
  const old = params.get('match');
  if (old) return <Navigate to={arenaOwnPath(old)} replace />;
  if (!card) return <Navigate to="/arena" replace />;

  const others = SHOWS.filter(other => other !== card);
  const after = SHOWS.indexOf(card) + 1;
  const rest = [...SHOWS.slice(after), ...SHOWS.slice(0, after - 1)];
  const next = rest.find(other => !watched.has(other.slug)) ?? rest[0];
  const ready = show?.slug === card.slug ? show : null;
  return (
    <div className="arena-watch">
      <h1 className="sr-only">{t('title')}</h1>
      {running && (
        <p className="arena-running">
          <span>{t('own.running', { first: running[0].name, second: running[1].name })}</span>
          <Link className="button" to={arenaOwnPath()}>{t('own.watch')}</Link>
        </p>
      )}
      {ready ? <ShowStage key={card.slug} show={ready} title={t(`shows.${card.slug}`)} next={next} />
        : <EmptyStage title={t(`shows.${card.slug}`)} failed={failed} onRetry={() => setAttempt(n => n + 1)} />}
      {ready && <HowMade show={ready} />}
      <Posters shows={others} />
      <OwnMatch />
    </div>
  );
}

/** Both players of your own match while it is being played, or null. */
function useRunningMatch(): [ArenaPlayer, ArenaPlayer] | null {
  const [players, setPlayers] = useState<[ArenaPlayer, ArenaPlayer] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    api<ArenaStatus>('api/arena', undefined, controller.signal)
      .then(status => { if (status.running && status.match) setPlayers(status.match.players); }, () => { /* the page works without it */ });
    return () => controller.abort();
  }, []);
  return players;
}

/** The way to a match of your own: two players of your choice, and you watch. */
function OwnMatch() {
  const { t } = useTranslation('arena');
  return (
    <section className="own-door" aria-labelledby="own-door-title">
      <img src={legendFigure('Tal')} alt="" width="360" height="480" loading="lazy" />
      <div>
        <h2 id="own-door-title">{t('own.title')}</h2>
        <Link className="button primary" to={arenaOwnPath()}>{t('own.open')}</Link>
      </div>
      <img src={legendFigure('Kasparov')} alt="" width="360" height="480" loading="lazy" />
    </section>
  );
}
