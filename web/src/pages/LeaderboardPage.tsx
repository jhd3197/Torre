// Where you stand, and what brings you one place up. The first three are on a podium, your place is on a flag, and the
// next opponent waits beside it.
import '../styles/_leaderboard.scss';
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import goldStar from '../assets/star-gold.webp';
import { CountryFlag, useCountryNames } from '../components/CountryFlag';
import { DevBadge } from '../components/DevBadge';
import { PageTools } from '../components/PageTools';
import { PlayerFace, PlayerFigure } from '../components/PlayerFace';
import { FollowButton } from '../components/ranking/FollowButton';
import { NextPoints } from '../components/ranking/NextPoints';
import { Podium } from '../components/ranking/Podium';
import { displayName, lookOf, METRICS, nextPlace, placeWith, ranking, week, type Metric, type Player, type Ranked, type Scope, type Standings } from '../components/ranking/standings';
import { usePhone } from '../hooks/usePhone';
import { api, ApiError } from '../lib/api';
import { PAGE_ART, PROGRESS_ART } from '../lib/art';
import { formatNumber } from '../lib/format';

type Change = { follow: string; following: boolean } | { joined: true } | { shareProgress: boolean } | { country: string };
// A viewer can see their private totals before deciding whether to publish both.
type Board = Standings & { personal?: { puzzles: number; stars: number } };
const endpoint = 'auth/bot-leaderboard?personal=1';
const TAB_ART: Record<Metric, string> = { points: PROGRESS_ART.calendar, wins: PAGE_ART.Bots, puzzles: PAGE_ART.Puzzles, stars: goldStar };
const SCOPES = ['world', 'friends', 'country'] as const;
/** Places shown before "Show more". */
const FIRST = 10;

