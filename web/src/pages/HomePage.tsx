// / — a router, not a dashboard: resume a game in progress, the next story
// node as the hero, quick practice islands, this week's streak and the journey
// so far, in a little clay world (art/prompts/home.md) scattered around them.
import { StudioSlot } from '../components/StudioSlot';
import '../styles/_home.scss';
import { useEffect, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { PieceStage, lessonPiece } from '../components/PieceStage';
import { STORY_CHAPTERS, type StoryChapter } from '../data/story';
import type { Bot } from '../data/bots';
import { useProfile } from '../hooks/useProfile';
import { api } from '../lib/api';
import { ANALYSIS_ART, HOME_ART, PAGE_ART, STORY_ART, storyChapterArt } from '../lib/art';
import { chapterNodes, chapterUnlocked, nodeStates, type StoryNode } from '../lib/story';
import { loadStars } from '../lib/stars';
import { resumablePlay, type PlaySave } from '../lib/storage';
import type { LessonCatalog, PuzzleCatalog, TodayPlan } from '../types';
import { resumeStep, storyLessonPath } from '../components/story/lessonResume';
import { FlameIcon } from '../components/story/Streak';
import { streakWeek } from '../components/story/Sidebar';
import { Mascot } from '../components/Reward';
import { MiniBoard } from '../components/MiniBoard';
import { TodayBars } from '../components/puzzles/TodayBars';
import { usePosition } from '../hooks/useChess';
import { useHostedAccount } from '../hooks/useHostedAccount';
import { usePhone } from '../hooks/usePhone';
import { gamePath, lessonPath, puzzlePath, PUZZLE_MISSED, PUZZLE_TODAY } from '../lib/routes';
import { sideToMove } from '../lib/format';
import { useGameData } from '../state/AppData';
import type { GameSummary } from '../types';

export interface ContinueNode { chapter: StoryChapter; index: number; node: StoryNode }

/** The current story node: the first uncompleted node of the first unlocked,
 *  incomplete chapter; null when the whole journey is done. */
export function continueNode(catalog: LessonCatalog, stars: Record<string, number> = loadStars()): ContinueNode | null {
  for (let index = 0; index < STORY_CHAPTERS.length; index++) {
    const chapter = STORY_CHAPTERS[index];
    if (!chapterUnlocked(index, STORY_CHAPTERS, stars)) break;
    const nodes = chapterNodes(chapter, catalog.lessons.filter(l => l.category === chapter.category), stars);
    const states = nodeStates(nodes, true);
    const current = nodes.findIndex((_, i) => states[i] === 'current');
    if (current >= 0) return { chapter, index, node: nodes[current] };
  }
  return null;
}

const nodePath = ({ chapter, node }: ContinueNode) =>
  node.kind === 'lesson' ? storyLessonPath(node.lesson!)
    : node.kind === 'gauntlet' ? `/story/gauntlet/${chapter.id}`
      : `/story/boss/${chapter.id}`;

const nodeTitle = ({ chapter, node }: ContinueNode, t: TFunction<'home'>, boss?: Bot) =>
  node.kind === 'lesson' ? node.lesson!.title
    : node.kind === 'gauntlet' ? t('hero.gauntletTitle')
      : t('hero.bossTitle', { name: boss?.name ?? chapter.bossBotId });

const nodeKind = (node: StoryNode) => node.kind === 'lesson' ? 'lesson' : node.kind === 'gauntlet' ? 'gauntlet' : 'boss';

function actionLabel(node: StoryNode, t: TFunction<'home'>) {
  const step = resumeStep(node.lesson);
  return step ? t('hero.resumeStep', { step, total: node.lesson!.steps }) : t(`hero.start.${nodeKind(node)}`);
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

type CatalogState = LessonCatalog | null | 'failed';

/** The lesson catalog the hero and the journey both read: null while loading, 'failed' when unreachable.
 *  With it comes the boss, when one is next: only then does Home need the whole bot list. */
function useLessonCatalog(): { catalog: CatalogState; boss?: Bot } {
  const [state, setState] = useState<{ catalog: CatalogState; boss?: Bot }>({ catalog: null });
  useEffect(() => {
    let live = true;
    api<LessonCatalog>('api/lessons').then(async catalog => {
      const next = continueNode(catalog);
      const boss = next?.node.kind === 'boss'
        ? await import('../data/storyBoss').then(({ chapterBoss }) => chapterBoss(next.chapter), () => undefined) : undefined;
      if (live) setState({ catalog, boss });
    }).catch(() => { if (live) setState({ catalog: 'failed' }); });
    return () => { live = false; };
  }, []);
  return state;
}

/** What to call the bot of a saved game. Old saves kept only its id, and wait for the bot list to name it. */
function useSavedBot(saved: PlaySave | null): string | undefined {
  const id = saved && !saved.botName ? saved.botId : undefined;
  const [name, setName] = useState<string>();
  useEffect(() => {
    if (!id) return;
    let live = true;
    const show = (found?: string) => { if (live) setName(found ?? 'Stockfish'); };
    void import('../data/bots').then(({ botById }) => show(botById(id)?.name), () => show());
    return () => { live = false; };
  }, [id]);
  return saved?.botName ?? (id ? name : 'Stockfish');
}

/** A piece of the clay world: decoration only, so screen readers skip it. */
function Decor({ src, className }: { src: string; className: string }) {
  return <img className={`home-deco ${className}`} src={src} alt="" aria-hidden="true" />;
}

/** The hero: what should I do right now? One node on its chapter's colours, one big START. */
function ContinueHero({ catalog, boss }: { catalog: CatalogState; boss?: Bot }) {
  const { t } = useTranslation('home');
  const navigate = useNavigate();
  const [hop, setHop] = useState(false);

  if (catalog === 'failed') {
    return (
      <section className="home-hero quiet" aria-label={t('hero.label')}>
        <div className="home-hero-text">
          <h1>{t('hero.failedTitle')}</h1>
          <p className="home-hero-sub">{t('hero.failedText')}</p>
          <Link className="home-start-btn" to="/story">{t('hero.openStory')}</Link>
        </div>
      </section>
    );
  }
  if (!catalog) {
    return (
      <section className="home-hero quiet loading" aria-label={t('hero.label')} aria-busy="true">
        <div className="home-hero-text"><h1>{t('hero.loading')}</h1></div>
      </section>
    );
  }
  const current = continueNode(catalog);
  if (!current) {
    return (
      <section className="home-hero unit-basics" aria-label={t('hero.label')}>
        <div className="home-hero-text">
          <p className="home-hero-chapter">{t('hero.doneEyebrow')}</p>
          <h1>{t('hero.doneTitle')}</h1>
          <p className="home-hero-sub">{t('hero.doneText')}</p>
          <Link className="home-start-btn" to="/story">{t('hero.revisit')}</Link>
        </div>
        <div className="home-hero-art"><img className="home-hero-scene" src={STORY_ART.complete} alt="" /></div>
      </section>
    );
  }
  const kind = nodeKind(current.node);
  const piece = kind === 'lesson' ? lessonPiece(current.node.lesson?.slug) : null;
  const to = nodePath(current);
  // The one memorable moment: the piece hops to a square it can reach, then the lesson opens.
  const start = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!piece || reducedMotion() || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    setHop(true);
    window.setTimeout(() => navigate(to), 460);
  };
  return (
    <section className={`home-hero unit-${current.chapter.category}`} aria-label={t('hero.label')}>
      <div className="home-hero-text">
        <p className="home-hero-chapter">{t('hero.chapter', { number: current.index + 1, title: current.chapter.title, kind: t(`hero.kind.${kind}`) })}</p>
        <h1>{nodeTitle(current, t, boss)}</h1>
        <p className="home-hero-sub">{current.node.lesson?.summary ?? current.chapter.tagline}</p>
        <Link className="home-start-btn" to={to} onClick={start}>{actionLabel(current.node, t)}</Link>
      </div>
      <div className="home-hero-art">
        <img className="home-hero-scene" src={kind === 'gauntlet' ? STORY_ART.gauntlet : kind === 'boss' ? STORY_ART.bossGate : storyChapterArt(current.chapter.id)} alt="" />
        {piece && <PieceStage piece={piece} hop={hop} />}
        {boss?.avatar && <img className="home-hero-boss" src={boss.avatar} alt="" width="96" height="96" />}
      </div>
    </section>
  );
}

type TodaySummary = NonNullable<PuzzleCatalog['today']>;

/** The hero for someone who knows the game: the eight puzzles picked for them today. */
function PuzzlesHero({ today }: { today: TodaySummary }) {
  const { t } = useTranslation('puzzles');
  return (
    <section className="home-hero" aria-label={t('today.title')}>
      <div className="home-hero-text">
        <h1>{t('today.title')}</h1>
        <p className="home-hero-sub">{todayText(t, today)}</p>
        <TodayBars done={today.done} total={today.total} />
        <Link className="home-start-btn" to={puzzlePath(PUZZLE_TODAY)}>{t(today.done ? 'today.resume' : 'today.start')}</Link>
      </div>
      <div className="home-hero-art"><img className="home-hero-scene" src={HOME_ART.puzzles} alt="" /></div>
    </section>
  );
}

const todayText = (t: TFunction<'puzzles'>, { done, total }: TodaySummary) =>
  done ? t('today.progress', { done, total }) : t('today.card', { count: total });

/** Three quick doors for the drill user, as islands along a trail: puzzles, review, a bot game. */
function PracticeRow({ rating }: { rating?: number }) {
  const { t } = useTranslation('home');
  const [due, setDue] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    api<TodayPlan>('api/today').then(p => { if (live) setDue(p.todo); }, () => { /* stat stays hidden */ });
    return () => { live = false; };
  }, []);
  const doors = [
    { to: '/puzzles', art: HOME_ART.puzzles, title: t('practice.puzzles.title'), text: rating != null ? t('practice.puzzles.rating', { rating }) : t('practice.puzzles.text') },
    { to: '/train', art: HOME_ART.train, title: t('practice.review.title'), text: due != null ? (due ? t('practice.review.due', { count: due }) : t('practice.review.caughtUp')) : t('practice.review.text') },
    { to: '/play/bots', art: HOME_ART.bots, title: t('practice.bot.title'), text: t('practice.bot.text') },
  ];
  return (
    <section className="home-practice" aria-labelledby="home-practice-title">
      <h2 id="home-practice-title">{t('practice.heading')}</h2>
      <nav className="home-doors" aria-label={t('practice.label')}>
        <svg className="home-trail" viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">
          <path d="M70 60 C 230 0, 330 120, 500 96 S 780 0, 930 56" />
        </svg>
        {doors.map(door => (
          <Link key={door.to} className="home-door" to={door.to} viewTransition>
            <img src={door.art} alt="" width="220" height="220" />
            <span><strong>{door.title}</strong>{' '}<small>{door.text}</small></span>
          </Link>
        ))}
        <Decor src={HOME_ART.butterflies} className="home-deco-butterflies" />
        <Decor src={HOME_ART.paperPlane} className="home-deco-plane" />
        <Decor src={HOME_ART.isletTree} className="home-deco-islet-left" />
        <Decor src={HOME_ART.isletWaterfall} className="home-deco-islet-right" />
      </nav>
    </section>
  );
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

