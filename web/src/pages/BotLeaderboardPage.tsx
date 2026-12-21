import '../styles/_bot-leaderboard.scss';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { usePhone } from '../hooks/usePhone';
import { api } from '../lib/api';
import { formatNumber } from '../lib/format';

interface Player {
  alias: string;
  country: string | null;
  me: boolean;
  following: boolean;
  points: number;
  weekRank: number;
  wins: number;
  rank: number;
}
interface Standings {
  joined: boolean;
  alias: string | null;
  rows: Player[];
}
type Change = { joined: true; country: string | null } | { joined: false } | { country: string | null } | { follow: string; following: boolean };
type Scope = 'world' | 'friends' | 'country';
const endpoint = 'auth/bot-leaderboard';
// Emit local URLs. Only the flags visible on this page need to be downloaded.
const assets = import.meta.glob<string>('../../node_modules/country-flag-icons/3x2/*.svg', {
  eager: true, query: '?url&no-inline', import: 'default',
});
const flags = new Map<string, string>();
for (const [path, url] of Object.entries(assets)) {
  const code = path.split('/').pop()!.slice(0, -4);
  if (/^[A-Z]{2}$/.test(code) && !['AC', 'EU', 'IC', 'TA', 'XA', 'XC', 'XK', 'XO'].includes(code)) {
    flags.set(code, url);
  }
}

export function BotLeaderboardPage() {
  const { t, i18n } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const [board, setBoard] = useState<Standings | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [flag, setFlag] = useState('');
  const [metric, setMetric] = useState<'points' | 'wins'>('points');
  const [scope, setScope] = useState<Scope>('world');
  const [query, setQuery] = useState('');
  const phone = usePhone();
  const [editing, setEditing] = useState(false);
  const language = i18n.language;
  const names = useMemo(() => {
    const regions = new Intl.DisplayNames(language, { type: 'region' });
    const entries = [...flags.keys()].map(code => [code, regions.of(code) ?? code] as const);
    return new Map(entries.sort((a, b) => a[1].localeCompare(b[1], language)));
  }, [language]);

  // Reconcile an interrupted change before offering another action, including leave.
  async function refresh(change?: Change, signal?: AbortSignal) {
    setBusy(true);
    setFailed(false);
    try {
      const data = await api<Standings>(endpoint, change, signal);
      if (!data || !Array.isArray(data.rows) || typeof data.joined !== 'boolean') throw new Error();
      if (signal?.aborted) return;
      setBoard(data);
      const country = data.rows.find(row => row.me)?.country ?? '';
      setFlag(country);
      setScope(old => !data.joined || (old === 'country' && !country) ? 'world' : old);
      if (change && 'joined' in change) {
        setQuery('');
        setEditing(false);
      }
    } catch {
      if (!signal?.aborted) {
        setBoard(null);
        setFailed(true);
      }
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
  const weekly = metric === 'points';
  const rank = weekly ? 'weekRank' : 'rank';
  const players = (board?.rows ?? []).filter(row => scope === 'world' || row.me ||
    (scope === 'friends' ? row.following : row.country === me?.country)).sort((a, b) => a[rank] - b[rank]);
  // Rank within a group before searching. Equal scores share their place.
  let place = 0;
  const listed = players.map((row, i) => {
    if (!i || players[i - 1][metric] !== row[metric]) place = i + 1;
    return { row, place };
  }).filter(({ row }) => row.alias.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <section className="bot-standings" aria-labelledby="standings-title">
      <Link className="standings-back" to="/play/bots"><span aria-hidden="true">←</span> {t('back')}</Link>
      <header>
        <img src="art/ui3d/victory.webp" alt="" width="82" height="82" />
        <div>
          <h1 id="standings-title">{t('title')}</h1>
          <p>{t('intro')}</p>
        </div>
        {me && board && <strong className="world-place" aria-live="polite">
          <span>#{formatNumber(me[rank])}</span>
          {t('worldPlace', { total: formatNumber(board.rows.length) })}
        </strong>}
      </header>
      {failed ? (
        <div>
          <p role="alert">{t('failed')}</p>
          <button className="button" onClick={() => void refresh()}>{t('retry')}</button>
        </div>
      ) : !board ? <p role="status">{t('loading')}</p> : (
        <>
          {phone && board.joined && <button type="button" className="standings-edit" aria-expanded={editing}
            aria-controls="standings-choice" onClick={() => setEditing(!editing)}>
            <strong>{board.alias}</strong>
            <span>{t('edit')} {editing ? '▴' : '▾'}</span>
          </button>}
          <div id="standings-choice" className="standings-choice" hidden={phone && board.joined && !editing}>
            <div aria-live="polite">
              {(!phone || !board.joined) && <h2>{board.joined ? t('playingAs', { alias: board.alias }) : t('private')}</h2>}
              <p id="standings-privacy">{board.joined ? t('leaveNote') : t('joinNote')}</p>
            </div>
            <label>{t('flag')}
              <select value={flag} disabled={busy} onChange={e => {
                const country = e.target.value;
                if (board.joined) void refresh({ country: country || null });
                else setFlag(country);
              }}>
                <option value="">{t('noFlag')}</option>
                {[...names].map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </label>
            <button type="button" className={board.joined ? 'button' : 'button primary'}
              aria-describedby="standings-privacy" disabled={busy}
              onClick={() => void refresh(board.joined ? { joined: false } : { joined: true, country: flag || null })}>
              {board.joined ? t('leave') : t('join')}
            </button>
          </div>
          <div className="standings-metric" role="group" aria-label={t('scoring')}>
            {(['points', 'wins'] as const).map(key => <button key={key} aria-pressed={metric === key}
              onClick={() => setMetric(key)}>{key === 'points' ? t('week') : t('allWins')}</button>)}
          </div>
          <p>{weekly ? t('pointsNote') : t('winsNote')}</p>
          <div className="standings-tools">
            <div className="standings-scope" role="group" aria-label={t('compare')}>
              {(['world', 'friends', 'country'] as const).map(key => (
                <button key={key} aria-pressed={scope === key}
                  disabled={(key === 'friends' && !me) || (key === 'country' && !me?.country)}
                  onClick={() => { setScope(key); setQuery(''); }}>{t(key)}</button>
              ))}
            </div>
            {board.rows.length > 0 && <input type="search" aria-label={t('find')} placeholder={t('find')}
              value={query} onChange={e => setQuery(e.target.value)} />}
          </div>
          {me && <p className="standings-help">{t('friendsNote')}</p>}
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
                        {row.country && flags.has(row.country) && <img width="27" height="18" src={flags.get(row.country)}
                          alt={names.get(row.country)} title={names.get(row.country)} loading="lazy" />}
                        <span>{row.alias}</span>
                        {row.me ? <small>{t('you')}</small> : me && <button disabled={busy}
                          aria-label={t(row.following ? 'unfollowName' : 'followName', { name: row.alias })}
                          onClick={() => void refresh({ follow: row.alias, following: !row.following })}>
                          {row.following ? t('unfollow') : t('follow')}
                        </button>}
                      </div>
                    </th>
                    <td>{formatNumber(row[metric])}</td>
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
