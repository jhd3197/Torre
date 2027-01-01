// The page after a game. It takes the whole screen: the two players and how it ended, then one big thing to do
// next. On a phone everything fits without scrolling; a computer has room for how you played (styles/_over.scss).
import '../../styles/_over.scss';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { eventTitle } from '../../data/collections';
import type { Bot } from '../../data/bots';
import { chatLine } from '../../data/botChatter';
import { STORY_CHAPTERS } from '../../data/story';
import { usePosition } from '../../hooks/useChess';
import { useShort, useStacked } from '../../hooks/usePhone';
import { badgeImage, TIER_NAMES, type AwardGain } from '../../lib/awards';
import { storyLine, storyOf } from '../../lib/commentary';
import { formatNumber, sideToMove } from '../../lib/format';
import type { ReviewPay } from '../../lib/gameReview';
import { gradeIcon } from '../../lib/grades';
import { sanText } from '../../lib/notation';
import { figureSrc } from '../../lib/pieces';
import { motionReduced } from '../../lib/settings';
import { FULL_GAME_MOVES, outcomeFor, starCount, starGoals } from '../../lib/stars';
import type { PlaySave } from '../../lib/storage';
import type { RivalMode } from '../../lib/rivalry';
import type { Climb } from '../../lib/week';
import { BotReport, DrawRule, reviewPoint, useBotReport, type BotReportData } from '../BotReport';
import { BotDifficultyVote } from '../bots/BotDifficultyVote';
import { Rivalry } from '../bots/Rivalry';
import { useMoment, type Moment } from '../bots/SecondChance';
import type { ReviewPoint } from '../bots/TurningPoint';
import { useRecapInvitation } from '../bots/useRecapInvitation';
import { Dialog } from '../Dialog';
import { Glyph } from '../Glyph';
import { NavIcon } from '../NavIcon';
import { OpponentFace } from '../OpponentFace';
import { MoreMenu } from '../PageTools';
import { PlayerFace } from '../PlayerFace';
import { displayName, lookOf } from '../ranking/standings';
import { Star, Stars } from '../Reward';
import { MoveTally } from '../ReviewSummary';
import { ClockButton } from '../StartButton';
import { useChapterAdvance } from '../story/useChapterAdvance';
import { Front, Place, useCast, useTold, type Figure, type Trip } from './stage';

const ENDED = { win: 'won', draw: 'drew', loss: 'lost' } as const;
const LEARN = '/play/bots/always?bot=coach-rooky';

/** Games whose page has already made its entrance, and those whose review has already moved the list. */
const entered = new Set<string>(), moved = new Set<string>();
const first = (seen: Set<string>, id: string) => !!id && !seen.has(id) && !!seen.add(id);

/** A page over everything else. What lies under it can't be reached, by eye, by key or by a screen reader. */
export function FullPage({ className, labelledBy, children, ...rest }: { className: string; labelledBy: string; children: ReactNode; [data: `data-${string}`]: string | undefined }) {
  useLayoutEffect(() => {
    document.documentElement.classList.add('over-on');
    return () => document.documentElement.classList.remove('over-on');
  }, []);
  return createPortal(<main className={`over ${className}`} aria-labelledby={labelledBy} {...rest}>{children}</main>, document.body);
}

export interface GameOverProps {
  game: PlaySave; result: string; bot?: Bot; botName: string; picture: string;
  /** It ended a moment ago, on this screen. */
  fresh: boolean;
  newlySaved: boolean;
  /** The chapter a boss's defeat has opened. */
  openedChapter: number | null;
  /** You came back for the move that would have saved the game: it opens at once. */
  resumeMove: boolean;
  rival: string | null; unlocked: RivalMode | null; improved: boolean;
  kept: { event: string; count: number; need: number; crest: boolean } | null;
  gains: AwardGain[]; climb: Climb | null;
  /** What going over the game pays. */
  pay: ReviewPay | null;
  review: { to: string; state: object } | null;
  trip: Trip;
  /** Sharing the game, once it is saved. */
  share?: ReactNode;
  onTry: (point: ReviewPoint | Moment) => void;
  onRematch: () => void; onRetry: (fen: string) => void; onTakeBack: () => void; onCopyPgn: () => void; onLobby: () => void;
}