export function LeaderboardPage() {
  const { t, i18n } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const [params, setParams] = useSearchParams();
  const metric = METRICS.find(name => name === params.get('metric')) ?? 'points';
  const [board, setBoard] = useState<Board | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [scope, setScope] = useState<Scope>('world');
  const [more, setMore] = useState(false);
  const names = useCountryNames();
  const phone = usePhone();

  /** True once the change is saved and shown. */
  async function refresh(change?: Change, signal?: AbortSignal): Promise<boolean> {
    setBusy(true);
    setFailed(false);
    setUnknown(false);
    try {
      const data = await api<Board>(endpoint, change, signal);
      if (!data || !Array.isArray(data.rows) || typeof data.joined !== 'boolean') throw new Error();
      if (signal?.aborted) return false;
      setBoard(data);
      return true;
    } catch (error) {
      if (signal?.aborted) return false;
      if (change && 'follow' in change && error instanceof ApiError && error.status === 404) {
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

  const me = board?.rows.find(row => row.me);
  const ranked = board ? ranking(board.rows, metric, scope, i18n.language) : [];
  const mine = ranked.find(({ row }) => row.me);
  const learning = metric === 'puzzles' || metric === 'stars';
  // Friends have no cutoff. One point always puts an unranked friend on the list.
  const need = scope === 'friends' ? 1 : board?.need[scope]?.[metric];
  const noFlag = scope === 'country' && !!board && !me?.country;
  const follow = me && ((player: Player) => void refresh({ follow: player.alias, following: !player.following }));
  const reach = (gain: number) => {
    if (!me || !board) return null;
    const place = placeWith(ranked, metric, (me[metric] ?? 0) + gain);
    return place <= board.top && place < (mine?.place ?? Infinity) ? place : null;
  };
  const scopes = (
    <div className="ranking-scopes" role="group" aria-label={t('compare')}>
      {SCOPES.map(key => (
        <button key={key} type="button" aria-pressed={scope === key} disabled={!board || (key !== 'world' && !me)}
          onClick={() => { setScope(key); setMore(false); setUnknown(false); }}>
          {key === 'country' && me?.country ? <CountryFlag code={me.country} label={names.get(me.country)} width={24} /> : t(key)}
        </button>
      ))}
    </div>
  );

  return (
    <section className="ranking" aria-labelledby="ranking-title" aria-busy={busy} data-alone={scope === 'friends' && !board?.rows.some(row => row.following) ? '' : undefined}>
      <h1 id="ranking-title" className="sr-only">{t('title')}</h1>
      <div className="ranking-tabs">
        <div className="ranking-metrics" role="group" aria-label={t('scoring')}>
          {METRICS.map(key => (
            <button key={key} type="button" aria-pressed={metric === key} onClick={() => { setMore(false); setParams({ metric: key }, { replace: true }); }}>
              <img src={TAB_ART[key]} alt="" width="30" height="30" />{t(`tab.${key}`)}
            </button>
          ))}
        </div>
        {phone ? <PageTools>{scopes}</PageTools> : scopes}
      </div>

      <div className="ranking-scene" data-metric={metric}>
        <Sky week={metric === 'points'} />
        {failed ? (
          <Ask figure={<img src="art/mascot/shrug.webp" alt="" width="384" height="384" />}>
            <p role="alert">{t('failed')}</p>
            <button type="button" className="button primary" onClick={() => void refresh()}>{t('retry')}</button>
          </Ask>
        ) : noFlag ? <CountryChoice names={names} busy={busy} onChoose={country => void refresh({ country })} /> : <>
          {board && learning && !ranked.length ? (
            <div className="ranking-empty" role="status">
              <img src={TAB_ART[metric]} alt="" width="108" height="108" />
              <strong>{t('emptyScores')}</strong>
            </div>
          ) : <Podium ranked={ranked.slice(0, 3)} metric={metric} busy={busy} onFollow={follow} />}
          {board && <You board={board} me={me} mine={mine} ranked={ranked} metric={metric} need={need} busy={busy} onChange={change => void refresh(change)} />}
          {board && <NextPoints metric={metric} reach={reach} />}
        </>}
      </div>

      {board && !noFlag && learning && (
        <LearningScores metric={metric} board={board} me={me} busy={busy} onShare={shareProgress => void refresh({ shareProgress })} />
      )}
      {board && !noFlag && <Rest ranked={ranked} metric={metric} more={more || scope === 'friends'} busy={busy} onMore={() => setMore(true)} onFollow={follow} />}
      {board && scope === 'friends' && me && <AddFriend me={me} busy={busy} unknown={unknown} onType={() => setUnknown(false)}
        onAdd={name => refresh({ follow: name, following: true })} />}
    </section>
  );
}

/** Clouds, and in the weekly ranking the sun: it rises on Monday and sets on Sunday, when the points start again. */
function Sky({ week: weekly }: { week: boolean }) {
  const { t, i18n } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const { gone, days, hours } = week();
  const when = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'always' }).format(days > 1 ? days : hours, days > 1 ? 'day' : 'hour');
  return (
    <div className="ranking-sky">
      <img className="cloud-left" src="art/home/cloud-long.webp" alt="" width="320" height="320" />
      <img className="cloud-right" src="art/home/cloud-puff.webp" alt="" width="320" height="320" />
      {weekly && <span className="ranking-sun" tabIndex={0} role="img" aria-label={t('newWeek', { when })} data-tip={t('newWeek', { when })}
        data-late={gone > 0.5 || undefined} style={{ '--gone': gone, '--high': Math.sin(Math.PI * gone) } as CSSProperties}>
        <img src="art/home/sun.webp" alt="" width="320" height="320" />
      </span>}
    </div>
  );
}

function Ask({ figure, children }: { figure: ReactNode; children: ReactNode }) {
  return <div className="ranking-ask">{figure}{children}</div>;
}

/** The player's own place, on the flag beside them, and how far the next one is. Rooky carries it for whoever stands on
 *  the podium already. */
function You({ board, me, mine, ranked, metric, need, busy, onChange }: {
  board: Standings; me?: Player; mine?: Ranked; ranked: Ranked[]; metric: Metric; need?: number; busy: boolean; onChange: (change: Change) => void;
}) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const shares = me && me[metric] !== undefined;
  const next = shares ? nextPlace(ranked, metric, me, need) : null;
  const second = ranked.find(({ row }) => !row.me);
  const lead = second ? (me?.[metric] ?? 0) - second.row[metric]! : 0;
  const above = ranked.slice(0, 3).some(({ row }) => row.me);
  return (
    <div className="ranking-me">
      <span className="flag-bearer">
        <PlayerFigure look={above ? null : undefined}><img src="art/story/hero-flag.webp" alt="" width="320" height="320" /></PlayerFigure>
        {mine && <b><span className="sr-only">{t('place', { place: mine.place })}</span><span aria-hidden="true">{formatNumber(mine.place)}</span></b>}
      </span>
      {me ? <>
        <p className="ranking-self"><bdi>{displayName(me)}</bdi>{shares && !above && <b>{formatNumber(me[metric])}<span className="sr-only"> {t(`unit.${metric}`)}</span></b>}</p>
        {!shares ? <p>{t('privateTotals')}</p>
          : mine && ranked.length === 1 && (metric === 'puzzles' || metric === 'stars') ? <p>{t('soloScore')}</p>
          : next ? <p>{t(`toPlace.${metric}`, { count: next.missing, place: next.place })}</p>
            : second && <p>{lead ? t('ahead', { count: lead, name: displayName(second.row) }) : t('level', { name: displayName(second.row) })}</p>}
      </> : !board.joined && <>
        <p className="ranking-self">{t('hidden')}</p>
        <button type="button" className="button" disabled={busy} data-tip={t('joinNote')} onClick={() => onChange({ joined: true })}>{t('openJoin')}</button>
      </>}
    </div>
  );
}

