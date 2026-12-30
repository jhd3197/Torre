// /play/bots on a phone, and every collection's own page: the collections as chips, a few places to start, then
// everyone's face and first name, by how hard they are for you, and a sheet from the bottom that sets up the
// game with the one you tap.
import { StudioSlot } from '../StudioSlot';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { moreCountriesUrl } from '../../data/bots';
import type { BotCollection } from '../../data/collections';
import type { useBotCollections } from '../../hooks/useBotCollections';
import { NEAR_FIRST, useRoster, type BotPick, type Difficulty } from '../../hooks/useRoster';
import { shortName } from '../../lib/botName';
import { loadPlay } from '../../lib/storage';
import { LegendHall } from '../LegendHall';
import { BACK_ICON } from '../workspace/PhoneParts';
import { Mascot } from '../Reward';
import { Segments } from '../Segments';
import { BotCell } from './BotCell';
import { BotFace } from './BotFace';
import { BotPlayPanel } from './BotPlayPanel';
import { Flag } from './Flag';
import { Stage } from './Stage';
import { Glyph } from '../Glyph';

type Sort = 'near' | 'easy';
const GROUPS: Record<Sort, readonly Difficulty[]> = { near: NEAR_FIRST, easy: ['easy', 'fair', 'hard', 'boss'] };

const ORDER: Record<BotCollection['kind'], number> = { season: 0, core: 1, theme: 2, country: 3 };

/** Time to the end of an event, in days and hours. */
function useTimeLeft() {
  const { t } = useTranslation('play');
  return (event: BotCollection) => {
    const time = Math.max(0, (event.end ?? 0) - Date.now());
    return t('phone.left', { days: Math.floor(time / 864e5), hours: Math.floor(time / 36e5) % 24 });
  };
}

/** The chosen event: its crest and the time left while it is on, what it was or will be otherwise. */
function EventNote({ event, kept }: { event: BotCollection; kept: number }) {
  const { t, i18n } = useTranslation('play');
  const left = useTimeLeft();
  const live = event.status === 'live', total = live ? event.need! : event.bots.length;
  return (
    <div className="phone-event" data-theme={event.theme}>
      <p>{live ? `${t('phone.eventGoal', { count: event.need })} ${left(event)}`
        : event.status === 'ended' ? t('bots.events.blurbEnded', { count: total })
        : t('bots.events.blurbSoon', { count: total, date: new Date(event.start!).toLocaleDateString(i18n.language, { month: 'long', day: 'numeric' }) })}</p>
      {(live || event.status === 'ended') && <span className="phone-event-progress">
        <span className="meter"><i style={{ width: `${Math.min(100, Math.round(kept / (total || 1) * 100))}%` }} /></span>
        <b>{kept}/{total}</b>
      </span>}
    </div>
  );
}