/** This week as seven cells, a flame on every streak day, plus today's goal, by the campfire. */
function TodayStrip() {
  const { t } = useTranslation('home');
  const profile = useProfile();
  const streak = profile?.streak;
  if (!profile || !streak) return null;
  const week = streakWeek(streak);
  const todayIndex = (new Date().getDay() + 6) % 7;
  const pct = streak.goal > 0 ? Math.min(100, Math.round(100 * streak.xpToday / streak.goal)) : 0;
  return (
    <section className="home-today home-panel" aria-label={t('today.label')}>
      <img className="home-panel-art" src={HOME_ART.campfire} alt="" width="150" height="150" />
      <div className="home-today-head">
        <strong className={streak.count ? '' : 'cold'}>{t('today.streak', { count: streak.count })}</strong>
        <span>{streak.doneToday ? t('today.goalMet') : t('today.progress', { xp: streak.xpToday, goal: streak.goal })}</span>
      </div>
      <ol className="home-week">
        {DAYS.map((day, i) => (
          <li key={day} className={`${week[i] ? 'on' : ''}${i === todayIndex ? ' today' : ''}`}>
            <span className="home-week-cell">
              {week[i] ? <FlameIcon lit size={22} />
                : i === todayIndex ? <i className="home-week-goal" style={{ height: `${pct}%` }} /> : null}
            </span>
            <small>{t(`today.days.${day}`)}</small>
          </li>
        ))}
      </ol>
      <div className="home-today-bar" role="progressbar" aria-label={t('today.goalLabel')}
        aria-valuemin={0} aria-valuemax={streak.goal} aria-valuenow={Math.min(streak.xpToday, streak.goal)}>
        <i style={{ width: `${pct}%` }} />
      </div>
    </section>
  );
}