export function GameOver(props: GameOverProps) {
  const { game, result, bot, botName, picture, gains, climb, pay, onTry, resumeMove } = props;
  const { t } = useTranslation('play');
  const phone = useStacked(), short = useShort();
  const id = game.gameId ?? '';
  const [fresh] = useState(() => props.fresh && first(entered, id));
  const [gained] = useState(() => !!pay?.paid && first(moved, id));
  const [details, setDetails] = useState(false);
  const outcome = outcomeFor(result, game.playerColor);
  const yourMoves = Math[sideToMove(game.initialFen) === game.playerColor ? 'ceil' : 'floor'](game.moves.length / 2);
  const { board, current } = usePosition(game.initialFen, game.moves);
  const ending = game.resigned || !current ? undefined : board?.termination;
  const last = game.moves.at(-1);
  const report = useBotReport(game, true), moment = useMoment(game, true), point = reviewPoint(report);
  const cast = useCast({ game, bot, picture, outcome });
  const told = useTold({ game, bot, outcome, trip: props.trip, fresh, phone });
  const recap = useRecapInvitation(props.newlySaved && yourMoves > 0);
  useEffect(() => { if (resumeMove && moment) onTry(moment); }, [resumeMove, moment, onTry]);

  const title = outcome === 'win' ? t('result.won') : outcome === 'draw' ? t('result.draw')
    : game.resigned ? t('result.resigned') : t('result.botWon', { name: botName });
  const how = game.resigned ? t('over.afterMoves', { count: yourMoves })
    : ending === 'checkmate' && last ? t('over.mate', { move: last.san.replace('#', '') })
      : ending ? t(`arena:endings.${ending.replace(/ /g, '_')}`, { defaultValue: ending }) : '';
  const line = outcome === 'win' ? bot?.lose : outcome === 'loss' ? bot?.win
    : bot?.voice && !bot.coach ? chatLine(bot.voice, 'draw', game.moves.length) : undefined;
  const says = told.says ?? (line && bot ? { name: bot.name, text: line } : undefined);
  const stars = game.coached ? null : starCount(starGoals(result, game.playerColor, yourMoves));

  const scene = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), heading = useRef<HTMLHeadingElement>(null);
  const fit = useRef(() => {});
  fit.current = () => { if (scene.current && sheet.current) arrange(scene.current, sheet.current, cast, phone); };
  useLayoutEffect(() => fit.current());
  useEffect(() => {
    const again = () => fit.current();
    window.addEventListener('resize', again);
    let live = true;
    void document.fonts?.ready.then(() => { if (live) again(); });
    return () => { live = false; window.removeEventListener('resize', again); };
  }, []);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  const draw = outcome === 'draw' && ending && <DrawRule termination={ending} move={board?.drawMove ? sanText(board.drawMove) : undefined} />;
  const news = [...awardRows(gains, t), ...(told.news ?? []), ...noteRows(props, t)];
  const tries = [
    moment && { key: 'moment', icon: gradeIcon(moment.goal === 'defend' ? 'blunder' : 'miss'), title: t(`turning.${moment.goal}`), fen: moment.fen, open: () => onTry(moment) },
    point && point.fen !== moment?.fen && { key: 'point', icon: gradeIcon(point.class), title: t('turning.open', { san: point.san }), fen: point.fen, open: () => onTry(point) },
  ].filter(row => !!row).map(row => (
    <button key={row.key} type="button" className="o-row" onClick={row.open}>
      <img src={row.icon} alt="" width="38" height="38" />
      <span><strong>{row.title}</strong><small>{t('over.fromGame', { move: row.fen.split(' ')[5] })}</small></span>
      <b className="o-try">{t('over.try')}</b>
    </button>
  ));
  const place = climb && <WeekRow key="week" climb={climb} pay={pay} />;
  const tip = told.tip && <section className="o-tip" data-drop="4">
    <img src={told.tip.picture} alt="" width="56" height="56" /><p><strong>{told.tip.name}</strong>{told.tip.text}</p>
  </section>;
  const list = (rows: ReactNode[]) => rows.length > 0 && <ul className="o-rows">{rows.map((row, i) => <li key={i}>{row}</li>)}</ul>;
  const actions = <Actions {...props} outcome={outcome} told={told} report={report} phone={phone} />;
  const menu = <>
    {told.lead && told.other && props.review && <button type="button" role="menuitem" onClick={props.onRematch}>{t('result.rematch')}</button>}
    {told.menu}
    {props.share}
    <button type="button" role="menuitem" onClick={props.onCopyPgn}>{t('game.copyPgn')}</button>
    {outcome === 'loss' && !game.coached && <Link role="menuitem" to={LEARN} state={{ setup: true }}>{t('suggest.coach')}</Link>}
    <button type="button" role="menuitem" onClick={() => setDetails(true)}>{t('over.details')}</button>
  </>;

  return (
    <FullPage className={[phone ? 'phone' : 'pc', fresh && 'fresh', gained && 'gained'].filter(Boolean).join(' ')} labelledBy="over-title"
      data-mood={outcome === 'loss' ? 'low' : 'high'} data-outcome={outcome}>
      {phone || short ? <button type="button" className="o-back" aria-label={told.back?.label ?? t('over.back')} onClick={told.back?.run ?? props.onLobby}><NavIcon to="previous" size={24} /></button>
        : <button type="button" className="o-back" onClick={told.back?.run ?? props.onLobby}>{told.back?.label ?? t('over.opponents')}</button>}
      <div className="o-more"><MoreMenu label={t('games:game.more')}>{menu}</MoreMenu></div>
      <div className="o-scene" ref={scene}>
        <Place game={game} bot={bot} />
        <div className="o-head">
          <h1 id="over-title" tabIndex={-1} ref={heading} className={title.length > 11 ? 'long' : undefined}>{title}</h1>
          {how && <p className="o-how">{how}</p>}
          <div className="o-won" role="status">{stars != null && <Stars count={stars} size={phone ? 46 : 84} />}</div>
        </div>
        <Person figure={cast.you} className="o-person you" />
        <Person figure={cast.them} className="o-person them" />
        <Front />
        {says && <p className="o-bubble"><strong>{says.name}</strong>{says.text}</p>}
        {fresh && outcome === 'win' && !motionReduced() && <Confetti />}
      </div>
      <div className="o-sheet" ref={sheet}>
        {phone ? <>
          {draw}
          {list([news[0], place || tries[0], !news.length && !draw && recap].filter(Boolean).slice(0, 2))}
        </> : <div className="o-info">
          {report !== null && <Played report={report} game={game} botName={botName} bot={bot} picture={picture}
            words={report?.evals ? storyLine(storyOf(report.evals, outcome === 'draw' ? 'draw' : result === '1-0' ? 'white' : 'black') ?? 'balanced', ENDED[outcome], id)
              : t('report.loading', { name: botName })} />}
          {draw && <section data-drop="6"><h2>{t('over.whyDraw')}</h2>{draw}</section>}
          {tip}
          {climb && <WeekList climb={climb} pay={pay} />}
          {news.length > 0 && <div data-drop="5">{list(news)}</div>}
          {tries.length > 0 && <section data-drop="3">{!climb && <h2>{t('over.again')}</h2>}{list(climb ? tries.slice(0, 1) : tries)}</section>}
          {recap && <div data-drop="1">{recap}</div>}
        </div>}
        {actions}
      </div>
      <Dialog id="over-details" label={t('over.details')} open={details} onClose={() => setDetails(false)} lightDismiss>
        <header><h2>{t('over.details')}</h2>
          <button type="button" className="icon-button" aria-label={t('result.close')} onClick={() => setDetails(false)}><Glyph name="cross" size={22} /></button></header>
        {phone && tip}
        {stars != null && <ul className="result-goals">{starGoals(result, game.playerColor, yourMoves).map(goal => (
          <li key={goal.id} className={goal.earned ? 'earned' : undefined}><Star earned={goal.earned} size={24} />{t(`result.goals.${goal.id}`, { moves: FULL_GAME_MOVES })}</li>
        ))}</ul>}
        {game.coached && <p>{t('coach.practiceGame', { count: game.takebacks ?? 0 })}</p>}
        {props.rival && <Rivalry id={props.rival} brief />}
        {report === undefined && <p>{t('report.loading', { name: botName })}</p>}
        {report?.grades && <MoveTally counts={report.grades.you} />}
        {report && <BotReport report={report} botName={botName} onRetry={props.onRetry} open />}
        {props.fresh && <BotDifficultyVote game={game} />}
      </Dialog>
    </FullPage>
  );
}

