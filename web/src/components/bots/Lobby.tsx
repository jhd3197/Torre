// The bot lobby on a wide screen: the chosen bot in its place on the left, everybody else on the right.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { moreCountriesUrl } from '../../data/bots';
import type { BotCollection } from '../../data/collections';
import type { useBotCollections } from '../../hooks/useBotCollections';
import { NEAR_FIRST, useRoster, type BotPick, type Roster } from '../../hooks/useRoster';
import { botsPath } from '../../lib/routes';
import { loadPlay } from '../../lib/storage';
import { isHosted } from '../../lib/studio';
import { Glyph } from '../Glyph';
import { LegendHall } from '../LegendHall';
import { Mascot } from '../Reward';
import { BACK_ICON } from '../workspace/PhoneParts';
import { BotCell } from './BotCell';
import { BotFace } from './BotFace';
import { BotPlayPanel } from './BotPlayPanel';
import { EventCard } from './EventCard';
import { Flag } from './Flag';
import { Stage } from './Stage';

type Props = ReturnType<typeof useBotCollections> & {
  /** Only these, when the address names them. */
  collection?: BotCollection;
  training?: ReactNode;
};
const LISTS = ['everyone', 'countries', 'collections'] as const;

export function Lobby({ collection, training, ...lobby }: Props) {
  const { t } = useTranslation('play');
  const navigate = useNavigate();
  const { state } = useLocation() as { state: { suggestedBot?: string } | null };
  const [params, setParams] = useSearchParams();
  const [level, setLevel] = useState(1);
  const [query, setQuery] = useState('');
  const { collections, masters, suggestion: { target, reason } } = lobby;
  const roster = useRoster(lobby, level);
  const { everyone, next, coach, event } = roster;
  const saved = loadPlay();
  const searching = !!query.trim();
  const list = LISTS.find(name => name === params.get('list')) ?? 'everyone';

  // Who stands on the left: the one in the address, or somebody for you.
  const here = collection ? collection.bots.map((bot): BotPick => ({ bot, collection })) : everyone;
  const wanted = params.get('bot');
  const chosen = here.find(pick => pick.bot.id === wanted) ?? (collection ? roster.nearest(here) : next);
  const suggested = !collection && chosen.bot === next.bot && !wanted;
  function choose(pick: BotPick) {
    // A search finds people from everywhere. Somebody from elsewhere is chosen on the page with everyone.
    if (collection && collection.id !== pick.collection.id) return navigate(botsPath(undefined, pick.bot.id));
    setParams(now => { now.set('bot', pick.bot.id); return now; }, { replace: true, preventScrollReset: true });
  }
  function surprise() {
    const near = here.filter(pick => pick !== chosen && !pick.bot.coach && !roster.lock(pick) && roster.distance(pick) <= 250);
    const pool = near.length ? near : here.filter(pick => pick !== chosen);
    if (pool.length) choose(pool[Math.floor(Math.random() * pool.length)]);
  }

  // Another list starts at its top.
  const column = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (column.current) column.current.scrollTop = 0; }, [collection?.id, list, searching]);

  const cells = (picks: readonly BotPick[]) => picks.map(pick => (
    <BotCell key={`${pick.collection.id}-${pick.bot.id}`} pick={pick} roster={roster} chosen={pick.bot === chosen?.bot} onPick={choose} />
  ));
  const rows = (items: readonly BotCollection[]) => (
    <div className="lobby-rows">{items.map(item => <CollectionRow key={item.id} collection={item} roster={roster} />)}</div>
  );
  const found = searching ? roster.byDistance(roster.find(query)) : [];
  const places = searching ? collections.filter(c => c.kind !== 'season' && c.title.toLowerCase().includes(query.trim().toLowerCase())) : [];

  return (
    <section id="bot-lobby" className="play-lobby" aria-label={t('lobby.label')}>
      <div className="lobby-side">
        {training ?? (chosen && <>
          <Stage bot={chosen.bot} collection={chosen.collection} locked={!!roster.lock(chosen)} />
          <BotPlayPanel key={`${chosen.collection.id}-${chosen.bot.id}`} bot={chosen.bot} collection={chosen.collection} lock={roster.lock(chosen)}
            suggested={suggested || state?.suggestedBot === chosen.bot.id} reason={suggested ? reason : undefined} target={target} level={level} onLevel={setLevel} />
        </>)}
      </div>

      <div className="lobby-list" ref={column}>
        <header className="lobby-head">
          {collection && <Link className="lobby-back" to={backTo(collection)} aria-label={t('bots.collection.allBots')}>{BACK_ICON}</Link>}
          <h1>{collection?.flag && <Flag code={collection.flag} />}{collection?.title ?? t('phone.pickBot')}</h1>
          <label className="lobby-search"><Glyph name="search" />
            <input id="bot-search" type="search" placeholder={t('phone.search')} aria-label={t('bots.home.search')} value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          <button id="surprise-bot" type="button" className="lobby-key" onClick={surprise}>{t('lobby.surprise')}</button>
          {!collection && !isHosted() && <Link id="train-bot" className="lobby-key" to="/play/bots/yours?train=1">{t('lobby.trainBot')}</Link>}
        </header>
        {saved && <Link id="resume-game" className="lobby-resume" to="/play">{t(saved.result ? 'lobby.finished' : 'lobby.playing')}</Link>}

        {searching ? <>
          {places.length > 0 && rows(places)}
          {found.length > 0 && <div className="bot-cells">{cells(found.slice(0, 60))}</div>}
          {!found.length && !places.length && <p className="bots-empty"><Mascot pose="shrug" size={72} />{t('bots.home.noResults')}</p>}
        </> : collection ? <>
          {collection.kind === 'season' ? <EventCard event={collection} won={roster.won(collection)} page /> : <Progress collection={collection} roster={roster} />}
          {collection.id === 'legends'
            ? <LegendHall legends={collection.bots} missing={masters.missing} fill={masters.fill} onAdded={masters.replace} card={bot => cells([{ bot, collection }])} />
            : <div className="bot-cells" data-large="">
              {cells([...here].sort((a, b) => Number(!!b.bot.coach) - Number(!!a.bot.coach) || a.bot.elo - b.bot.elo))}
              {collection.id === 'yours' && <Link className="bot-cell" to="/play/bots/yours?train=1">
                <span className="bot-face"><img src="art/yours/train.webp" alt="" loading="lazy" /></span><strong>{t('lobby.trainNewBot')}</strong><small>{t('lobby.trainNewBotDetail')}</small>
              </Link>}
            </div>}
        </> : <>
          <div className="lobby-cards">
            {event && <EventCard event={event} won={roster.won(event)} />}
          </div>
          <nav className="lobby-lists" aria-label={t('phone.collections')}>
            {LISTS.map(name => (
              <Link key={name} to={name === 'everyone' ? '/play/bots' : `/play/bots?list=${name}`} replace preventScrollReset aria-current={list === name ? 'page' : undefined}>
                {t(name === 'everyone' ? 'lobby.everyone' : name === 'countries' ? 'bots.groups.country' : 'bots.groups.theme')}
              </Link>
            ))}
            <Link className="lobby-960" to="/play/960">{t('chess960')}</Link>
          </nav>
          {list === 'everyone' ? NEAR_FIRST.map(name => {
            const picks = roster.byDistance(everyone.filter(({ bot, collection: c }) => !bot.coach && c.id !== 'yours' && roster.levelOf(bot) === name));
            return picks.length > 0 && <Group key={name} title={t(`phone.group.${name}`)} picks={name === 'fair' ? [coach, ...picks] : picks} cells={cells} />;
          }) : list === 'countries' ? <>
            {rows(collections.filter(c => c.kind === 'country').sort((a, b) => a.title.localeCompare(b.title)))}
            {moreCountriesUrl && <a className="lobby-key" href={moreCountriesUrl} target="_blank" rel="noopener noreferrer">{t('bots.home.moreCountries')}</a>}
          </> : rows([...collections.filter(c => c.kind === 'core'), ...collections.filter(c => c.kind === 'theme'),
            // An event that is over stays here with the bots you beat while it was on.
            ...collections.filter(c => c.kind === 'season' && c.status === 'ended' && roster.won(c) > 0)])}
        </>}
      </div>
    </section>
  );
}

