// The step before a match of your own: two players face each other on the stage, and everyone else stands on the shelf
// in front of it. A tap puts a figure on the stage; the sides take turns. Whatever else can be set is behind "More choices".
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Duel } from './Duel';
import { aiModel, describeSeat, effortsFor, engineOf, everyone, ratable, RATINGS, seated, shelfOf, type Face, type FaceGroup, type Roster, type Seat, type SeatView } from './players';
import { Theatre } from './Theatre';
import { Mascot } from '../Reward';
import { Segments } from '../Segments';
import { formatNumber } from '../../lib/format';
import { eloForNodes, NODE_LEVELS } from '../../lib/nodeStrength';
import { motionReduced } from '../../lib/settings';
import type { ArenaAiEffort, ArenaSettings } from '../../types';

/** What the server takes (arena.py). */
const GAME_COUNTS = [1, 2, 4, 10, 20, 50] as const;
const MOVETIMES = [0.1, 0.3, 1, 3] as const;
/** The harness's help levels (arena.AI_LEVELS). */
const AI_LEVELS = [0, 1, 2, 3, 4, 5] as const;
/** Dollar caps on what the AI players may spend in a match; 0 is no cap. */
const COST_CAPS = [5, 20, 50, 0] as const;

const SIDES = ['white', 'black'] as const;
type Seats = [Seat, Seat];

export function Choose({ roster, seats, onSeats, settings, onSettings, starting, error, onStart, back, children }: {
  roster: Roster;
  seats: Seats;
  onSeats: (seats: Seats) => void;
  settings: ArenaSettings;
  onSettings: (settings: ArenaSettings) => void;
  starting: boolean;
  error: string | null;
  onStart: () => void;
  /** The way back to the match that is still open. */
  back?: ReactNode;
  /** More for the sheet behind "More choices". */
  children?: ReactNode;
}) {
  const { t } = useTranslation('arena');
  // Whose turn it is to be chosen, and who was chosen last: Rooky says something about that one.
  const [turn, setTurn] = useState<0 | 1>(0);
  const [latest, setLatest] = useState<0 | 1>(0);
  const [more, setMore] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (more) sheet.current?.scrollIntoView?.({ block: 'nearest', behavior: motionReduced() ? 'auto' : 'smooth' });
  }, [more]);
  const views = seats.map(seat => describeSeat(seat, roster, t)) as [SeatView, SeatView];
  const hasAi = views.some(view => view.kind === 'ai');
  // A host may count the matches with its AI models. Each is one game, and without one left there is none to start.
  const allowance = hasAi ? roster.allowance : undefined;
  const ready = views.every(view => view.kind !== null) && allowance?.left !== 0;
  const setSeat = (index: 0 | 1, seat: Seat) => onSeats(index ? [seats[0], seat] : [seat, seats[1]]);
  const pick = (key: string) => {
    setSeat(turn, seated(seats[turn], key, roster, seats[1 - turn], views[1 - turn].rating));
    setLatest(turn);
    setTurn(turn ? 0 : 1);
  };
  return (
    <section className="arena-hall choosing" aria-labelledby="arena-who">
      <Theatre closed="shut" front={<>
        <Shelf roster={roster} seats={seats} turn={turn} onPick={pick} />
        <div className="hall-deck own-deck">
          <div className="hall-line">
            <Mascot pose={error ? 'sheepish' : 'neutral'} size={84} />
            {error ? <p role="alert">{error}</p> : allowance?.left === 0 ? <p>{t('own.leftNone')}</p>
              : <p>{views[latest].about}{allowance && <small>{t('own.left', { count: allowance.left })}</small>}</p>}
          </div>
          {back}
          <button type="button" className="button" aria-expanded={more} aria-controls="arena-more" onClick={() => setMore(!more)}>{t('own.more')}</button>
          <button type="button" className="button primary own-start" disabled={!ready || starting} onClick={onStart}>{t(starting ? 'starting' : 'start')}</button>
        </div>
        <div id="arena-more" className="own-sheet" ref={sheet} hidden={!more}>
          {more && <>
            <div className="arena-settings">
              {([0, 1] as const).map(index => <Strength key={index} side={t(`games.${SIDES[index]}`)} seat={seats[index]} view={views[index]} roster={roster} onChange={seat => setSeat(index, seat)} />)}
            </div>
            <MatchSettings settings={settings} onChange={onSettings} single={!!allowance} spends={hasAi && roster.aiPolicy === 'own'} />
            {children}
          </>}
        </div>
      </>}>
        <Duel sides={views.map((view, index) => ({
          name: view.name, figure: view.figure, detail: view.detail, picked: turn === index, onPick: () => { setTurn(index as 0 | 1); setLatest(index as 0 | 1); },
        })) as Parameters<typeof Duel>[0]['sides']}>
          <h1 id="arena-who">{t('own.who')}</h1>
          <Odds views={views} games={allowance ? 1 : settings.games} />
        </Duel>
      </Theatre>
    </section>
  );
}