type T = ReturnType<typeof useTranslation<'play'>>['t'];

function awardRows(gains: AwardGain[], t: T) {
  const [gain, ...more] = gains;
  if (!gain) return [];
  return [<Link key="award" className="o-row" to={more.length ? '/awards' : `/awards/${gain.id}`}>
    <img src={badgeImage(gain.id, gain.tier)} alt="" width="38" height="38" />
    <span><strong>{t('over.award', { title: gain.title })}</strong>
      <small>{more.length ? t('over.moreAwards', { count: more.length }) : gain.tier === 'unlocked' ? t('result.awardUnlocked') : t('result.tierReached', { tier: TIER_NAMES[gain.tier] })}</small></span>
  </Link>];
}

function noteRows({ unlocked, improved, kept, botName }: GameOverProps, t: T) {
  const note = (key: string, icon: string, text: string) => <div key={key} className="o-row"><img src={icon} alt="" width="38" height="38" /><span><strong>{text}</strong></span></div>;
  return [
    kept && note('kept', 'art/ui3d/victory.webp', kept.crest ? t('result.eventCrest', { title: eventTitle(kept.event) })
      : t('result.eventKept', { name: botName, title: eventTitle(kept.event), count: kept.count, need: kept.need })),
    unlocked && note('unlocked', 'art/ui3d/unlocked.webp', t('rivalry.unlocked', { mode: t(`rivalry.names.${unlocked}`) })),
    improved && note('best', 'art/ui3d/achievement.webp', t('result.newBest', { name: botName })),
  ].filter(row => !!row);
}

