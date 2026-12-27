import '../styles/_leaderboard.scss';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { CountryFlag, useCountryNames } from '../components/CountryFlag';
import { DevBadge } from '../components/DevBadge';
import goldStar from '../assets/star-gold.webp';
import { api, ApiError } from '../lib/api';
import { PAGE_ART, PROGRESS_ART } from '../lib/art';
import { formatNumber } from '../lib/format';

type Metric = 'points' | 'wins' | 'puzzles' | 'stars';
/** A number for each ranking, where there is one. */
type Rankings = Partial<Record<'world' | 'country', Partial<Record<Metric, number>>>>;
interface Player {
  alias: string;
  tag?: string;
  country: string | null;
  me: boolean;
  following: boolean;
  dev?: boolean;
  points: number;
  wins: number;
  puzzles?: number;
  stars?: number;
  /** Only places in the top of a ranking: nobody is told how many players come after. */
  places: Rankings;
}
interface Standings {
  joined: boolean;
  /** How many places a ranking shows. */
  top: number;
  /** What the viewer still needs for a place in it. */
  need: Rankings;
  /** The top of each ranking, the people the viewer follows, and the viewer. */
  rows: Player[];
}
type Change = { follow: string; following: boolean };
type Scope = 'world' | 'friends' | 'country';
const endpoint = 'auth/bot-leaderboard';
const metrics = [
  { key: 'points', title: 'week', art: PROGRESS_ART.calendar, note: 'pointsNote' },
  { key: 'wins', title: 'allWins', art: PAGE_ART.Bots, note: 'winsNote' },
  { key: 'puzzles', title: 'puzzleTab', art: PAGE_ART.Puzzles, note: 'puzzlesNote' },
  { key: 'stars', title: 'storyTab', art: goldStar, note: 'starsNote' },
] as const;

const displayName = (row: Player) => row.tag || row.alias;

