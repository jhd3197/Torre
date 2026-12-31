// / — a router, not a dashboard: resume a game in progress, the next story
// node as the hero, quick practice islands, this week's streak and the journey
// so far, in a little clay world (art/prompts/home.md) scattered around them.
import { StudioSlot } from '../components/StudioSlot';
import '../styles/_home.scss';
import { useEffect, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { ReturnPractice } from '../components/home/ReturnPractice';
import { availableMove } from '../lib/returnMove';
import { WeeklyRace } from '../components/home/WeeklyRace';
import { PhoneHome } from '../components/home/PhoneHome';
import { PieceStage, lessonPiece } from '../components/PieceStage';
import { PawnButton } from '../components/StartButton';
import { STORY_CHAPTERS } from '../data/story';
import type { Bot } from '../data/bots';
import { useProfile } from '../hooks/useProfile';
import { api, apiKept } from '../lib/api';
import { HOME_ART, STORY_ART, storyChapterArt } from '../lib/art';
import type { GamePage } from '../lib/gameLibrary';
import { lastAnswer, type Kept } from '../lib/lastAnswer';
import { actionLabel, continueNode, nodeKind, nodeLine, nodePath, nodeTitle, todayText, type CatalogState, type TodaySummary } from '../lib/nextStep';
import { loadPlay, type PlaySave } from '../lib/storage';
import type { LessonCatalog, PuzzleCatalog, TodayPlan } from '../types';
import { FlameIcon, streakWeek } from '../components/story/Streak';
import { TodayBars } from '../components/puzzles/TodayBars';
import { usePhone } from '../hooks/usePhone';
import { puzzlePath, PUZZLE_TODAY } from '../lib/routes';
import { useGameData } from '../state/AppData';

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The lesson catalog the hero and the journey both read: null while loading, 'failed' when unreachable.
 *  With it comes the boss, when one is next: only then does Home need the whole bot list. */
function useLessonCatalog(): { catalog: CatalogState; boss?: Bot } {
  const [state, setState] = useState<{ catalog: CatalogState; boss?: Bot }>(() => {
    const kept = lastAnswer<LessonCatalog>('api/lessons')?.data ?? null;
    // A boss comes with its name, below.
    return { catalog: kept && continueNode(kept)?.node.kind === 'boss' ? null : kept };
  });
  useEffect(() => {
    let live = true;
    const kept = lastAnswer<LessonCatalog>('api/lessons')?.data;
    const show = async (catalog: LessonCatalog) => {
      const next = continueNode(catalog);
      const boss = next?.node.kind === 'boss'
        ? await import('../data/storyBoss').then(({ chapterBoss }) => chapterBoss(next.chapter), () => undefined) : undefined;
      if (live) setState({ catalog, boss });
    };
    if (kept) void show(kept);
    apiKept<LessonCatalog>('api/lessons').then(show).catch(() => { if (live && !kept) setState({ catalog: 'failed' }); });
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
          <PawnButton to="/story">{t('hero.openStory')}</PawnButton>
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
          <PawnButton to="/story">{t('hero.revisit')}</PawnButton>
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
        <p className="home-hero-chapter">{nodeLine(current, t)}</p>
        <h1>{nodeTitle(current, t, boss)}</h1>
        <p className="home-hero-sub">{current.node.lesson?.summary ?? current.chapter.tagline}</p>
        <PawnButton to={to} onClick={start}>{actionLabel(current.node, t)}</PawnButton>
      </div>
      <div className="home-hero-art">
        <img className="home-hero-scene" src={kind === 'gauntlet' ? STORY_ART.gauntlet : kind === 'boss' ? STORY_ART.bossGate : storyChapterArt(current.chapter.id)} alt="" />
        {piece && <PieceStage piece={piece} hop={hop} />}
        {boss?.avatar && <img className="home-hero-boss" src={boss.avatar} alt="" width="96" height="96" />}
      </div>
    </section>
  );
}

/** The hero for someone who knows the game: the eight puzzles picked for them today. */
function PuzzlesHero({ today }: { today: TodaySummary }) {
  const { t } = useTranslation('puzzles');
  return (
    <section className="home-hero" aria-label={t('today.title')}>
      <div className="home-hero-text">
        <h1>{t('today.title')}</h1>
        <p className="home-hero-sub">{todayText(t, today)}</p>
        <TodayBars done={today.done} total={today.total} />
        <PawnButton to={puzzlePath(PUZZLE_TODAY)}>{t(today.done ? 'today.resume' : 'today.start')}</PawnButton>
      </div>
      <div className="home-hero-art"><img className="home-hero-scene" src={HOME_ART.puzzles} alt="" /></div>
    </section>
  );
}

/** Three quick doors for the drill user, as islands along a trail: puzzles, review, a bot game.
 *  Today's puzzles are named under theirs, unless they are the hero already (`leading`). */
function PracticeRow({ puzzles, leading }: { puzzles: PuzzleCatalog | null; leading: boolean }) {
  const { t } = useTranslation('home');
  const { t: tPuzzles } = useTranslation('puzzles');
  const set = leading ? undefined : puzzles?.today;
  const today = !set || set.done >= set.total ? null
    : set.done ? tPuzzles('today.progress', { done: set.done, total: set.total }) : t('practice.puzzles.new', { count: set.total });
  const [due, setDue] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    api<TodayPlan>('api/today').then(p => { if (live) setDue(p.todo); }, () => { /* stat stays hidden */ });
    return () => { live = false; };
  }, []);
  const doors = [
    { to: '/puzzles', art: HOME_ART.puzzles, title: t('practice.puzzles.title'),
      text: today ?? (puzzles?.rating != null ? t('practice.puzzles.rating', { rating: puzzles.rating }) : t('practice.puzzles.text')) },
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

/** This many rated puzzles or games: the player knows how the pieces move. */
const KNOWS_THE_GAME = 10;
const DAY = 864e5;

/** The puzzles as they were last time. The sets change at midnight UTC, so on another day a new one waits. */
function keptPuzzles({ data, at }: Kept<PuzzleCatalog>): PuzzleCatalog {
  const sameDay = Math.floor(at / DAY) === Math.floor(Date.now() / DAY);
  return sameDay || !data.today ? data : { ...data, today: { ...data.today, done: 0, set: 0 } };
}

/** The puzzles, and today's set when it comes before the next lesson: for someone who knows the game, until it is done.
 *  `settled` is false while that is still unknown, so the hero never changes under a finger. */
function useTodayFirst() {
  const { games, archive, gamesLoaded, gamesError } = useGameData();
  const [puzzles, setPuzzles] = useState<PuzzleCatalog | null>(() => {
    const kept = lastAnswer<PuzzleCatalog>('api/puzzles');
    return kept && keptPuzzles(kept);
  });
  const [asked, setAsked] = useState(!!puzzles);
  useEffect(() => {
    const controller = new AbortController();
    apiKept<PuzzleCatalog>('api/puzzles', controller.signal).then(setPuzzles, () => { /* the lesson leads */ })
      .finally(() => { if (!controller.signal.aborted) setAsked(true); });
    return () => controller.abort();
  }, []);
  const [kept] = useState(() => lastAnswer<GamePage>('api/games')?.data);
  const library = gamesLoaded || !kept ? { games, total: archive.total } : { games: kept.games, total: kept.total ?? kept.games.length };
  const set = puzzles?.today;
  const waiting = set && set.done < set.total ? set : null;
  const solver = (puzzles?.rated ?? 0) >= KNOWS_THE_GAME;
  return {
    puzzles, games: library.games,
    today: waiting && (solver || library.total >= KNOWS_THE_GAME) ? waiting : null,
    settled: asked && (!waiting || solver || gamesLoaded || !!gamesError || !!kept),
  };
}

export function HomePage() {
  const { t } = useTranslation('home');
  useEffect(() => { document.body.dataset.page = 'home'; }, []);
  const lessons = useLessonCatalog();
  const phone = usePhone();
  const { puzzles, games, today, settled } = useTodayFirst();
  const catalog = settled ? lessons.catalog : null, boss = lessons.boss;
  const last = loadPlay();
  const saved = last?.result ? null : last;
  const savedBot = useSavedBot(saved ?? (availableMove(last) ? last : null));
  const followUp = !saved && <ReturnPractice catalog={catalog} puzzles={settled ? puzzles : null} name={savedBot} phone={phone} />;
  if (phone) return <PhoneHome followUp={followUp} catalog={catalog} boss={boss} puzzles={settled ? puzzles : null} today={today} games={games} saved={saved} savedBot={savedBot} />;

  return (
    <section id="home" className="home" aria-label={t('label')}>
      <div className="home-sky" aria-hidden="true">
        <Decor src={HOME_ART.cloudLong} className="home-deco-cloud" />
        <Decor src={isNight() ? HOME_ART.moon : HOME_ART.sun} className="home-deco-sun" />
        <Decor src={HOME_ART.cloudPuff} className="home-deco-puff" />
        <Decor src={HOME_ART.balloon} className="home-deco-balloon" />
      </div>
      {!saved && <WeeklyRace />}
      {saved && savedBot && (
        <Link className="home-resume" to="/play">
          <img src={HOME_ART.break} alt="" width="52" height="52" />
          <span><Trans t={t} i18nKey={saved.moves.length <= 2 ? 'resume.oneMove' : 'resume.moves'} components={{ strong: <strong /> }}
            values={{ bot: savedBot, count: Math.ceil(saved.moves.length / 2) }} /></span>
          <span className="home-resume-go">{t('resume.continue')}</span>
        </Link>
      )}
      {followUp}
      {today ? <PuzzlesHero today={today} /> : <ContinueHero catalog={catalog} boss={boss} />}
      <StudioSlot name="home-actions" />
      <PracticeRow puzzles={puzzles} leading={!!today} />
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