function Person({ figure, className }: { figure: Figure; className: string }) {
  return <div className={className}><img src={figure.src} alt="" width={figure.width} height={figure.height} /></div>;
}

const PAPER = ['gold', 'red', 'green', 'cream', 'blue'];
const Confetti = () => <>{Array.from({ length: 26 }, (_, i) => <i key={i} className="o-bit" data-paper={PAPER[i % 5]} aria-hidden="true" style={{
  left: `${(i * 37) % 100}%`, '--t': `${1.9 + (i * 7 % 10) / 8}s`, '--d': `${.3 + (i * 13 % 10) / 12}s`, '--x': `${(i * 29 % 90) - 45}px`, '--r': `${(i * 97 % 900) - 300}deg`,
} as React.CSSProperties} />)}</>;

/** Learning has its own colour and its own helper, so it never looks like one more way to play. */
function ReviewLink({ review, pay, sub, big }: { review: { to: string; state: object }; pay: ReviewPay | null; sub?: string; big?: boolean }) {
  const { t } = useTranslation('play');
  const label = t('result.review'), gift = pay && (pay.paid || pay.points > 0) ? t(pay.paid ? 'over.reviewed' : 'over.reviewPays', { count: pay.points }) : '';
  return <Link className={big ? 'o-rev big' : 'o-rev'} {...review} aria-label={[label, sub, gift].filter(Boolean).join('. ')}>
    <img src="art/mascot/small/magnify.webp" alt="" width="52" height="52" />
    <span>{label}{sub && <small>{sub}</small>}</span>
    {gift && pay && <span className={pay.paid ? 'o-gift got' : 'o-gift'}><b>+{pay.points}</b>{pay.paid && <Glyph name="check" size={16} />}</span>}
  </Link>;
}

/** What to do next: one big thing, then two smaller ones. */
function Actions({ game, botName, review, pay, openedChapter, told, outcome, report, onRematch, onLobby, onTakeBack }: GameOverProps & {
  told: ReturnType<typeof useTold>; outcome: keyof typeof ENDED; report: BotReportData | null | undefined; phone: boolean;
}) {
  const { t } = useTranslation('play');
  const { t: story } = useTranslation('story');
  const chapter = openedChapter === null ? undefined : STORY_CHAPTERS[openedChapter];
  const chapterPath = useChapterAdvance(chapter);
  const boss = !game.event && !game.coached && STORY_CHAPTERS.some(c => c.bossBotId === game.botId);
  const accuracy = report?.overall.you?.accuracy;
  const sub = accuracy == null ? undefined : t('report.accuracyTip', { percent: Math.round(accuracy) });
  const learn = (big?: boolean) => review && <ReviewLink review={review} pay={pay} sub={sub} big={big} />;
  const again = <button type="button" onClick={onRematch}><span>{t('result.rematch')}</span>{' '}<small>{botName}</small></button>;
  const forward = outcome === 'win' || !!chapter;
  const onward = boss && <Link className={forward ? 'o-go' : undefined} to={chapterPath}>{chapter ? story('chapter.opened', { title: chapter.title }) : story('page.return')}</Link>;
  // A boss still standing is played again first, unless the first star has opened the road already.
  const lead = told.lead ?? (forward && onward);
  const other = told.other ?? (onward && !lead ? onward : outcome === 'loss' && !game.coached ? <Link to={LEARN} state={{ setup: true }}>{t('suggest.coach')}</Link>
    : game.coached && outcome !== 'win' ? <button type="button" onClick={onTakeBack}>{t('coach.takeBack')}</button>
      : <button type="button" onClick={onLobby}>{t('result.anotherOpponent')}</button>);
  const two = (a: ReactNode, b: ReactNode, withReview = false) => <div className={withReview && review ? 'o-two with-rev' : 'o-two'}>{a}{b}</div>;
  return <div className="o-act">{
    lead ? <>{lead}{two(learn() || other, told.other && review ? told.other : again, true)}</>
      : game.coached && review ? <>{learn(true)}{two(again, other)}</>
        : <><ClockButton onClick={onRematch}>{t('result.rematch')}</ClockButton>{review ? two(learn(), other, true) : <div className="o-one">{other}</div>}</>
  }</div>;
}

