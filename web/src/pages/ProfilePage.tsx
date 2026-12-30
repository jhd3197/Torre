// /profile: you, the way the others meet you. Your figure in its frame in front of your picture, your numbers, whoever
// sat opposite in the last games, the two who stand out and the awards to be proud of.
import '../styles/_profile.scss';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { PlayerIdentity } from '../components/PlayerIdentity';
import { Challenger } from '../components/profile/Challenger';
import { LastGames } from '../components/profile/LastGames';
import { Level, Numbers } from '../components/profile/Numbers';
import { Wall } from '../components/profile/Wall';
import { botPicture } from '../data/bots';
import { botCollections } from '../data/collections';
import { useHostedAccount } from '../hooks/useHostedAccount';
import { useProfile } from '../hooks/useProfile';
import { api } from '../lib/api';
import type { Award } from '../lib/awards';
import { loadEvents } from '../lib/events';
import { settingsPath } from '../lib/routes';
import { useGameData, useInsights } from '../state/AppData';
import type { PuzzleCatalog } from '../types';

/** What the page can do without: undefined until the answer comes, null when it does not. */
function useExtra<T>(url: string) {
  const [data, setData] = useState<T | null>();
  useEffect(() => {
    let live = true;
    api<T>(url).then(answer => { if (live) setData(answer); }, () => { if (live) setData(null); });
    return () => { live = false; };
  }, [url]);
  return data;
}

export function ProfilePage() {
  const { t } = useTranslation('profile');
  const [params] = useSearchParams();
  const account = useHostedAccount();
  const profile = useProfile();
  const { archive, gamesLoaded, gamesError, reloadGames } = useGameData();
  const { insights } = useInsights();
  const puzzles = useExtra<PuzzleCatalog>('api/puzzles');
  const awards = useExtra<{ awards: Award[] }>('api/achievements');
  useEffect(() => { document.body.dataset.page = 'profile'; }, []);

  // The name was changed here once, and old links still ask for it.
  if (params.get('edit') === 'leaderboard') return <Navigate to={settingsPath('account')} replace />;
  return (
    <section id="profile" className="profile-page" aria-label={t('label')}>
      <PlayerIdentity hosted={!!account} dev={account?.admin} name={insights?.user?.trim() || account?.name || ''} level={<Level profile={profile} />}>
        <Numbers profile={profile} rated={archive.rated} puzzles={puzzles ?? null} />
      </PlayerIdentity>
      {gamesError ? (
        <div className="profile-failed" role="alert">
          <p>{t('failed')}</p>
          <button type="button" className="button" onClick={() => void reloadGames()}>{t('again')}</button>
        </div>
      ) : (
        <div className="profile-chess" data-first={(gamesLoaded && !archive.form.length) || undefined}>
          <LastGames counts={archive.counts} form={archive.form} busy={!gamesLoaded} />
          {gamesLoaded && <Challenger rival={archive.rival} played={archive.form.length > 0} />}
        </div>
      )}
      <Wall awards={awards && awards.awards} best={archive.best_win}>
        <EventCrests />
      </Wall>
    </section>
  );
}

/** The crests earned in the bot lobby's events: beating enough of an event's bots while it was on. */
function EventCrests() {
  const { t } = useTranslation('profile');
  const crests = Object.entries(loadEvents().crests).flatMap(([event, years]) => years.map(year => ({ event, year })));
  if (!crests.length) return null;
  const events = botCollections().filter(c => c.kind === 'season');
  return (
    <section className="profile-crests" aria-labelledby="crests-title">
      <h2 id="crests-title" className="sr-only">{t('crests.title')}</h2>
      <div>{crests.map(({ event, year }) => {
        const collection = events.find(c => c.id === event);
        const face = collection?.bots[collection.bots.length - 1];
        return (
          <Link key={`${event}-${year}`} className="profile-crest" data-theme={collection?.theme} to={`/play/bots/${event}`}
            data-tip={collection?.title ?? event} aria-label={`${collection?.title ?? event}, ${year}`}>
            <span><img src={face ? botPicture(face) : 'art/ui3d/victory.webp'} alt="" width="360" height="480" /></span>
            <b>{year}</b>
          </Link>
        );
      })}</div>
    </section>
  );
}