/** Both totals use one sharing choice. Private numbers never enter the ranking. */
function LearningScores({ metric, board, me, busy, onShare }: {
  metric: 'stars' | 'puzzles'; board: Board; me?: Player; busy: boolean; onShare: (value: boolean) => void;
}) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const sharing = me?.puzzles !== undefined && me.stars !== undefined;
  const scores = sharing ? me : board.personal;
  return (
    <div className="learning-scores">
      <div className="learning-rule">
        <strong>{t('sharingRule')}</strong>
        <p>{t(`rule.${metric}`)}</p>
      </div>
      {me && <div className="learning-sharing">
        <div>
          <strong>{t(sharing ? 'publicTotals' : 'ownTotals')}</strong>
          {scores ? <div className="learning-counts">{(['puzzles', 'stars'] as const).map(kind => (
            <span key={kind}>
              <img src={TAB_ART[kind]} alt="" width="24" height="24" />
              {t(`tab.${kind}`)} <b>{formatNumber(scores[kind])}</b>
            </span>
          ))}</div> : <p>{t('shareWhat')}</p>}
        </div>
        <button type="button" className={sharing ? 'button' : 'button primary'} disabled={busy} onClick={() => onShare(!sharing)}>
          {t(sharing ? 'hideTotals' : 'share')}
        </button>
      </div>}
    </div>
  );
}

/** Everyone below the podium: the next few, and the people around you when you are further down. */
function Rest({ ranked, metric, more, busy, onMore, onFollow }: {
  ranked: Ranked[]; metric: Metric; more: boolean; busy: boolean; onMore: () => void; onFollow?: (player: Player) => void;
}) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const names = useCountryNames();
  const at = ranked.findIndex(({ row }) => row.me);
  const rows = ranked.slice(3, more ? undefined : FIRST);
  const near = !more && at >= FIRST ? ranked.slice(Math.max(FIRST, at - 1), at + 2) : [];
  if (!rows.length) return null;
  const line = ({ row, place }: Ranked) => (
    <li key={row.alias} className={row.me ? 'mine' : undefined}>
      <span className="rank">{formatNumber(place)}</span>
      <span className="player">
        <span className="player-badge"><PlayerFace className="player-face" name={displayName(row)} look={lookOf(row)} />
          <CountryFlag code={row.country} label={row.country ? names.get(row.country) : undefined} width={20} /></span>
        <bdi>{displayName(row)}</bdi>{row.dev && <DevBadge />}{row.me && <small>{t('you')}</small>}</span>
      {!row.me && onFollow && <FollowButton player={row} busy={busy} onFollow={onFollow} />}
      <b className="score">{formatNumber(row[metric])}<span className="sr-only"> {t(`unit.${metric}`)}</span></b>
    </li>
  );
  return (
    <div className="ranking-list">
      <ol aria-label={t('others')}>{rows.map(line)}</ol>
      {near.length > 0 && <ol className="near" aria-label={t('near')}>{near.map(line)}</ol>}
      {!more && ranked.length > FIRST && <button type="button" className="text-button" onClick={onMore}>{t('more')}</button>}
    </div>
  );
}

/** Following needs the exact name, so the player's own is here to pass on. */
function AddFriend({ me, busy, unknown, onType, onAdd }: { me: Player; busy: boolean; unknown: boolean; onType: () => void; onAdd: (name: string) => Promise<boolean> }) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const [name, setName] = useState('');
  const [copied, setCopied] = useState(false);
  async function add(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length > 2 && await onAdd(name.trim())) setName('');
  }
  return (
    <form className="ranking-add" onSubmit={event => void add(event)}>
      <label htmlFor="friend-name">{t('addFriend')}</label>
      <div>
        <input id="friend-name" value={name} maxLength={40} autoComplete="off" placeholder={t('friendName')} aria-invalid={unknown} aria-describedby="friend-note"
          onChange={event => { setName(event.target.value); onType(); }} />
        <button className="button" disabled={busy || name.trim().length < 3}>{t('follow')}</button>
      </div>
      <p id="friend-note" role={unknown ? 'alert' : undefined}>{unknown ? t('nobody') : <>
        {t('yourName')} <strong>{displayName(me)}</strong>{' '}
        <button type="button" className="text-button" onClick={() => void navigator.clipboard?.writeText(displayName(me)).then(() => setCopied(true), () => {})}>{t(copied ? 'copied' : 'copy')}</button>
      </>}</p>
    </form>
  );
}

function CountryChoice({ names, busy, onChoose }: { names: Map<string, string>; busy: boolean; onChoose: (country: string) => void }) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const [code, setCode] = useState('');
  return (
    <Ask figure={<span className="flag-bearer">
      <PlayerFigure><img src="art/story/hero-flag.webp" alt="" width="320" height="320" /></PlayerFigure>
      {code && <b key={code}><CountryFlag code={code} width={48} /></b>}
    </span>}>
      <label htmlFor="ranking-flag">{t('whichFlag')}</label>
      <div>
        <select id="ranking-flag" value={code} onChange={event => setCode(event.target.value)}>
          <option value="">{t('pickFlag')}</option>
          {[...names].map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <button type="button" className="button primary" disabled={!code || busy} onClick={() => onChoose(code)}>{t('takeFlag')}</button>
      </div>
    </Ask>
  );
}