/** Both players, side by side: how well they played and who plays like that. */
function Played({ report, game, botName, bot, picture, words }: { report: BotReportData | undefined; game: PlaySave; botName: string; bot?: Bot; picture: string; words: string }) {
  const { t } = useTranslation('play');
  const rated = !report || report.rating?.you != null || report.rating?.bot != null;
  const line = (who: 'you' | 'bot', face: ReactNode, name: string) => {
    const accuracy = report?.overall[who]?.accuracy;
    return <tr>
      <td className="o-face">{face}</td><th scope="row">{name}</th>
      <td className="o-bar" data-me={who === 'you' || undefined}>{accuracy != null && <i style={{ width: `${accuracy}%` }} />}</td>
      <td>{report ? accuracy == null ? '–' : `${Math.round(accuracy)}%` : <i className="o-wait" />}</td>
      {rated && <td>{report ? report.rating?.[who] ?? '–' : <i className="o-wait" />}</td>}
    </tr>;
  };
  return <section aria-busy={!report || undefined}>
    <h2>{t('over.played')}</h2>
    <table className="o-played">
      <thead><tr><td /><td /><td /><th scope="col">{t('games:game.gradeTable.accuracy')}</th>{rated && <th scope="col" title={t('games:summary.ratingNote')}>{t('over.playedLike')}</th>}</tr></thead>
      <tbody>
        {line('you', <PlayerFace className="player-face" size={36}><img src={figureSrc(game.playerColor, 'king')} alt="" width="36" height="36" /></PlayerFace>, t('report.you'))}
        {line('bot', bot?.avatar ? <OpponentFace bot={bot.id} size={36} /> : <img src={picture} alt="" width="36" height="36" />, botName)}
      </tbody>
    </table>
    <p data-drop="8">{words}</p>
  </section>;
}

function useWeekWords({ from, to, next }: Climb, pay: ReviewPay | null) {
  const { t } = useTranslation(['story', 'profile', 'play']);
  const title = from && to && to < from ? t('climb.up', { from, to }) : to && !from ? t('climb.entered', { to }) : to ? t('climb.same', { to }) : t('week.title');
  const more = !next ? t('climb.lead') : pay && !pay.paid && pay.points > next.missing ? t('play:over.reviewClimbs', { place: next.place })
    : t('profile:leaderboard.toPlace.points', { count: next.missing, place: next.place });
  return { title, more };
}

function WeekRow({ climb, pay }: { climb: Climb; pay: ReviewPay | null }) {
  const { title, more } = useWeekWords(climb, pay);
  return <Link className="o-row" to="/leaderboard"><img src="art/ui3d/victory.webp" alt="" width="38" height="38" /><span><strong>{title}</strong><small>{more}</small></span></Link>;
}

function WeekList({ climb, pay }: { climb: Climb; pay: ReviewPay | null }) {
  const { t } = useTranslation('play');
  const { title, more } = useWeekWords(climb, pay);
  const mine = climb.rows.findIndex(({ row }) => row.me);
  return <section data-drop="9">
    <h2>{title}</h2>
    {climb.rows.length > 1 && <ol className="o-week" data-drop="7">{climb.rows.map(({ row, place }, i) => (
      <li key={row.alias} className={row.me ? 'me' : i === mine + 1 && climb.passed.length ? 'passed' : undefined} data-drop={i === 3 ? 2 : undefined}>
        <span>{formatNumber(place)}</span>
        <PlayerFace className="player-face" size={32} name={displayName(row)} look={lookOf(row)} />
        <bdi>{row.me ? t('story:week.you') : displayName(row)}</bdi>
        <b>{formatNumber(row.points)}</b>
      </li>
    ))}</ol>}
    <div className="o-line"><span>{more}</span><Link to="/leaderboard">{t('over.wholeList')}</Link></div>
  </section>;
}

