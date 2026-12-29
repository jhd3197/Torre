// What to do next: the current step of the story, and the other thing worth doing today.
import type { TFunction } from 'i18next';
import { STORY_CHAPTERS, type StoryChapter } from '../data/story';
import type { Bot } from '../data/bots';
import { resumeStep, storyLessonPath } from '../components/story/lessonResume';
import type { LessonCatalog, PuzzleCatalog } from '../types';
import { PAGE_ART, PROGRESS_ART, PUZZLE_ART, storyChapterArt } from './art';
import { lessonPath, puzzlePath, PUZZLE_MISSED, PUZZLE_TODAY } from './routes';
import { loadStars } from './stars';
import { chapterNodes, chapterUnlocked, nodeStates, type StoryNode } from './story';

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

export const nodePath = ({ chapter, node }: ContinueNode) =>
  node.kind === 'lesson' ? storyLessonPath(node.lesson!)
    : node.kind === 'gauntlet' ? `/story/gauntlet/${chapter.id}`
      : `/story/boss/${chapter.id}`;

export const nodeTitle = ({ chapter, node }: ContinueNode, t: TFunction<'home'>, boss?: Bot) =>
  node.kind === 'lesson' ? node.lesson!.title
    : node.kind === 'gauntlet' ? t('hero.gauntletTitle')
      : t('hero.bossTitle', { name: boss?.name ?? chapter.bossBotId });

export const nodeKind = (node: StoryNode) => node.kind === 'lesson' ? 'lesson' : node.kind === 'gauntlet' ? 'gauntlet' : 'boss';

/** "Chapter 1 · First moves · Lesson" */
export const nodeLine = ({ chapter, index, node }: ContinueNode, t: TFunction<'home'>) =>
  t('hero.chapter', { number: index + 1, title: chapter.title, kind: t(`hero.kind.${nodeKind(node)}`) });

export function actionLabel(node: StoryNode, t: TFunction<'home'>) {
  const step = resumeStep(node.lesson);
  return step ? t('hero.resumeStep', { step, total: node.lesson!.steps }) : t(`hero.start.${nodeKind(node)}`);
}

export type CatalogState = LessonCatalog | null | 'failed';
export type TodaySummary = NonNullable<PuzzleCatalog['today']>;

export interface HomeProps {
  catalog: CatalogState; boss?: Bot; puzzles: PuzzleCatalog | null;
  /** Today's set when it is the hero, for someone who knows the game. */
  today: TodaySummary | null;
}

export const todayText = (t: TFunction<'puzzles'>, { done, total }: TodaySummary) =>
  done ? t('today.progress', { done, total }) : t('today.card', { count: total });

/** `short` is the detail in half a line, for the rows on a phone. */
export interface OtherStep { to: string; art: string; title: string; detail: string; short?: string; action: string; begun: boolean }

/** The other next step, beside the hero: the next lesson when the hero is today's puzzles, or the puzzles when it is
 *  the lesson. With the puzzles done, one specific thing from saved progress, even when the story map points elsewhere. */
export function otherStep({ catalog, boss, puzzles, today }: HomeProps, t: TFunction<'home'>, tPuzzles: TFunction<'puzzles'>): OtherStep | null {
  const known = catalog && catalog !== 'failed' ? catalog : null;
  if (today) {
    const story = known && continueNode(known);
    if (!story) return null;
    const begun = !!resumeStep(story.node.lesson);
    return { to: nodePath(story), art: storyChapterArt(story.chapter.id), title: nodeTitle(story, t, boss), detail: nodeLine(story, t),
      short: t('phone.chapter', { number: story.index + 1, kind: t(`hero.kind.${nodeKind(story.node)}`) }),
      action: tPuzzles(begun ? 'today.resume' : 'today.start'), begun };
  }
  const waiting = puzzles?.today && puzzles.today.done < puzzles.today.total ? puzzles.today : null;
  if (waiting) return { to: puzzlePath(PUZZLE_TODAY), art: PAGE_ART.Puzzles, title: tPuzzles('today.title'), detail: todayText(tPuzzles, waiting),
    short: waiting.done ? todayText(tPuzzles, waiting) : t('phone.picked', { count: waiting.total }),
    action: tPuzzles(waiting.done ? 'today.resume' : 'today.start'), begun: waiting.done > 0 };
  const due = puzzles?.review_id;
  if (due) return { to: puzzlePath(PUZZLE_MISSED, due), art: PUZZLE_ART.missed, title: t('practice.remember'), detail: t('practice.recall'),
    action: t('practice.reviewOne'), begun: false };
  const lesson = known?.lessons.filter(l => resumeStep(l) && l.updated).sort((a, b) => b.updated!.localeCompare(a.updated!))[0];
  if (lesson) return { to: lessonPath(lesson.slug, lesson.step), art: PROGRESS_ART.study, title: t('practice.returnLesson', { title: lesson.title }),
    detail: t('practice.returnStep', { step: lesson.step + 1, total: lesson.steps }), action: t('resume.continue'), begun: true };
  const theme = puzzles?.themes?.filter(th => th.attempted > 0 && th.attempted < th.count).sort((a, b) => b.attempted - a.attempted)[0];
  return theme ? { to: puzzlePath(theme.slug), art: PUZZLE_ART[theme.slug] ?? PAGE_ART.Puzzles, title: t('practice.again'),
    detail: t('practice.fresh', { theme: theme.title }), action: t('resume.continue'), begun: true } : null;
}
