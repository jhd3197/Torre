// /play/bots on a phone, and every collection's own page: the collections as chips, a few places to start, then
// everyone's face and first name, by how hard they are for you, and a sheet from the bottom that sets up the
// game with the one you tap.
import { StudioSlot } from '../StudioSlot';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { COACH_BOT, coachRating, moreCountriesUrl, type Bot } from '../../data/bots';
import { keptCount, lockOf, type BotCollection } from '../../data/collections';
import type { useBotCollections } from '../../hooks/useBotCollections';
import { shortName } from '../../lib/botName';
import { loadEvents, isKept } from '../../lib/events';
import { loadStars } from '../../lib/stars';
import { loadPlay } from '../../lib/storage';
import { LegendHall } from '../LegendHall';
import { BACK_ICON } from '../workspace/PhoneParts';
import { Mascot } from '../Reward';
import { Segments } from '../Segments';
import { BotFace } from './BotFace';
import { BotPlayPanel, starsKey } from './BotPlayPanel';
import { Flag } from './Flag';
import { Glyph } from '../Glyph';
import type { BotPick } from './SuggestedGame';

type Sort = 'near' | 'easy';
type Difficulty = 'easy' | 'fair' | 'hard' | 'boss';

/** How hard a bot is for you, from the gap between its rating and yours. */
function difficulty(elo: number, yours: number): Difficulty {
  const gap = elo - yours;
  return gap < -250 ? 'easy' : gap < 100 ? 'fair' : gap < 400 ? 'hard' : 'boss';
}
const GROUPS: Record<Sort, Difficulty[]> = { near: ['fair', 'hard', 'easy', 'boss'], easy: ['easy', 'fair', 'hard', 'boss'] };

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

