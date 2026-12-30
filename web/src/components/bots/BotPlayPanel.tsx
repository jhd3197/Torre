// The chosen bot's panel: who it is, what it is good at, and the game about to start. On a wide screen it lies
// over the stage, on a phone it is the sheet under it. Event bots that are locked (a coming event, or one that
// ended before you beat them) say when they are back.
import { isHosted } from '../../lib/studio';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { coachRating, isPlayable, type Bot } from '../../data/bots';
import { VENEZUELA_FLAG, moveOf, type BotCollection } from '../../data/collections';
import { api } from '../../lib/api';
import type { BotSuggestion } from '../../lib/botSuggestion';
import { START_FEN } from '../../lib/format';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import { botGamesPath } from '../../lib/routes';
import { loadStars, starsKey } from '../../lib/stars';
import { LEVELS, PHASE_ELO_RANGE, PHASES, resumablePlay, type PhaseElo } from '../../lib/storage';
import { startPlay } from '../../lib/botMeasures';
import { useEngines, useGameData } from '../../state/AppData';
import type { MasterInfo } from '../../types';
import { people } from '../immersive/views';
import { Stars } from '../Reward';
import { Segments } from '../Segments';
import { ClockButton } from '../StartButton';
import { Rivalry, RivalOptions } from './Rivalry';
import { adaptiveRating, meetings, requiredStars, type RivalMode } from '../../lib/rivalry';
import { daysUntil } from './EventClock';
import { Flag } from './Flag';
import { Glyph } from '../Glyph';
import { useRookyHelp } from './RookyHelp';
import { Strengths } from './Strengths';
import { sanText } from '../../lib/notation';

const SIDES = ['White', 'Random', 'Black'] as const;
type Side = typeof SIDES[number];