/** Who is the favorite, from the two ratings, before a move is played. */
function Odds({ views: [a, b], games }: { views: [SeatView, SeatView]; games: number }) {
  const { t } = useTranslation('arena');
  if (!a.kind || !b.kind) return null;
  if (a.rating === null || b.rating === null) return <p>{t('predict.unknown')}</p>;
  const share = 1 / (1 + 10 ** ((b.rating - a.rating) / 400));
  const gap = Math.abs(a.rating - b.rating);
  return (
    <>
      <div className="hall-swing" role="img" aria-label={t('predict.label', { first: a.name, second: b.name, a: (share * games).toFixed(1), b: ((1 - share) * games).toFixed(1) })}>
        <span style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <p>{gap < 20 ? t('predict.even') : t('predict.gap', { name: share >= 0.5 ? a.name : b.name, points: gap })}</p>
    </>
  );
}

/** Everyone who is not on the stage. The best known stand in front; the rest come out on request, in groups. */
function Shelf({ roster, seats, turn, onPick }: { roster: Roster; seats: Seats; turn: 0 | 1; onPick: (key: string) => void }) {
  const { t } = useTranslation('arena');
  const [all, setAll] = useState(false);
  const groups = everyone(roster);
  // Out of the long list the choice leads back up to the stage, where it now stands.
  const choose = (key: string) => {
    onPick(key);
    if (!all) return;
    setAll(false);
    window.scrollTo?.({ top: 0, behavior: motionReduced() ? 'auto' : 'smooth' });
  };
  const face = ({ key, name, figure, detail }: Face) => {
    const seat = SIDES[seats.findIndex(taken => taken.key === key)];
    return (
      <li key={key}>
        <button type="button" className="shelf-face" data-seat={seat} aria-pressed={!!seat} onClick={() => choose(key)}>
          <img src={figure ?? 'art/pieces/white-knight.webp'} alt="" width="360" height="480" loading="lazy" />
          <span>{name}{detail && <small>{detail}</small>}</span>
        </button>
      </li>
    );
  };
  const heading = ({ kind, era, provider }: FaceGroup) => (era ? t('setup.legendEra', { era: t(`setup.eras.${era}`) })
    : kind === 'engines' ? t('setup.engines') : kind === 'models' ? t('setup.humanLike')
    : !provider ? t('setup.aiModels')
    : `${t('setup.aiProvider', { provider: roster.aiPolicy === 'host' ? t('setup.aiIncluded') : provider.name })}${provider.has_key ? '' : `, ${t('setup.aiNoKey')}`}`);
  return (
    <div className="shelf" role="group" aria-label={t(turn ? 'own.pickBlack' : 'own.pickWhite')} data-all={all ? '' : undefined}>
      <div className="shelf-head">
        <h2>{t(turn ? 'own.pickBlack' : 'own.pickWhite')}</h2>
        <button type="button" className="button" aria-expanded={all} onClick={() => setAll(!all)}>{t(all ? 'own.fewer' : 'own.everyone')}</button>
      </div>
      {!all ? <ul>{shelfOf(roster).map(face)}</ul> : groups.map(group => (
        <section key={group.id} aria-label={heading(group)}>
          <h3>{heading(group)}</h3>
          <ul>{group.faces.map(face)}</ul>
        </section>
      ))}
      {all && roster.aiPolicy === 'own' && <AnyModel current={aiModel(seats[turn].key) ?? ''} onPick={choose} />}
    </div>
  );
}

/** Any other AI model, typed as Prompture names it ("ollama/llama3.2:3b"). */
function AnyModel({ current, onPick }: { current: string; onPick: (key: string) => void }) {
  const { t } = useTranslation('arena');
  return (
    <form className="shelf-model" onSubmit={event => {
      event.preventDefault();
      const model = String(new FormData(event.currentTarget).get('model') ?? '').trim();
      if (model.includes('/')) onPick(`ai:${model}`);
    }}>
      <label htmlFor="arena-model">{t('setup.aiModelLabel')}</label>
      <input id="arena-model" name="model" placeholder={t('setup.aiModelPlaceholder')} defaultValue={current} />
      <button type="submit" className="button">{t('setup.aiSeat')}</button>
    </form>
  );
}

/** What can be set for one side: how strong an engine plays, or how much a language model is helped, how long it thinks
 *  and what it may answer. */