/** Puts the ground under their feet, whatever the size of the screen, and leaves out what a short window can't hold. */
function arrange(scene: HTMLElement, sheet: HTMLElement, { you, them }: { you: Figure; them: Figure }, phone: boolean) {
  const page = scene.parentElement!, one = (name: string) => scene.querySelector<HTMLElement>(name);
  const spare = [...sheet.querySelectorAll<HTMLElement>('[data-drop]')].sort((a, b) => Number(a.dataset.drop) - Number(b.dataset.drop));
  for (const part of spare) part.hidden = false;
  if (!phone) for (const part of spare) {
    if (sheet.scrollHeight <= sheet.clientHeight) break;
    part.hidden = true;
  }
  const head = one('.o-head')!, town = one('.o-town'), bubble = one('.o-bubble');
  const edge = phone ? 0 : 26; // the sheet's round corner lies over the scene
  const W = scene.clientWidth - edge, top = head.offsetTop + head.offsetHeight;
  if (!W || !scene.clientHeight) return;
  const rows = phone && sheet.querySelector<HTMLElement>('.o-rows');
  if (rows) rows.hidden = false;
  bubble?.classList.remove('small');
  const below = phone ? 30 : scene.clientHeight * .055;
  // The longest words on the smallest phones: smaller letters first, then the rows below make room.
  const tight = () => phone && bubble && scene.clientHeight - below - top < bubble.offsetHeight + 2;
  if (bubble) Object.assign(bubble.style, { right: '', top: '', maxWidth: `${W * .47}px` });
  if (tight()) bubble!.classList.add('small');
  if (rows && tight()) rows.hidden = true;
  const H = scene.clientHeight;
  const feet = H - below, high = Math.max(scene.clientWidth / 1.6, H * (phone ? 1.02 : 1.12)), wide = high * 1.6;
  if (town) Object.assign(town.style, { width: `${wide}px`, height: `${high}px`, left: `${(W - wide) / 2}px`, top: `${feet - high * .93}px` });
  scene.style.setProperty('--head', `${top}px`);
  scene.style.setProperty('--feet', `${H - feet}px`);
  let room = feet - top - 6, alone = false;
  page.classList.remove('solo');
  if (bubble) {
    bubble.removeAttribute('style');
    const need = bubble.offsetHeight + 12;
    // On a very short phone only the opponent stands there, with the words beside them.
    alone = phone && room - need < 130;
    page.classList.toggle('solo', alone);
    if (!alone) room -= need;
  }
  const tall = Math.min(room, W * (phone ? .56 : .52), phone ? Math.max(250, H * .42) : 520);
  const stand = (person: HTMLElement | null, { width, height, fill, foot, tall: beside = 1 }: Figure, x: number) => {
    const h = tall * beside / fill, w = h * width / height;
    if (person) Object.assign(person.style, { width: `${w}px`, left: `${W * x - w / 2}px`, top: `${feet - h * foot}px` });
  };
  stand(one('.o-person.you'), you, phone ? .3 : .32);
  stand(one('.o-person.them'), them, phone ? .72 : .7);
  if (!bubble) return;
  bubble.classList.toggle('beside', alone);
  if (alone) {
    Object.assign(bubble.style, { right: `${W * .47}px`, maxWidth: `${W * .47}px` });
    bubble.style.top = `${Math.max(top + 4, Math.min(feet, feet - tall * .62 + bubble.offsetHeight / 2) - bubble.offsetHeight)}px`;
    return;
  }
  const right = phone ? 12 : Math.max(20, W * .3 - bubble.offsetWidth * .55) + edge, above = feet - tall * (them.tall ?? 1);
  Object.assign(bubble.style, { right: `${right}px`, top: `${Math.max(top + 4, above - bubble.offsetHeight - 14)}px` });
  bubble.style.setProperty('--tail', `${Math.min(bubble.offsetWidth - 40, Math.max(16, W * (phone ? .28 : .3) + edge - right - 10))}px`);
}