/** A country goes back to the countries, and so on. */
const backTo = ({ kind }: BotCollection) => kind === 'season' ? '/play/bots' : `/play/bots?list=${kind === 'country' ? 'countries' : 'collections'}`;

/** How many faces of `size` with a `gap` fit beside each other. */
function useColumns(size: number, gap: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(8);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const measure = () => { if (box.clientWidth) setColumns(Math.max(2, Math.floor((box.clientWidth + gap) / (size + gap)))); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [size, gap]);
  return [ref, columns] as const;
}

/** Everyone as hard as this. Two rows of faces, and the rest on request. */
function Group({ title, picks, cells }: { title: string; picks: readonly BotPick[]; cells: (picks: readonly BotPick[]) => ReactNode }) {
  const { t } = useTranslation('play');
  const [all, setAll] = useState(false);
  const [box, columns] = useColumns(92, 14);
  const shown = all ? picks : picks.slice(0, columns * 2);
  return (
    <section className="lobby-group" aria-label={title}>
      <h2>{title} <span>{picks.length}</span>
        {picks.length > columns * 2 && <button type="button" className="text-button" aria-expanded={all} onClick={() => setAll(!all)}>{t(all ? 'lobby.showFewer' : 'lobby.showAll')}</button>}
      </h2>
      <div className="bot-cells" ref={box}>{cells(shown)}</div>
    </section>
  );
}