/** The seven chapters as a row of islands: cleared, the one you're on, and the ones still ahead. */
function JourneyStrip({ catalog }: { catalog: CatalogState }) {
  const { t } = useTranslation('home');
  if (!catalog || catalog === 'failed') return null;
  const current = continueNode(catalog);
  const at = current ? current.index : STORY_CHAPTERS.length;
  return (
    <section className="home-journey home-panel" aria-labelledby="home-journey-title">
      <img className="home-panel-art" src={HOME_ART.journey} alt="" width="150" height="150" />
      <div className="home-journey-head">
        <strong id="home-journey-title">{t('journey.title')}</strong>
        <span>{current ? t('journey.progress', { number: at + 1, total: STORY_CHAPTERS.length }) : t('journey.done')}</span>
      </div>
      <ol className="home-chapters">
        {STORY_CHAPTERS.map((chapter, i) => {
          const state = i < at ? 'done' : i === at ? 'current' : 'locked';
          return (
            <li key={chapter.id} className={state} title={chapter.title}>
              <img src={storyChapterArt(chapter.id)} alt={t(`journey.state.${state}`, { title: chapter.title })} width="72" height="72" />
            </li>
          );
        })}
      </ol>
      <Link className="home-journey-link" to="/story" viewTransition>{t('journey.open')}</Link>
    </section>
  );
}

