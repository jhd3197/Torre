import '../styles/_leaderboard.scss';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { CountryFlag, useCountryNames } from '../components/CountryFlag';
import goldStar from '../assets/star-gold.webp';
import { api } from '../lib/api';
import { PAGE_ART, PROGRESS_ART } from '../lib/art';
import { formatNumber } from '../lib/format';

interface Player {
  alias: string;
  tag?: string;
  country: string | null;
  me: boolean;
  following: boolean;
  points: number;
  wins: number;
  puzzles?: number;
  stars?: number;
}
interface Standings {
  joined: boolean;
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
  const [scope, setScope] = useState<Scope>('world');
  const [query, setQuery] = useState('');
  const names = useCountryNames();
  const language = i18n.language;
  const editPath = '/profile?edit=leaderboard&metric=' + metric;

  async function refresh(change?: Change, signal?: AbortSignal) {
    setBusy(true);
    setFailed(false);
    try {
      const data = await api<Standings>(endpoint, change, signal);
      if (!data || !Array.isArray(data.rows) || typeof data.joined !== 'boolean') throw new Error();
      if (signal?.aborted) return;
      setBoard(data);
      const country = data.rows.find(row => row.me)?.country;
      setScope(old => !data.joined || (old === 'country' && !country) ? 'world' : old);
    } catch {
      if (signal?.aborted) return;
      setBoard(null);
      setFailed(true);
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void refresh(undefined, controller.signal);
    return () => controller.abort();
  }, []);

  const me = board?.rows.find(row => row.me);
  const world = (board?.rows ?? []).filter(row => typeof row[metric] === 'number')
    .sort((a, b) => b[metric]! - a[metric]! || displayName(a).localeCompare(displayName(b), language));
  const worldPlace = me && me[metric] !== undefined ? world.findIndex(row => row[metric] === me[metric]) + 1 : 0;
  const players = world.filter(row => scope === 'world' || row.me ||
    (scope === 'friends' ? row.following : row.country === me?.country));
  let place = 0;
  const listed = players.map((row, i) => {
    if (!i || players[i - 1][metric] !== row[metric]) place = i + 1;
    return { row, place };
  }).filter(({ row }) => displayName(row).toLowerCase().includes(query.trim().toLowerCase()));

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
            <p>{t(active.note)}</p>
            {worldPlace > 0 && <strong className="world-place" aria-live="polite">
              <span>#{formatNumber(worldPlace)}</span> {t('worldPlace', { total: formatNumber(world.length) })}
            </strong>}
          </div>
          <div className="standings-tools">
            <div className="standings-scope" role="group" aria-label={t('compare')}>
              {(['world', 'friends', 'country'] as const).map(key => (
                <button key={key} aria-pressed={scope === key}
                  disabled={(key === 'friends' && !me) || (key === 'country' && !me?.country)}
                  onClick={() => { setScope(key); setQuery(''); }}>
                  {key === 'country' && <CountryFlag code={me?.country ?? null} width={18} />}
                  {t(key)}
                </button>
              ))}
            </div>
            {players.length > 0 && <input type="search" aria-label={t('find')} placeholder={t('find')}
              value={query} onChange={e => setQuery(e.target.value)} />}
          </div>
          {me && me[metric] === undefined &&
            <Link className="button standings-opt-in" to={editPath}>{t('shareProgress')}</Link>}
          {scope === 'friends' && !players.some(row => !row.me) && <p>{t('friendsNote')}</p>}
          {listed.length ? (
            <table aria-label={t('title')}>
              <thead>
                <tr><th scope="col" aria-label={t('rank')}>#</th><th scope="col">{t('player')}</th><th scope="col">{t(metric)}</th></tr>
              </thead>
              <tbody>
                {listed.map(({ row, place }) => (
                  <tr key={row.alias} className={row.me ? 'mine' : undefined}>
                    <td><span className={place === 1 && row[metric] ? 'first' : undefined}>{formatNumber(place)}</span></td>
                    <th scope="row">
                      <div className="standing-player">
                        <CountryFlag code={row.country} label={row.country ? names.get(row.country) : undefined} />
                        <bdi>{displayName(row)}</bdi>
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
          ) : <p className="standings-empty">{query ? t('noMatch') : t('empty')}</p>}
        </>
      )}
    </section>
  );
}
