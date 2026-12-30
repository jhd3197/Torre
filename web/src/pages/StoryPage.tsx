// /story: seven chapters, each a land of its own with a winding road of its lessons, a puzzle gauntlet and a
// boss at the end. Locks are hard inside Story. Also home to the focus-mode route wrappers (gate, entry,
// gauntlet, boss).
import '../styles/_story.scss';
import '../styles/_places.scss';
import '../styles/_story-map.scss';
import '../styles/_lesson-screen.scss';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Navigate, useLocation, useNavigationType, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { chapterById, STORY_CHAPTERS } from '../data/story';
import {
  bossStars, chapterNodes, chapterUnlocked, enterStoryLesson, leaveStoryLesson, loadPlacement,
  acceptPlacement, declinePlacement, placementTier, storyLessonFocus,
} from '../lib/story';
import { api } from '../lib/api';
import { STORY_ART } from '../lib/art';
import { lessonPath } from '../lib/routes';
import { loadStars } from '../lib/stars';
import type { Lesson, LessonCatalog } from '../types';
import { LessonsPage } from './LessonsPage';
import { useCatalog } from './LessonsPage/useCatalog';
import { FocusMode } from '../components/story/FocusMode';
import { PlayerFace } from '../components/PlayerFace';
import { Stuck } from '../components/Stuck';
import { PlacementModal } from '../components/story/Placement';
import { GauntletNode } from '../components/story/GauntletNode';
import { BossNode } from '../components/story/BossNode';
import { useProfile } from '../hooks/useProfile';
import { Land } from '../components/story/Land';
import { StoryLog, type StoryTotals } from '../components/story/Log';
import { useReveal } from '../components/story/Scenery';
export { StoryCheckPage } from '../components/story/StoryCheck';

/** Rated puzzles needed before the skip-ahead offer trusts the puzzle rating. */
const PLACEMENT_MIN_RATED = 10;

// The list endpoint has no stars (they are derived from the step ledger per
// lesson), so completed lessons' stars are fetched once and cached here.
const starsCache = new Map<string, number>();

function useLessonStars(catalog: LessonCatalog | null): Record<string, number> {
  const [stars, setStars] = useState<Record<string, number>>({});
  const wanted = (catalog?.lessons ?? []).filter(l => l.completed && !l.skipped).map(l => l.slug).join(',');
  useEffect(() => {
    const slugs = wanted ? wanted.split(',') : [];
    const collect = () => Object.fromEntries(slugs.map(s => [s, starsCache.get(s) ?? 0]));
    const missing = slugs.filter(s => !starsCache.has(s));
    if (!missing.length) { setStars(collect()); return; }
    let live = true;
    Promise.all(missing.map(slug => api<Lesson>(`api/lessons/${encodeURIComponent(slug)}`)
      .then(l => starsCache.set(slug, typeof l.stars === 'number' ? l.stars : 0))
      .catch(() => starsCache.set(slug, 0))))
      .then(() => { if (live) setStars(collect()); });
    return () => { live = false; };
  }, [wanted]);
  return stars;
}

const nextStep = (page: HTMLElement | null) => page?.querySelector<HTMLAnchorElement>('a.step.current') ?? null;

function jumpToNext(page: HTMLElement | null, smooth = false) {
  const target = nextStep(page);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView?.({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
}

/** True while the player's next step is out of sight, above or below. */
function useStepAway(page: RefObject<HTMLElement | null>, ready: unknown) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const step = nextStep(page.current);
    if (!step || typeof IntersectionObserver === 'undefined') { setAway(false); return; }
    const observer = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting));
    observer.observe(step);
    return () => observer.disconnect();
  }, [page, ready]);
  return away;
}