/** Someone different drops by the meadow each day. */
const VISITORS = ['queenReading', 'bishopTelescope', 'leapfrog', 'robot', 'knightSneak', 'pawnCloud', 'tumbling'] as const;
const visitorOfTheDay = (date = new Date()) => HOME_ART[VISITORS[Math.floor(date.getTime() / 86_400_000) % VISITORS.length]];

const isNight = (date = new Date()) => date.getHours() >= 19 || date.getHours() < 6;

const GEAR = (
  <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
);

const greeting = (date = new Date()) => date.getHours() < 5 ? 'evening' : date.getHours() < 12 ? 'morning' : date.getHours() < 18 ? 'afternoon' : 'evening';

/** The phone's hero: Rooky with today's step, and one button to take it. */
function PhoneHero({ catalog, boss, name, today }: { catalog: CatalogState; boss?: Bot; name: string | null; today: TodaySummary | null }) {
  const { t } = useTranslation('home');
  const { t: tPuzzles } = useTranslation('puzzles');
  const hello = name ? t(`phone.hello.${greeting()}`, { name }) : t(`phone.helloPlain.${greeting()}`);
  const current = catalog && catalog !== 'failed' ? continueNode(catalog) : null;
  const kind = current ? nodeKind(current.node) : null;
  const [title, say, to, button] = today ? [t('phone.ready.puzzles'), todayText(tPuzzles, today), puzzlePath(PUZZLE_TODAY), tPuzzles(today.done ? 'today.resume' : 'today.start')]
    : catalog === 'failed' ? [t('hero.failedTitle'), t('hero.failedText'), '/story', t('hero.openStory')]
    : !catalog ? [t('hero.loading'), null, null, null]
      : !current ? [t('hero.doneTitle'), t('hero.doneText'), '/story', t('hero.revisit')]
        : [t(`phone.ready.${kind}`), <><strong>{nodeTitle(current, t, boss)}</strong> {current.node.lesson?.summary ?? current.chapter.tagline}</>, nodePath(current), actionLabel(current.node, t)];
  return (
    <section className={`phone-hero${current && !today ? ` unit-${current.chapter.category}` : ''}`} aria-label={t('hero.label')} aria-busy={!today && !catalog}>
      <span className="phone-hero-hello">{hello}</span>
      <h1>{title}</h1>
      {say && <p className="phone-hero-say"><span>{say}</span></p>}
      {to && <Link className="phone-hero-go" to={to}>{button}</Link>}
      <span className="phone-hero-rooky" aria-hidden="true"><Mascot pose={today ? 'ready' : current ? 'wave' : catalog === 'failed' ? 'shrug' : 'trophy'} size={104} /></span>
    </section>
  );
}