export function LeaderboardPage() {
  const { t, i18n } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const [params, setParams] = useSearchParams();
  const active = metrics.find(item => item.key === params.get('metric')) ?? metrics[0];
  const metric = active.key;
  const [board, setBoard] = useState<Standings | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [scope, setScope] = useState<Scope>('world');
  const [query, setQuery] = useState('');
  const names = useCountryNames();
  const language = i18n.language;
  const editPath = '/profile?edit=leaderboard&metric=' + metric;

  /** True once the change is saved and shown. */
  async function refresh(change?: Change, signal?: AbortSignal): Promise<boolean> {
    setBusy(true);
    setFailed(false);
    setUnknown(false);
    try {
      const data = await api<Standings>(endpoint, change, signal);
      if (!data || !Array.isArray(data.rows) || typeof data.joined !== 'boolean') throw new Error();
      if (signal?.aborted) return false;
      setBoard(data);
      const country = data.rows.find(row => row.me)?.country;
      setScope(old => !data.joined || (old === 'country' && !country) ? 'world' : old);
      return true;
    } catch (error) {
      if (signal?.aborted) return false;
      if (change && error instanceof ApiError && error.status === 404) {
        setUnknown(true);
        return false;
      }
      setBoard(null);
      setFailed(true);
      return false;
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void refresh(undefined, controller.signal);
    return () => controller.abort();
  }, []);

  const area = scope === 'country' ? 'country' : 'world';
  const me = board?.rows.find(row => row.me);
  const myPlace = me?.places[area]?.[metric];
  const missing = board?.need[area]?.[metric];
  const scored = (board?.rows ?? []).filter(row => typeof row[metric] === 'number')
    .sort((a, b) => b[metric]! - a[metric]! || displayName(a).localeCompare(displayName(b), language));
  // Friends are ranked among themselves. The other lists show the places the server gives, and me
  // underneath when I have none.
  const friends = scored.filter(row => row.me || row.following);
  const players: { row: Player; place?: number }[] = scope === 'friends'
    ? friends.map(row => ({ row, place: friends.findIndex(other => other[metric] === row[metric]) + 1 }))
    : scored.map(row => ({ row, place: row.places[scope]?.[metric] })).filter(({ row, place }) => place || row.me)
      .sort((a, b) => Number(!a.place) - Number(!b.place));
  const wanted = query.trim();
  const listed = players.filter(({ row }) => displayName(row).toLowerCase().includes(wanted.toLowerCase()));

  /** Someone outside the top can still be followed, by whoever knows their exact name. */
  async function followNamed() {
    if (await refresh({ follow: wanted, following: true })) {
      setQuery('');
      setScope('friends');
    }
  }

  return (
    <section className="bot-standings" aria-labelledby="standings-title">
      <header>
        <img src="art/ui3d/victory.webp" alt="" width="60" height="60" />
        <h1 id="standings-title">{t('title')}</h1>
        {board && <Link to={editPath} className={me ? 'button standings-edit' : 'button primary'}>
          {me ? t('edit') : t('openJoin')}
        </Link>}
      </header>
      {failed ? (
        <div>
          <p role="alert">{t('failed')}</p>
          <button className="button" onClick={() => void refresh()}>{t('retry')}</button>
        </div>
      ) : !board ? <p role="status">{t('loading')}</p> : (
        <>
          <div className="standings-metric" role="group" aria-label={t('scoring')}>
            {metrics.map(item => <button key={item.key} aria-pressed={metric === item.key}
              onClick={() => { setParams({ metric: item.key }, { replace: true }); setQuery(''); }}>
              <img src={item.art} width="38" height="38" alt="" />{t(item.title)}
            </button>)}
          </div>
          <div className="standings-caption">
            <p>{t('top', { top: board.top })} · {t(active.note)}</p>
            {myPlace ? <strong className="world-place" aria-live="polite">
              <span>#{formatNumber(myPlace)}</span> {t(area === 'country' ? 'countryPlace' : 'worldPlace')}
            </strong> : missing && <strong className="world-place" aria-live="polite">
              {t(`toTop.${metric}`, { count: missing, top: board.top })}
            </strong>}
          </div>
          {!board.joined && <p>{t('hidden')}</p>}
          <div className="standings-tools">
            <div className="standings-scope" role="group" aria-label={t('compare')}>
              {(['world', 'friends', 'country'] as const).map(key => (
                <button key={key} aria-pressed={scope === key}
                  disabled={(key === 'friends' && !me) || (key === 'country' && !me?.country)}
                  onClick={() => { setScope(key); setQuery(''); setUnknown(false); }}>
                  {key === 'country' && <CountryFlag code={me?.country ?? null} width={18} />}
                  {t(key)}
                </button>
              ))}
            </div>
            {(players.length > 0 || me) && <input type="search" aria-label={t('find')} placeholder={t('find')}
              value={query} onChange={e => { setQuery(e.target.value); setUnknown(false); }} />}
          </div>
          {me && me[metric] === undefined &&
            <Link className="button standings-opt-in" to={editPath}>{t('shareProgress')}</Link>}
          {scope === 'friends' && !friends.some(row => !row.me) && <p>{t('friendsNote')}</p>}
          {listed.length ? (
            <table aria-label={t('title')}>
              <thead>
                <tr><th scope="col" aria-label={t('rank')}>#</th><th scope="col">{t('player')}</th><th scope="col">{t(metric)}</th></tr>
              </thead>
              <tbody>
                {listed.map(({ row, place }) => (
                  <tr key={row.alias} className={row.me ? place ? 'mine' : 'mine apart' : undefined}>
                    <td><span className={place === 1 && row[metric] ? 'first' : undefined}>{place ? formatNumber(place) : '–'}</span></td>
                    <th scope="row">
                      <div className="standing-player">
                        <CountryFlag code={row.country} label={row.country ? names.get(row.country) : undefined} />
                        <bdi>{displayName(row)}</bdi>
                        {row.dev && <DevBadge />}
                        {row.me ? <small>{t('you')}</small> : me && <button disabled={busy}
                          aria-label={t(row.following ? 'unfollowName' : 'followName', { name: displayName(row) })}
                          onClick={() => void refresh({ follow: row.alias, following: !row.following })}>
                          {row.following ? t('unfollow') : t('follow')}
                        </button>}
                      </div>
                    </th>
                    <td>{formatNumber(row[metric]!)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div className="standings-empty">
            <p role="status">{unknown ? t('nobody') : wanted ? t('noMatch') : t('empty')}</p>
            {me && wanted.length > 2 && !unknown && <button className="button" disabled={busy} onClick={() => void followNamed()}>
              {t('followName', { name: wanted })}
            </button>}
          </div>}
        </>
      )}
    </section>
  );
}