function Pill({ active, onClick, children }: { active: boolean; onClick?: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={active} className={active ? 'selected' : ''} onClick={onClick}>{children}</button>;
}

interface PanelProps {
  bot: Bot;
  suggested?: boolean;
  /** Why this one stands here, when nobody was chosen yet. */
  reason?: BotSuggestion['reason'];
  collection?: BotCollection;
  /** Why the bot can't be played now, if it can't. */
  lock?: 'soon' | 'ended' | null;
  target: number;
  level: number;
  onLevel: (level: number) => void;
}

export function BotPlayPanel({ bot, suggested, reason, collection, lock, target, level, onLevel }: PanelProps) {
  const { t, i18n } = useTranslation('play');
  const navigate = useNavigate();
  const { engineAvailable } = useGameData();
  const { loaded, installed: installedIds } = useEngines();
  // undefined while the registry loads, so Stockfish keeps its old always-playable behavior.
  const installed = loaded ? installedIds : undefined;
  const pieces = usePieceSet();
  const rooky = useRookyHelp(bot);
  const [color, setColor] = useState<Side>('White');
  const [companion, setCompanion] = useState('');
  const [byPhase, setByPhase] = useState(false);
  const [phaseElo, setPhaseElo] = useState<PhaseElo | null>(null);
  const [choice, setChoice] = useState<{ id: string; mode: RivalMode }>();
  useEffect(() => setPhaseElo(null), [bot.id]);

  const unfinished = resumablePlay();
  const playableBot = isPlayable(bot, installed);
  const playable = !lock && playableBot && (bot.engineId && bot.engineId !== 'stockfish' ? true : engineAvailable);
  const stars = loadStars()[starsKey(bot, level, collection)] ?? 0;
  const rival = !!bot.avatar && !bot.coach && collection?.kind !== 'season' && !bot.engineId && !bot.masterId;
  const mode = rival && choice?.id === bot.id && stars >= requiredStars[choice.mode] ? choice.mode : 'classic';
  const elo = bot.coach ? coachRating(target) : mode === 'adaptive' ? adaptiveRating(bot.elo, meetings(bot.id)) : bot.elo;
  // A strength per phase needs a bot that plays at a rating: not Stockfish's skill levels, not a model.
  const phaseable = bot.id !== 'sf18' && !bot.modelId && bot.elo > 0 && playableBot;
  const phases: PhaseElo = phaseElo ?? { opening: elo, middlegame: elo, endgame: elo };
  const season = collection?.kind === 'season' ? collection : undefined;
  // A Venezuelan who moved to this country.
  const move = collection?.movedHere?.includes(bot.id) ? moveOf(bot) : null;
  // "guitarist · Esmeraldas" is a trade and a place. With a move told in full, only the trade is news.
  // Its level already stands beside its name.
  const [trade, place] = (bot.id === 'sf18' ? t('lobby.engineLevel', { level }).split(' · ')[0]
    : bot.avatar || playableBot ? bot.kind : t('lobby.kindDesignPreview', { kind: bot.kind.split(' · ')[0] })).split(' · ');

  function start() {
    if (!playable) return;
    const side = color === 'Random' ? (Math.random() < 0.5 ? 'White' : 'Black') : color;
    const otherEngine = bot.engineId && bot.engineId !== 'stockfish' ? bot.engineId : undefined;
    const help = rooky.starts();
    startPlay({ initialFen: START_FEN, moves: [], playerColor: side === 'White' ? 'white' : 'black', level, result: null,
      ...(bot.id === 'sf18' && companion ? { botName: companion, ...(help.coached ? { practice: true } : {}) } : {}),
      ...(bot.avatar || otherEngine || bot.masterId ? { botId: bot.id } : {}),
      ...(bot.masterId ? { masterId: bot.masterId, elo: bot.elo, botName: bot.name } : {}),
      ...(bot.avatar ? { elo, botName: bot.name } : {}),
      ...(mode !== 'classic' ? { rivalMode: mode } : {}),
      ...(otherEngine ? { engineId: otherEngine, botName: bot.name } : {}),
      ...(bot.modelId ? { modelId: bot.modelId } : {}), ...(bot.nodes ? { nodes: bot.nodes } : {}),
      ...(phaseable && byPhase && mode !== 'adaptive' ? { phaseElo: phases } : {}), ...help,
      // An event bot plays in its costume; a win while the event is on keeps it.
      ...(bot.outfit && bot.avatar ? { outfit: bot.avatar } : {}), ...(season?.status === 'live' ? { event: season.id } : {}),
      ...(bot.regular ? { costume: bot.name } : {}),
      ...(season ? { starsKey: starsKey(bot, level, season) } : {}) }, suggested ? 'suggested' : undefined);
    navigate('/play', { state: { started: Date.now() } });
  }

  const options = <>
    {rival && <RivalOptions mode={mode} stars={stars} onChange={value => setChoice({ id: bot.id, mode: value })} />}
    {bot.id === 'sf18' && people.length > 0 && <label className="travel-choice">{t('view.companion')}
      <select value={companion} onChange={e => setCompanion(e.target.value)}>
        <option value="">{bot.name}</option>
        {people.map(person => <option key={person.id} value={person.name}>{person.name} · {person.home}</option>)}
      </select>
    </label>}
    {phaseable && mode !== 'adaptive' && <>
      <span className="bot-field-label">{t('lobby.strengthByPhase')}</span>
      <Segments>
        <Pill active={!byPhase} onClick={() => setByPhase(false)}>{t('lobby.sameStrength', { elo })}</Pill>
        <Pill active={byPhase} onClick={() => setByPhase(true)}>{t('lobby.perPhase')}</Pill>
      </Segments>
      {byPhase && <div className="bot-phase-sliders">
        {PHASES.map(phase => (
          <label key={phase}>
            <span>{t(`lobby.phases.${phase}`)}</span>
            <input type="range" min={PHASE_ELO_RANGE[0]} max={Math.min(PHASE_ELO_RANGE[1], 2800)} step={50} value={phases[phase]}
              onChange={e => setPhaseElo({ ...phases, [phase]: Number(e.target.value) })} />
            <b>{phases[phase]}</b>
          </label>
        ))}
        <p className="bot-note">{t('lobby.perPhaseNote')}</p>
      </div>}
    </>}
    {playableBot && <Link className="bot-games-link" to={botGamesPath(bot.id)}>{t('lobby.history', { name: bot.name })}</Link>}
  </>;

  return (
    <aside id="bot-setup" className="bot-panel" aria-label={t('lobby.setupLabel')}>
      <div className="bot-who" aria-live="polite">
        <h2>{bot.name}</h2>
        <p className="bot-facts">
          <b>{bot.id === 'sf18' ? t('lobby.level', { level }) : `${elo} Elo`}</b>
          {!move && place && <span>{collection?.flag && <Flag code={collection.flag} />}{place}</span>}
          <span>{trade}</span>
          {move && <><span><Flag code={VENEZUELA_FLAG} />{t('bots.collection.movedFrom', { from: move.from })}</span>
            <span>{collection!.flag && <Flag code={collection!.flag} />}{t('bots.collection.movedTo', { to: move.to })}</span></>}
          {bot.regular && <span>{t('bots.panel.playedBy', { name: bot.regular })}</span>}
          {playableBot && !bot.coach && stars > 0 && <Stars count={stars} size={20} label={t('lobby.bestStars', { count: stars })} />}
        </p>
        {reason && <p className="bot-reason">{t(`suggest.${reason}`)}
          {reason === 'start' && <> <Link to="/story/placement" state={{ fromBots: true }}>{t('story:check.start')}</Link></>}</p>}
      </div>
      {bot.hello && <p className="bot-hello">{bot.hello}</p>}
      <div className="bot-nature">
        {bot.master ? <LegendRecord master={bot.master} /> : bot.id !== 'sf18' && !bot.coach && <Strengths bot={bot} />}
        <p className="bot-desc">{bot.coach ? t('lobby.coachOnNote') : bot.desc}</p>
        {rival && <Rivalry id={bot.id} />}
      </div>
      <div className="bot-match">{lock ? <Locked lock={lock} event={collection!} language={i18n.language} /> : <>
        {bot.id === 'sf18' && <div className="bot-levels"><span className="bot-field-label">{t('lobby.engineStrength')}</span>
          <Segments>{LEVELS.map(l => <Pill key={l} active={level === l} onClick={() => onLevel(l)}>{l}</Pill>)}</Segments></div>}
        <div className="bot-side" role="group" aria-label={t('lobby.playAs')}>{SIDES.map(side => (
          <button key={side} type="button" aria-pressed={color === side} onClick={() => setColor(side)}>
            <span data-both={side === 'Random' || undefined}>{side !== 'Black' && <img src={pieceSrc('K', pieces)} alt="" />}{side !== 'White' && <img src={pieceSrc('k', pieces)} alt="" />}</span>
            {t(`lobby.sides.${side}`)}
          </button>
        ))}</div>
        {rooky.choice}
        {!playable && <p className="bot-note">{isHosted() ? t('game.engineUnavailable') : playableBot ? t('lobby.installStockfish') : t('lobby.designPreview')}</p>}
        {unfinished && unfinished.moves.length > 0 && <p className="bot-note">
          {t('lobby.replace')} <button type="button" className="text-button" onClick={() => navigate('/play')}>{t('lobby.playing')}</button></p>}
        <div className="bot-go">
          <ClockButton disabled={!playable} onClick={start}>{playable ? t('lobby.start') : t('lobby.previewOnly')}</ClockButton>
          <Options>{options}</Options>
        </div>
        {!playableBot && <Link className="bot-games-link" to="/play/bots/engines?bot=sf18">{t('lobby.chooseStockfish')}</Link>}
      </>}</div>
    </aside>
  );
}

/** The rest of the setup, for those who look for it. */
function Options({ children }: { children: ReactNode }) {
  const { t } = useTranslation('play');
  const [open, setOpen] = useState(false);
  const id = useId(), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    // The phone's sheet closes with Escape too: first this, then the sheet.
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key, true); };
  }, [open]);
  return (
    <div className="bot-options" ref={box}>
      <button type="button" className="bot-tune" aria-label={t('bots.panel.more')} title={t('bots.panel.more')} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Glyph name="sliders" size={24} />
      </button>
      {open && <div id={id} className="bot-tuning">{children}</div>}
    </div>
  );
}