/** The game you left, its position in a corner: one tap back to the board. */
function PhoneResume() {
  const { t } = useTranslation('home');
  const saved = resumablePlay();
  const { board } = usePosition(saved?.initialFen ?? '', saved?.moves ?? [], !!saved);
  const bot = useSavedBot(saved);
  if (!saved || !bot) return null;
  const ply = saved.moves.length;
  const whiteToMove = (ply % 2 === 0) === (sideToMove(saved.initialFen) === 'white');
  const yourTurn = whiteToMove === (saved.playerColor === 'white');
  return (
    <Link className="phone-resume" to="/play">
      <span className="phone-resume-board">{board && <MiniBoard fen={board.fen} />}</span>
      <span className="phone-resume-text">
        <small>{t('phone.continue')}</small>
        <strong>{t('phone.versus', { name: bot, move: Math.floor(ply / 2) + 1 })}</strong>
        <span>{yourTurn ? t('phone.yourTurn') : t('phone.theirTurn', { name: bot })}</span>
      </span>
    </Link>
  );
}

const resultOf = (game: GameSummary) => game.user_result === 1 ? 'won' : game.user_result === 0 ? 'lost' : game.user_result === 0.5 ? 'drew' : null;

/** Your last few games, each opening its review. */
function PhoneRecent({ games }: { games: GameSummary[] }) {
  const { t, i18n } = useTranslation('home');
  if (!games.length) return null;
  const recent = [...games].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 3);
  // PGN dates ("2026.10.10") are calendar days: read them as local dates, not UTC midnight.
  const day = (date?: string) => {
    const [y, m, d] = (date ?? '').split(/[.-]/).map(Number);
    return y && m && d ? new Date(y, m - 1, d).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' }) : null;
  };
  return (
    <section className="phone-recent" aria-labelledby="phone-recent-title">
      <div className="phone-section-head"><h2 id="phone-recent-title">{t('phone.recent')}</h2><Link to="/games">{t('phone.seeAll')}</Link></div>
      <ul>{recent.map(game => {
        const result = resultOf(game);
        return (
          <li key={game.id}><Link to={gamePath(String(game.id))}>
            <span className={`phone-result ${result ?? 'unknown'}`}>{t(`phone.result.${result ?? 'unknown'}`)}</span>
            <span className="phone-recent-text">
              <strong>{t('phone.vs', { name: game.opponent ?? '?' })}</strong>
              <small>{[day(game.date), game.plies ? t('phone.moves', { count: Math.ceil(game.plies / 2) }) : null].filter(Boolean).join(' · ')}</small>
            </span>
            {game.user_accuracy != null && <span className="phone-recent-score" title={t('phone.accuracy')}>{Math.round(game.user_accuracy)}%</span>}
          </Link></li>
        );
      })}</ul>
    </section>
  );
}