export function PhoneLobby({ collections, rating, suggestion, masters, open }: ReturnType<typeof useBotCollections> & {
  /** A collection's own page: it is chosen from the start, with one bot's card open if the address names it. */
  open?: { collection: string; bot: string | null };
}) {
  const { t } = useTranslation('play');
  const navigate = useNavigate();
  const [chip, setChip] = useState(open?.collection ?? 'all');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [sort, setSort] = useState<Sort>('near');
  // undefined: nothing tapped yet, so the address decides.
  const [tapped, setPicked] = useState<(BotPick & { suggested?: boolean }) | null | undefined>();
  const [level, setLevel] = useState(1);
  const stars = loadStars();
  const progress = loadEvents();
  const saved = loadPlay();
  const { target, reason } = suggestion;
  const ratingOf = (bot: Bot) => bot.coach ? coachRating(target) : bot.elo;

  // Events that are on (or about to be) come first, then the always-on sets, the themes and the countries.
  const chips = useMemo(() => collections
    .filter(c => c.bots.length && (c.kind !== 'season' || c.status === 'live' || c.status === 'soon' || c.id === open?.collection))
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind]), [collections, open?.collection]);
  const event = collections.filter(c => c.kind === 'season' && c.status === 'live').sort((a, b) => a.end! - b.end!)[0];
  const collection = chips.find(c => c.id === chip);

  // Everyone, each once, from where they live.
  const everyone: BotPick[] = useMemo(() => collections.filter(c => c.kind === 'country' || c.kind === 'theme' || c.kind === 'core')
    .flatMap(c => c.bots.map(bot => ({ bot, collection: c })))
    .filter((p, i, all) => all.findIndex(o => o.bot.id === p.bot.id) === i), [collections]);
  const distance = ({ bot }: BotPick) => Math.abs(ratingOf(bot) - target);
  const next = everyone.filter(p => !p.bot.coach && (p.collection.kind !== 'core' || p.collection.id === 'always'))
    .reduce((a, b) => distance(b) < distance(a) ? b : a);
  const coach: BotPick = { bot: COACH_BOT, collection: collections.find(c => c.id === 'always')! };
  // A search looks through everyone, whatever is chosen.
  const q = query.trim().toLowerCase();
  const pool = q ? everyone : collection ? collection.bots.map(bot => ({ bot, collection })) : everyone.filter(p => !p.bot.coach);
  const list = pool.filter(({ bot }) => !q || `${bot.name} ${bot.kind} ${bot.tags.join(' ')}`.toLowerCase().includes(q))
    .sort((a, b) => sort === 'near' ? distance(a) - distance(b) : ratingOf(a.bot) - ratingOf(b.bot));
  const wanted = open?.bot ? collections.find(c => c.id === open.collection)?.bots.find(bot => bot.id === open.bot) : undefined;
  const picked = tapped === undefined ? wanted && { bot: wanted, collection: collections.find(c => c.id === open!.collection)! } : tapped;

  const beaten = ({ bot, collection: c }: BotPick) => c.kind === 'season' ? isKept(c.id, bot.id, progress) : (stars[starsKey(bot, level, c)] ?? 0) >= 3;

  // Hundreds of faces need headings. A collection of its own is a dozen at most.
  const groups: { name?: Difficulty; bots: BotPick[] }[] = q || collection ? [{ bots: list }] : GROUPS[sort]
    .map(name => ({ name, bots: list.filter(({ bot }) => difficulty(ratingOf(bot), rating ?? target) === name) }))
    .filter(group => group.bots.length);

  // The sheet closes with Escape, like a dialog.
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!picked) return;
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPicked(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [picked?.bot.id]);
  // Its chip can be far along the row.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => { row.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ inline: 'center', block: 'nearest' }); }, []);

  const left = useTimeLeft();
  const hall = !q && collection?.id === 'legends';

  function face(pick: BotPick) {
    const { bot } = pick, won = beaten(pick), locked = !!lockOf(pick.collection, bot, progress);
    const strength = bot.id === 'sf18' ? `L${level}` : ratingOf(bot);
    return (
      <button key={`${pick.collection.id}-${bot.id}`} type="button" className={`phone-bot${locked ? ' locked' : ''}`}
        aria-label={[bot.name, strength, won && t('phone.beaten')].filter(Boolean).join(', ')} onClick={() => setPicked(pick)}>
        <BotFace bot={bot} />
        {(won || locked) && <span className="phone-bot-mark"><Glyph name={locked ? 'lock' : 'star'} /></span>}
        <strong>{shortName(bot)}</strong>
        <small>{strength}</small>
      </button>
    );
  }

  return (
    <section id="bot-lobby" className="phone-lobby" aria-label={t('lobby.label')}>
      <header className="phone-lobby-head">
        <Link className="phone-icon-button" to={open ? '/play/bots' : '/'} aria-label={t(open ? 'bots.collection.allBots' : 'phone.home')}>{BACK_ICON}</Link>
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
            {c.kind === 'season' && c.status === 'live' && <i className="live-dot" />}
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
            <span><strong>{t('story:check.start')}</strong><small>{t('story:check.title')}</small></span>
          </Link>
        )}
        {event && !q && chip === 'all' && (
          <button type="button" className="phone-tile phone-event" data-theme={event.theme} onClick={() => setChip(event.id)}>
            <span><strong>{event.title}</strong><small>{left(event)} · {keptCount(event, progress)}/{event.need}</small></span>
          </button>
        )}
      </div>

      {!q && collection?.kind === 'season' && <EventNote event={collection} kept={keptCount(collection, progress)} />}

      <div className="phone-lobby-bar">
        <span>{t('phone.count', { count: list.length })}</span>
        {!hall && <Segments className="bots-segments phone-sort">
          {(['near', 'easy'] as const).map(name => (
            <button key={name} type="button" aria-pressed={sort === name} className={sort === name ? 'selected' : undefined} onClick={() => setSort(name)}>{t(`phone.sort.${name}`)}</button>
          ))}
        </Segments>}
      </div>

      {hall ? <LegendHall legends={list.map(p => p.bot)} missing={masters.missing} fill={masters.fill} onAdded={masters.replace}
        card={bot => face({ bot, collection: collection! })} />
      : list.length ? groups.map(({ name, bots }) => (
        <section key={name ?? 'all'} className="phone-bot-group" aria-label={name && t(`phone.group.${name}`)}>
          {name && <h2>{t(`phone.group.${name}`)} <span>{bots.length}</span></h2>}
          <div className="phone-bot-grid">{bots.map(face)}</div>
        </section>
      )) : <p className="bots-empty"><Mascot pose="shrug" size={72} />{t('bots.home.noResults')}</p>}

      {!q && (chip === 'all' || collection?.flag) && moreCountriesUrl &&
        <a className="phone-pill" href={moreCountriesUrl} target="_blank" rel="noopener noreferrer">{t('bots.home.moreCountries')}</a>}

      {picked && (
        <div className="phone-sheet" role="dialog" aria-modal="true" aria-label={picked.bot.name}>
          <button type="button" className="phone-sheet-backdrop" aria-label={t('lobby.close')} onClick={() => setPicked(null)} />
          <div className="phone-sheet-body" ref={sheet} tabIndex={-1}>
            <span className="phone-sheet-grip" aria-hidden="true" />
            <BotPlayPanel bot={picked.bot} collection={picked.collection} lock={lockOf(picked.collection, picked.bot, progress)}
              suggested={picked.suggested} target={target} level={level} onLevel={setLevel} />
          </div>
        </div>
      )}
    </section>
  );
}