/** When an event's bot is back, in place of the game's setup. */
function Locked({ lock, event, language }: { lock: 'soon' | 'ended'; event: BotCollection; language: string }) {
  const { t } = useTranslation('play');
  const when = new Date(event.start!).toLocaleDateString(language, { month: 'long', year: 'numeric' });
  return (
    <div className="bot-locked">
      <strong>{lock === 'ended' ? t('bots.locked.returns', { when }) : event.status === 'later' ? t('bots.events.arrivesMonth', { when }) : t('bots.locked.soon', { count: daysUntil(event.start!) })}</strong>
      <span>{t(lock === 'soon' ? 'bots.locked.soonNote' : 'bots.locked.endedNote')}</span>
    </div>
  );
}

/** Training a bot from your games: designed, not connected yet. */
export function BotTraining({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('play');
  const navigate = useNavigate();
  const { archive } = useGameData();
  return (
    <aside id="bot-setup" className="bot-training" aria-label={t('lobby.trainBot')}>
      <h2>{t('lobby.trainBot')}</h2>
      <p>{t('lobby.trainingIntro')}</p>
      <div className="bot-training-source"><Trans t={t} i18nKey="lobby.trainingSource" count={archive.total} components={{ strong: <strong /> }} /></div>
      <p>{t('lobby.trainingNote')}</p>
      <button type="button" className="lobby-key" disabled>{t('lobby.trainingNotConnected')}</button>
      <button type="button" className="lobby-key" onClick={() => navigate('/play/bots/engines?bot=sf18')}>{t('lobby.playStockfishInstead')}</button>
      <button type="button" className="lobby-key" onClick={onClose}>{t('lobby.close')}</button>
    </aside>
  );
}

/** A legend's results in their games, and (once their book is read) the first moves they favour. */
function LegendRecord({ master }: { master: MasterInfo }) {
  const { t } = useTranslation('play');
  const [profile, setProfile] = useState<MasterInfo | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setProfile(null);
    setFailed(false);
    // Reading the book also warms it, so the first move of the game is instant.
    api<{ master: MasterInfo }>('api/masters/prepare', { id: master.id })
      .then(data => { if (live) setProfile(data.master); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [master.id]);
  const decided = master.wins + master.draws + master.losses || 1;
  const rows: [string, number, string][] = [[t('legend.wins'), master.wins, 'wins'], [t('legend.draws'), master.draws, 'draws'], [t('legend.losses'), master.losses, 'losses']];
  return (
    <div className="legend-record">
      {rows.map(([label, count, kind]) => (
        <div className="bot-style" key={label}><span>{label}</span>
          <i><b className={`record-${kind}`} style={{ width: `${Math.round(count / decided * 100)}%` }} /></i><small>{Math.round(count / decided * 100)}%</small></div>
      ))}
      <p className="legend-openings">{profile
        ? <>{t('legend.favourite')} <b>{profile.openings?.white.map(([san, share]) => `1.${sanText(san)} ${share}%`).join(' · ')}</b></>
        : failed ? t('legend.unreadable') : t('legend.reading', { count: master.games, games: master.games.toLocaleString() })}</p>
    </div>
  );
}
