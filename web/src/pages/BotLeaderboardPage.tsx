import '../styles/_bot-leaderboard.scss';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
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
interface Preferences {
  joined?: true;
  country: string | null;
  tag: string | null;
  shareProgress: boolean;
}
type Change = Preferences | { joined: false } | { follow: string; following: boolean };
type Scope = 'world' | 'friends' | 'country';
const endpoint = 'auth/bot-leaderboard';
const metrics = [
  { key: 'points', title: 'week', art: PROGRESS_ART.calendar, note: 'pointsNote' },
  { key: 'wins', title: 'allWins', art: PAGE_ART.Bots, note: 'winsNote' },
  { key: 'puzzles', title: 'puzzleTab', art: PAGE_ART.Puzzles, note: 'puzzlesNote' },
  { key: 'stars', title: 'storyTab', art: PAGE_ART.Story, note: 'starsNote' },
] as const;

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

const displayName = (row: Player) => row.tag || row.alias;

export function BotLeaderboardPage() {
  const { t, i18n } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const [params, setParams] = useSearchParams();
  const active = metrics.find(item => item.key === params.get('metric')) ?? metrics[0];
  const metric = active.key;
  const [board, setBoard] = useState<Standings | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [tag, setTag] = useState('');
  const [useTag, setUseTag] = useState(false);
  const [tagError, setTagError] = useState<'taken' | 'invalid' | null>(null);
  const [shareProgress, setShareProgress] = useState(false);
  const [flag, setFlag] = useState('');
  const [scope, setScope] = useState<Scope>('world');
  const [query, setQuery] = useState('');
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
      const country = data.rows.find(row => row.me)?.country;
      setScope(old => !data.joined || (old === 'country' && !country) ? 'world' : old);
      if (!change || !('follow' in change)) {
        setEditing(false);
        setQuery('');
      }
    } catch (error) {
      if (signal?.aborted) return;
      if (change && 'tag' in change && change.tag && error instanceof ApiError && [400, 409].includes(error.status)) {
        setTagError(error.status === 409 ? 'taken' : 'invalid');
      } else {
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
  function edit() {
    setFlag(me?.country ?? '');
    setTag(me?.tag ?? '');
    setUseTag(!!me?.tag);
    setTagError(null);
    setShareProgress(me?.stars !== undefined);
    setEditing(true);
  }

  function save() {
    const value = useTag ? tag.trim() : null;
    if (value !== null && (!/^[\p{L}\p{Nd}_-]{3,20}$/u.test(value) || !/[\p{L}\p{Nd}]/u.test(value))) {
      setTagError('invalid');
      return;
    }
    void refresh({ ...(board?.joined ? {} : { joined: true }), country: flag || null, tag: value, shareProgress });
  }

  // Missing scores are private. A shared zero still counts toward the number of players.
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
  const back = metric === 'stars' ? '/story' : metric === 'puzzles' ? '/puzzles' : '/play/bots';

  return (
    <section className="bot-standings" aria-labelledby="standings-title">
      <Link className="standings-back" to={back}><span aria-hidden="true">←</span>{' '}
        {back === '/story' ? t('storyTab') : back === '/puzzles' ? t('puzzleTab') : t('back')}</Link>
      <header>
        <img src="art/ui3d/victory.webp" alt="" width="60" height="60" />
        <h1 id="standings-title">{t('title')}</h1>
        {board && !editing && <button type="button" className={me ? 'button standings-edit' : 'button primary'}
          onClick={edit} disabled={busy}>{me ? t('edit') : t('openJoin')}</button>}
      </header>
      {failed ? (
        <div>
          <p role="alert">{t('failed')}</p>
          <button className="button" onClick={() => void refresh()}>{t('retry')}</button>
        </div>
      ) : !board ? <p role="status">{t('loading')}</p> : (
        <>
          {editing && <form className="standings-choice" onSubmit={e => { e.preventDefault(); save(); }}>
            <div className="standings-options">
              <div>
                <label className="standings-switch">
                  <input type="checkbox" role="switch" checked={useTag} onChange={e => {
                    setUseTag(e.target.checked);
                    setTagError(null);
                  }} />
                  {t('useTag')}
                </label>
                {useTag ? <input aria-label={t('tag')} placeholder={t('tag')} value={tag} autoComplete="off"
                  aria-invalid={!!tagError} aria-describedby={tagError ? 'tag-error' : undefined}
                  onChange={e => { setTag(e.target.value); setTagError(null); }} />
                  : <p>{me ? t('nickname', { alias: me.alias }) : t('private')}</p>}
                {tagError && <p id="tag-error" role="alert">{t(tagError)}</p>}
              </div>
              <label>{t('flag')}
                <select value={flag} onChange={e => setFlag(e.target.value)}>
                  <option value="">{t('noFlag')}</option>
                  {[...names].map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              </label>
            </div>
            <label className="standings-switch">
              <input type="checkbox" role="switch" checked={shareProgress} onChange={e => setShareProgress(e.target.checked)} />
              {t('shareProgress')}
            </label>
            <p id="standings-privacy">{t('joinNote')}</p>
            <div className="standings-actions">
              {me && <button type="button" disabled={busy} onClick={() => void refresh({ joined: false })}>{t('leave')}</button>}
              <button type="button" disabled={busy} onClick={() => setEditing(false)}>{t('cancel')}</button>
              <button className="button primary" aria-describedby="standings-privacy" disabled={busy}>
                {me ? t('save') : t('join')}
              </button>
            </div>
          </form>}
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
                  onClick={() => { setScope(key); setQuery(''); }}>{t(key)}</button>
              ))}
            </div>
            {players.length > 0 && <input type="search" aria-label={t('find')} placeholder={t('find')}
              value={query} onChange={e => setQuery(e.target.value)} />}
          </div>
          {me && !editing && me[metric] === undefined &&
            <button className="button standings-opt-in" onClick={edit}>{t('shareProgress')}</button>}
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
                        {row.country && flags.has(row.country) && <img width="27" height="18" src={flags.get(row.country)}
                          alt={names.get(row.country)} title={names.get(row.country)} loading="lazy" />}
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