/** Home on a phone: hello, today's step, the game you left, four doors, and your last games. */
function PhoneHome({ catalog, boss, puzzles, today }: HomeProps) {
  const { t } = useTranslation('home');
  const profile = useProfile();
  const account = useHostedAccount();
  const { insights, games } = useGameData();
  const rating = puzzles?.rating;
  const name = account?.name || insights?.user || null;
  const streak = profile?.streak?.count ?? 0;
  const last = [...games].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
  const doors = [
    { to: '/play/bots', art: PAGE_ART.Bots, title: t('practice.bot.title'), text: t('phone.doors.bot') },
    { to: '/puzzles', art: PAGE_ART.Puzzles, title: t('practice.puzzles.title'), text: rating != null ? t('practice.puzzles.rating', { rating }) : t('phone.doors.puzzles') },
    { to: '/arena', art: PAGE_ART.Arena, title: t('phone.doors.arenaTitle'), text: t('phone.doors.arena') },
    { to: last ? gamePath(String(last.id)) : '/games', art: last ? ANALYSIS_ART : PAGE_ART.Games, title: t('phone.doors.reviewTitle'), text: last ? t('phone.doors.review') : t('phone.doors.noGames') },
  ];
  return (
    <section id="home" className="phone-home" aria-label={t('label')}>
      <header className="phone-home-head">
        {/* The green tile, as on torre.sh: the cream mark alone is drawn for the dark rail. */}
        <img src="art/logo/app-icon-64.png" alt="" width="34" height="34" />
        <span className="phone-home-brand">TORRE</span>
        <Link className={`phone-streak${streak ? '' : ' cold'}`} to="/profile" aria-label={t('today.streak', { count: streak })}>
          <FlameIcon lit={streak > 0} size={15} />{t('phone.days', { count: streak })}
        </Link>
        <Link className="phone-icon-button" to="/settings" aria-label={t('phone.settings')}>{GEAR}</Link>
      </header>
      <PhoneHero catalog={catalog} boss={boss} name={name} today={today} />
      <PhoneResume />
      <ReturnPractice catalog={catalog} boss={boss} puzzles={puzzles} today={today} />
      <nav className="phone-doors" aria-label={t('practice.label')}>
        {doors.map(door => (
          <Link key={door.title} className="phone-door" to={door.to} viewTransition>
            <img src={door.art} alt="" width="46" height="46" />
            <strong>{door.title}</strong>
            <small>{door.text}</small>
          </Link>
        ))}
      </nav>
      <StudioSlot name="home-actions" />
      <PhoneRecent games={games} />
    </section>
  );
}

interface HomeProps {
  catalog: CatalogState; boss?: Bot; puzzles: PuzzleCatalog | null;
  /** Today's set when it is the hero, for someone who knows the game (useTodayFirst). */
  today: TodaySummary | null;
}

/** The other next step, under the hero: the next lesson when the hero is today's puzzles, or the puzzles when it is
 *  the lesson. With the puzzles done, one specific thing from saved progress, even when the story map points elsewhere. */
function ReturnPractice({ catalog, boss, puzzles, today }: HomeProps) {
  const { t } = useTranslation('home');
  const { t: tPuzzles } = useTranslation('puzzles');
  const story = today && catalog && catalog !== 'failed' ? continueNode(catalog) : null;
  const waiting = puzzles?.today && puzzles.today.done < puzzles.today.total ? puzzles.today : null;
  const lesson = catalog && catalog !== 'failed' ? catalog.lessons.filter(l => resumeStep(l) && l.updated)
    .sort((a, b) => b.updated!.localeCompare(a.updated!))[0] : null;
  const due = puzzles?.review_id;
  const theme = puzzles?.themes?.filter(th => th.attempted > 0 && th.attempted < th.count)
    .sort((a, b) => b.attempted - a.attempted)[0];
  const task = story ? {
    to: nodePath(story), title: nodeTitle(story, t, boss),
    detail: t('hero.chapter', { number: story.index + 1, title: story.chapter.title, kind: t(`hero.kind.${nodeKind(story.node)}`) }),
    action: tPuzzles(resumeStep(story.node.lesson) ? 'today.resume' : 'today.start'),
  } : today ? null : waiting ? {
    to: puzzlePath(PUZZLE_TODAY), title: tPuzzles('today.title'), detail: todayText(tPuzzles, waiting),
    action: tPuzzles(waiting.done ? 'today.resume' : 'today.start'),
  } : due ? {
    to: puzzlePath(PUZZLE_MISSED, due), title: t('practice.remember'), detail: t('practice.recall'), action: t('practice.reviewOne'),
  } : lesson ? {
    to: lessonPath(lesson.slug, lesson.step), title: t('practice.returnLesson', { title: lesson.title }),
    detail: t('practice.returnStep', { step: lesson.step + 1, total: lesson.steps }), action: t('resume.continue'),
  } : theme ? {
    to: puzzlePath(theme.slug), title: t('practice.again'), detail: t('practice.fresh', { theme: theme.title }), action: t('resume.continue'),
  } : null;
  if (!task) return null;
  return <Link to={task.to} className="home-resume home-recall">
    <Mascot pose="idea" size={46} />
    <span><strong>{task.title}</strong><br />{task.detail}</span>
    <span className="home-resume-go">{task.action}</span>
  </Link>;
}