export function PhoneLobby({ open, ...lobby }: ReturnType<typeof useBotCollections> & {
  /** What the address names: a collection, chosen from the start, and one bot, with its card open. */
  open: { collection?: string; bot: string | null };
}) {
  const { t } = useTranslation('play');
  const navigate = useNavigate();
  const { collections, suggestion: { target, reason }, masters } = lobby;
  const [chip, setChip] = useState(open.collection ?? 'all');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [sort, setSort] = useState<Sort>('near');
  // undefined: nothing tapped yet, so the address decides.
  const [tapped, setPicked] = useState<(BotPick & { suggested?: boolean }) | null | undefined>();
  const [level, setLevel] = useState(1);
  const roster = useRoster(lobby, level);
  const { everyone, next, coach, event } = roster;
  const saved = loadPlay();

  // The always-on sets come first, then the themes and the countries. The event has its own tile, so its chip is
  // only there while you look at it.
  const chips = useMemo(() => collections
    .filter(c => c.bots.length && (c.kind !== 'season' || c.id === chip))
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind]), [collections, chip]);
  const collection = chips.find(c => c.id === chip);

  // A search looks through everyone, whatever is chosen.
  const q = query.trim();
  const pool = q ? roster.find(q) : collection ? collection.bots.map(bot => ({ bot, collection })) : everyone.filter(p => !p.bot.coach);
  const list = sort === 'near' ? roster.byDistance(pool) : [...pool].sort((a, b) => a.bot.elo - b.bot.elo);
  const wanted = open.bot ? (open.collection ? collections.find(c => c.id === open.collection)!.bots.map(bot => ({ bot, collection: collections.find(c => c.id === open.collection)! })) : everyone)
    .find(({ bot }) => bot.id === open.bot) : undefined;
  const picked: (BotPick & { suggested?: boolean }) | null | undefined = tapped === undefined ? wanted : tapped;

  // Hundreds of faces need headings. A collection of its own is a dozen at most.
  const groups: { name?: Difficulty; bots: BotPick[] }[] = q || collection ? [{ bots: list }] : GROUPS[sort]
    .map(name => ({ name, bots: list.filter(({ bot }) => roster.levelOf(bot) === name) }))
    .filter(group => group.bots.length);

  // The sheet closes with Escape, like a dialog.
  const sheet = useRef<HTMLDivElement>(null), shown = picked?.bot.id;
  useEffect(() => {
    if (!shown) return;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPicked(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shown]);
  // Its chip can be far along the row.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { row.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ inline: 'center', block: 'nearest' }); }, []);

  const left = useTimeLeft();
  const hall = !q && collection?.id === 'legends';
  const cell = (pick: BotPick) => <BotCell key={`${pick.collection.id}-${pick.bot.id}`} pick={pick} roster={roster} onPick={setPicked} />;

  return (
    <section id="bot-lobby" className="phone-lobby" aria-label={t('lobby.label')}>
      <header className="phone-lobby-head">
        <Link className="phone-icon-button" to={open.collection ? '/play/bots' : '/'} aria-label={t(open.collection ? 'bots.collection.allBots' : 'phone.home')}>{BACK_ICON}</Link>
        <h1 className={searching ? 'sr-only' : undefined}>{collection?.title ?? t('phone.pickBot')}</h1>
        {searching
          ? <label className="phone-search">
            <input id="bot-search" type="search" autoFocus placeholder={t('phone.search')} aria-label={t('phone.search')} value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          : <StudioSlot name="play-actions" />}
        <button type="button" className="phone-icon-button" aria-label={t(searching ? 'lobby.close' : 'phone.search')}
          onClick={() => { setSearching(!searching); setQuery(''); }}><Glyph name={searching ? 'cross' : 'search'} /></button>
      </header>
      {saved && <button type="button" id="resume-game" className="phone-resume-bar" onClick={() => navigate('/play')}>{t(saved.result ? 'lobby.finished' : 'lobby.playing')}</button>}
      <div className="phone-chips" role="group" aria-label={t('phone.collections')} ref={row}>
        {[{ id: 'all', title: t('phone.all') } as BotCollection, ...chips].map(c => (
          <button key={c.id} type="button" aria-pressed={chip === c.id} onClick={() => setChip(c.id)}>
            {c.flag && <Flag code={c.flag} />}
            {c.title}
          </button>
        ))}
        <Link to="/play/960">{t('chess960')}</Link>
      </div>

      <div className="phone-tiles">
        {!q && chip === 'all' && ([
          [next, `${shortName(next.bot)} · ${next.bot.elo}`, t(`phone.next.${reason}`)], [coach, coach.bot.name, t('phone.hints')],
        ] as const).map(([choice, title, note]) => (
          <button key={choice.bot.id} type="button" className="phone-tile" onClick={() => setPicked({ ...choice, suggested: true })}>
            <BotFace bot={choice.bot} />
            <span><strong>{title}</strong><small>{note}</small></span>
          </button>
        ))}
        {!q && chip === 'all' && reason === 'start' && (
          <Link className="phone-tile" to="/story/placement" state={{ fromBots: true }}>
            <span><strong>{t('story:check.start')}</strong><small>{t('phone.basics')}</small></span>
          </Link>
        )}
        {event && !q && chip === 'all' && (
          <button type="button" className="phone-tile phone-event" data-theme={event.theme} onClick={() => setChip(event.id)}>
            <span><strong>{event.title}</strong><small>{left(event)} · {roster.won(event)}/{event.need}</small></span>
          </button>
        )}
      </div>

      {!q && collection?.kind === 'season' && <EventNote event={collection} kept={roster.won(collection)} />}

      <div className="phone-lobby-bar">
        <span>{t('phone.count', { count: list.length })}</span>
        {!hall && <Segments className="bots-segments phone-sort">
          {(['near', 'easy'] as const).map(name => (
            <button key={name} type="button" aria-pressed={sort === name} className={sort === name ? 'selected' : undefined} onClick={() => setSort(name)}>{t(`phone.sort.${name}`)}</button>
          ))}
        </Segments>}
      </div>

      {hall ? <LegendHall legends={list.map(p => p.bot)} missing={masters.missing} fill={masters.fill} onAdded={masters.replace}
        card={bot => cell({ bot, collection: collection! })} />
      : list.length ? groups.map(({ name, bots }) => (
        <section key={name ?? 'all'} className="phone-bot-group" aria-label={name && t(`phone.group.${name}`)}>
          {name && <h2>{t(`phone.group.${name}`)} <span>{bots.length}</span></h2>}
          <div className="bot-cells">{bots.map(cell)}</div>
        </section>
      )) : <p className="bots-empty"><Mascot pose="shrug" size={72} />{t('bots.home.noResults')}</p>}

      {!q && (chip === 'all' || collection?.flag) && moreCountriesUrl &&
        <a className="phone-pill" href={moreCountriesUrl} target="_blank" rel="noopener noreferrer">{t('bots.home.moreCountries')}</a>}

      {picked && (
        <div className="phone-sheet" role="dialog" aria-modal="true" aria-label={picked.bot.name}>
          <button type="button" className="phone-sheet-backdrop" aria-label={t('lobby.close')} onClick={() => setPicked(null)} />
          <div className="phone-sheet-body" ref={sheet} tabIndex={-1}>
            <span className="phone-sheet-grip" aria-hidden="true" />
            <Stage bot={picked.bot} collection={picked.collection} locked={!!roster.lock(picked)} small />
            <BotPlayPanel bot={picked.bot} collection={picked.collection} lock={roster.lock(picked)}
              suggested={picked.suggested} target={target} level={level} onLevel={setLevel} />
          </div>
        </div>
      )}
    </section>
  );
}