/** A country or a collection in a list: who is there for you, and how many you have beaten. */
function CollectionRow({ collection, roster }: { collection: BotCollection; roster: Roster }) {
  const { t } = useTranslation('play');
  const won = roster.won(collection), total = collection.bots.length;
  const picks = roster.byDistance(collection.bots.map((bot): BotPick => ({ bot, collection })));
  const level = picks.filter(({ bot }) => !bot.coach && roster.levelOf(bot) === 'fair').length;
  return (
    <Link className="lobby-row" to={botsPath(collection.id)}>
      <span className="lobby-row-faces">{picks.slice(0, 3).reverse().map(({ bot }) => <BotFace key={bot.id} bot={bot} />)}</span>
      <span className="lobby-row-words">
        <strong>{collection.flag && <Flag code={collection.flag} />}{collection.title}</strong>
        <small>{!total ? t(`bots.home.tileEmpty.${collection.id}`, { defaultValue: '' }) : level ? t('bots.home.atLevel', { count: level }) : t('phone.count', { count: total })}</small>
      </span>
      {total > 0 && <span className="lobby-row-won" data-all={won === total || undefined} aria-label={t('bots.collection.beatenOf', { count: won, total })}>{won}/{total}</span>}
    </Link>
  );
}

/** Under a collection's name: what it is, when its name does not say it, and how many you have beaten. */
function Progress({ collection, roster }: { collection: BotCollection; roster: Roster }) {
  const { t } = useTranslation('play');
  const won = roster.won(collection), total = collection.bots.length;
  return (
    <div className="lobby-progress">
      {collection.kind === 'core' && <p>{t(`bots.collection.blurb.${collection.id}`)}</p>}
      {total > 0 && <span className="lobby-meter"><span className="meter"><i style={{ width: `${Math.round(won / total * 100)}%` }} /></span>{t('bots.collection.beatenOf', { count: won, total })}</span>}
    </div>
  );
}