/** This many rated puzzles or games: the player knows how the pieces move. */
const KNOWS_THE_GAME = 10;

/** The puzzles, and today's set when it comes before the next lesson: for someone who knows the game, until it is done.
 *  `settled` is false while that is still unknown, so the hero never changes under a finger. */
function useTodayFirst() {
  const { games, gamesLoaded, gamesError } = useGameData();
  const [puzzles, setPuzzles] = useState<PuzzleCatalog | null>(null);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api<PuzzleCatalog>('api/puzzles', undefined, controller.signal).then(setPuzzles, () => { /* the lesson leads */ })
      .finally(() => { if (!controller.signal.aborted) setAsked(true); });
    return () => controller.abort();
  }, []);
  const set = puzzles?.today;
  const waiting = set && set.done < set.total ? set : null;
  const solver = (puzzles?.rated ?? 0) >= KNOWS_THE_GAME;
  return {
    puzzles,
    today: waiting && (solver || games.length >= KNOWS_THE_GAME) ? waiting : null,
    settled: asked && (!waiting || solver || gamesLoaded || !!gamesError),
  };
}

export function HomePage() {
  const { t } = useTranslation('home');
  useEffect(() => { document.body.dataset.page = 'home'; }, []);
  const lessons = useLessonCatalog();
  const phone = usePhone();
  const { puzzles, today, settled } = useTodayFirst();
  const catalog = settled ? lessons.catalog : null, boss = lessons.boss;
  const saved = resumablePlay();
  const savedBot = useSavedBot(saved);
  if (phone) return <PhoneHome catalog={catalog} boss={boss} puzzles={puzzles} today={today} />;

  return (
    <section id="home" className="home" aria-label={t('label')}>
      <div className="home-sky" aria-hidden="true">
        <Decor src={HOME_ART.cloudLong} className="home-deco-cloud" />
        <Decor src={isNight() ? HOME_ART.moon : HOME_ART.sun} className="home-deco-sun" />
        <Decor src={HOME_ART.cloudPuff} className="home-deco-puff" />
        <Decor src={HOME_ART.balloon} className="home-deco-balloon" />
      </div>
      {saved && savedBot && (
        <Link className="home-resume" to="/play">
          <img src={HOME_ART.break} alt="" width="52" height="52" />
          <span><Trans t={t} i18nKey={saved.moves.length <= 2 ? 'resume.oneMove' : 'resume.moves'} components={{ strong: <strong /> }}
            values={{ bot: savedBot, count: Math.ceil(saved.moves.length / 2) }} /></span>
          <span className="home-resume-go">{t('resume.continue')}</span>
        </Link>
      )}
      {today ? <PuzzlesHero today={today} /> : <ContinueHero catalog={catalog} boss={boss} />}
      <ReturnPractice catalog={catalog} boss={boss} puzzles={puzzles} today={today} />
      <PracticeRow rating={puzzles?.rating} />
      <StudioSlot name="home-actions" />
      <div className="home-below">
        <TodayStrip />
        <JourneyStrip catalog={catalog} />
        <Decor src={HOME_ART.kingBush} className="home-deco-king" />
      </div>
      <div className="home-meadow" aria-hidden="true">
        <Decor src={HOME_ART.rookNap} className="home-deco-nap" />
        <Decor src={HOME_ART.leaves} className="home-deco-leaves" />
        <Decor src={visitorOfTheDay()} className="home-deco-visitor" />
        <Decor src={HOME_ART.picnic} className="home-deco-picnic" />
      </div>
    </section>
  );
}