export function StoryPage() {
  const { t } = useTranslation('story');
  const { catalog, error, load } = useCatalog();
  const lessonStars = useLessonStars(catalog);
  const profile = useProfile();
  const page = useRef<HTMLElement>(null);
  const location = useLocation();
  const arrival = useNavigationType();
  // The page opens where the player is; a new player starts at the top, as long as the first step is in view
  // there. The browser's way back keeps the place they left.
  useEffect(() => {
    if (!catalog) return;
    const fresh = arrival !== 'POP' || location.key === 'default';
    const jump = !!location.state?.jumpToNext;
    if (!jump && !fresh) return;
    const block = catalog.lessons.some(l => l.completed) ? 'center' : 'nearest';
    // The lands know their width, and with it their height, only when this frame is drawn.
    const frame = requestAnimationFrame(() => {
      if (jump) jumpToNext(page.current);
      else nextStep(page.current)?.scrollIntoView?.({ block });
    });
    return () => cancelAnimationFrame(frame);
  }, [catalog, location, arrival]);
  const [offer, setOffer] = useState<{ rating: number; through: number } | null>(null);
  const [rated, setRated] = useState(0);
  useReveal(page, [catalog, lessonStars]);
  const away = useStepAway(page, [catalog, lessonStars, offer]);
  // Arriving at the map always clears a stale lesson-focus flag.
  useEffect(() => {
    document.body.dataset.page = 'story';
    leaveStoryLesson();
    return () => { document.body.dataset.page = 'board'; };
  }, []);
  // The one-time placement offer: only made while chapter 2 is still locked and the
  // offer has never been answered.
  useEffect(() => {
    let live = true;
    api<{ rating: number; rated?: number }>('api/puzzles')
      .then(summary => {
        if (!live) return;
        setRated(summary.rated ?? 0);
        if (loadPlacement() !== null || chapterUnlocked(1, STORY_CHAPTERS, loadStars())) return;
        // A fresh install starts at the default rating without having solved anything: only a
        // rating earned on enough rated puzzles says the early chapters would be a warm-up.
        if ((summary.rated ?? 0) < PLACEMENT_MIN_RATED) return;
        const through = placementTier(summary.rating);
        if (through) setOffer({ rating: summary.rating, through });
      })
      .catch(() => { /* no rating, no offer */ });
    return () => { live = false; };
  }, []);
  if (error) return <Stuck action={{ label: t('gauntlet.retry'), onClick: load }}>{error}</Stuck>;
  if (!catalog) return <p className="lessons-empty" role="status">{t('page.loading')}</p>;
  const botStars = loadStars();
  const chapters = STORY_CHAPTERS.map((chapter, index) => {
    const lessons = catalog.lessons.filter(l => l.category === chapter.category);
    const nodes = chapterNodes(chapter, lessons, botStars);
    return { chapter, lessons, unlocked: chapterUnlocked(index, STORY_CHAPTERS, botStars), complete: nodes.every(node => node.done) };
  });
  const storyLessons = chapters.flatMap(c => c.lessons);
  const canSkipBasics = storyLessons.filter(l => l.category === 'basics').slice(0, 8).some(l => !l.completed);
  // Whoever has a puzzle rating of their own and no basic lesson left to skip has nothing to check.
  const offersCheck = canSkipBasics || !!profile?.placement || rated < PLACEMENT_MIN_RATED;
  // The hero stands in the first land that is not finished.
  const here = chapters.findIndex(c => c.unlocked && !c.complete);
  const totals: StoryTotals = {
    lessonsDone: storyLessons.filter(l => l.completed && !l.skipped).length, lessons: storyLessons.length,
    stars: Object.values(lessonStars).reduce((sum, n) => sum + n, 0) + STORY_CHAPTERS.reduce((sum, c) => sum + bossStars(c, botStars), 0),
    chaptersDone: chapters.filter(c => c.complete).length, chapters: chapters.length,
  };

  return (
    <section id="story" ref={page} className="story" aria-label={t('page.label')}>
      <h1 className="sr-only">{t('page.title')}</h1>
      {offer && (
        <PlacementModal rating={offer.rating} through={offer.through}
          onAccept={() => { acceptPlacement(offer.through); setOffer(null); }}
          onDecline={() => { declinePlacement(); setOffer(null); }} />
      )}
      <div className="world">
        {chapters.map(({ chapter, lessons, unlocked }, index) => (
          <Land key={chapter.id} chapter={chapter} index={index} lessons={lessons} unlocked={unlocked} here={index === here}
            botStars={botStars} lessonStars={lessonStars} />
        ))}
        {away && (
          <button type="button" className="story-find button" onClick={() => jumpToNext(page.current, true)}>
            <PlayerFace className="player-face" size={36}><img src={STORY_ART.cheer} alt="" width="36" height="36" /></PlayerFace>{t('page.find')}
          </button>
        )}
      </div>
      <StoryLog profile={profile} totals={totals} check={offersCheck} />
    </section>
  );
}

// ── Focus-mode routes ────────────────────────────────────────────────────────

/** /story/lesson/<slug> — the story entrance to a lesson; hands over to the
 *  lesson route, where LessonFocusGate renders it shell-less while the flag holds. */
export function StoryLessonEntry() {
  const { slug, step } = useParams();
  if (!slug) return <Navigate to="/story" replace />;
  enterStoryLesson(slug);
  const index = step && Number.isInteger(Number(step)) ? Number(step) - 1 : undefined;
  return <Navigate to={lessonPath(slug, index)} replace />;
}

/** The lessons route element: the normal page, or — while a story lesson holds
 *  the focus flag — the same page in focus mode (no rail, no header). */
export function LessonFocusGate() {
  const { slug } = useParams();
  const focused = storyLessonFocus(slug);

  // Another lesson (or the library list) opens: the story run is over.
  useEffect(() => { if (slug && !focused) leaveStoryLesson(); }, [slug, focused]);

  if (!focused) return <LessonsPage />;
  // The lesson draws its own header (exit, step bars); the gate adds the exit modal around it.
  return <FocusMode onExit={leaveStoryLesson}><LessonsPage /></FocusMode>;
}

/** A step without the app's frame around it brings the page's main part and heading itself. */
function Alone({ title, children }: { title: string; children: ReactNode }) {
  return <main><h1 className="sr-only">{title}</h1><FocusMode>{children}</FocusMode></main>;
}

/** /story/gauntlet/<chapterId>: three puzzles on what the chapter taught. */
export function StoryGauntletPage() {
  const { t } = useTranslation('story');
  const chapter = chapterById(useParams().chapterId);
  if (!chapter) return <Navigate to="/story" replace />;
  return <Alone title={`${chapter.title}: ${t('node.gauntlet')}`}><GauntletNode chapter={chapter} /></Alone>;
}

/** /story/boss/<chapterId>: the boss at the end of the chapter, and the game against them. */
export function StoryBossPage() {
  const chapter = chapterById(useParams().chapterId);
  return chapter ? <Alone title={chapter.title}><BossNode chapter={chapter} /></Alone> : <Navigate to="/story" replace />;
}