function Strength({ side, seat, view, roster, onChange }: { side: string; seat: Seat; view: SeatView; roster: Roster; onChange: (seat: Seat) => void }) {
  const { t } = useTranslation('arena');
  const engine = engineOf(seat, roster), model = aiModel(seat.key);
  const efforts = model ? effortsFor(roster, model) : [];
  if (engine) return (
    <label className="arena-choice"><span>{t('own.strengthOf', { side, name: view.name })}</span>
      {/* A rating (UCI_Elo / Skill Level) or a node budget per move ("n800"): any engine can be node-limited. */}
      <select value={seat.nodes ? `n${seat.nodes}` : seat.elo} onChange={({ target: { value } }) =>
        onChange(value.startsWith('n') ? { ...seat, elo: 0, nodes: Number(value.slice(1)) } : { ...seat, elo: Number(value), nodes: undefined })}>
        {ratable(engine) ? <optgroup label={t('setup.ratings')}>
          {RATINGS.map(rating => <option key={rating} value={rating}>{rating ? t('setup.rating', { elo: rating }) : t('setup.fullStrength')}</option>)}
        </optgroup> : <option value={0}>{t('setup.fullStrength')}</option>}
        <optgroup label={t('setup.nodeLimit')}>
          {NODE_LEVELS.map(nodes => <option key={nodes} value={`n${nodes}`}>
            {engine.type === 'neural' ? t('setup.nodes', { nodes: formatNumber(nodes) }) : t('setup.nodesRated', { nodes: formatNumber(nodes), elo: eloForNodes(nodes) })}
          </option>)}
        </optgroup>
      </select>
    </label>
  );
  if (!model) return null;
  return (
    <>
      <label className="arena-choice"><span>{t('own.helpOf', { side, name: view.name })}</span>
        <select value={seat.level ?? 1} onChange={event => onChange({ ...seat, level: Number(event.target.value) })}>
          {AI_LEVELS.map(level => <option key={level} value={level}>{t(`setup.aiLevels.${level}`)}</option>)}
        </select>
      </label>
      {efforts.length > 0 && (
        <label className="arena-choice"><span>{t('own.thinkingOf', { side, name: view.name })}</span>
          <select value={seat.effort ?? ''} onChange={event => onChange({ ...seat, effort: (event.target.value || undefined) as ArenaAiEffort | undefined })}>
            <option value="">{t('setup.aiEffortDefault')}</option>
            {efforts.map(effort => <option key={effort} value={effort}>{t(`setup.aiEfforts.${effort}`)}</option>)}
          </select>
        </label>
      )}
      <label className="arena-choice"><span>{t('own.answersOf', { side, name: view.name })}</span>
        <select value={seat.answers ?? 'listed'} onChange={event => onChange({ ...seat, answers: event.target.value === 'free' ? 'free' : undefined })}>
          <option value="listed">{t('own.answersListed')}</option>
          <option value="free">{t('own.answersFree')}</option>
        </select>
      </label>
    </>
  );
}

function MatchSettings({ settings, onChange, single, spends }: {
  settings: ArenaSettings;
  onChange: (settings: ArenaSettings) => void;
  /** Only one game can be played. */
  single: boolean;
  /** An AI model plays, and your own key pays for it. */
  spends: boolean;
}) {
  const { t } = useTranslation('arena');
  // How games are paired and counted says nothing about a single one.
  const hints = [!single && t({ start: 'setup.startHint', varied: 'setup.variedHint', book: 'setup.bookHint' }[settings.openings]), !single && settings.sprt && t('setup.sprtHint'), spends && t('setup.aiHint')].filter(Boolean);
  return (
    <>
      <div className="arena-settings">
        {!single && <Choice label={t('setup.games')} options={GAME_COUNTS.map(count => [count, String(count)])} value={settings.games} onChange={games => onChange({ ...settings, games })} />}
        <Choice label={t('setup.movetime')} options={MOVETIMES.map(seconds => [seconds, t('setup.seconds', { seconds: formatNumber(seconds) })])} value={settings.movetime} onChange={movetime => onChange({ ...settings, movetime })} />
        <Choice label={t('setup.openings')} options={[['start', t('setup.openingsStart')], ['varied', t('setup.openingsVaried')], ['book', t('setup.openingsBook')]]} value={settings.openings} onChange={openings => onChange({ ...settings, openings })} />
        <Choice label={t('setup.pace')} options={[['watch', t('setup.paceWatch')], ['fast', t('setup.paceFast')]]} value={settings.pace} onChange={pace => onChange({ ...settings, pace })} />
        {!single && <Choice label={t('setup.sprt')} options={[['off', t('setup.sprtOff')], ['on', t('setup.sprtOn')]]} value={settings.sprt ? 'on' : 'off'} onChange={sprt => onChange({ ...settings, sprt: sprt === 'on' })} />}
        {spends && <Choice label={t('setup.costCap')} options={COST_CAPS.map(cap => [cap, cap ? `$${cap}` : t('setup.costCapNone')])} value={settings.costCap ?? 0} onChange={costCap => onChange({ ...settings, costCap })} />}
      </div>
      {hints.length > 0 && <p className="arena-hint">{hints.join(' ')}</p>}
    </>
  );
}

function Choice<T extends string | number>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="arena-choice" role="group" aria-label={label}>
      <span>{label}</span>
      <Segments>
        {options.map(([option, text]) => (
          <button key={String(option)} type="button" aria-pressed={option === value} className={option === value ? 'selected' : ''} onClick={() => onChange(option)}>{text}</button>
        ))}
      </Segments>
    </div>
  );
}
