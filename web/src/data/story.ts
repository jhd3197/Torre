// The Story campaign: seven chapters, one per lesson category, in a fixed
// pedagogical order. Each chapter ends with a puzzle gauntlet on its themes and
// a boss game against a character bot; boss strength rises strictly monotonically.
// Their names and taglines are interface strings (locales/<lang>/story.json), so Home can show them
// without the texts of every bot and opening (i18n/content.ts).
import type { LessonCategory } from '../types';
import i18n from '../i18n';

export interface StoryChapter {
  id: string;
  title: string;
  category: LessonCategory;
  tagline: string;
  /** Puzzle pack slugs (puzzles/*.json) the gauntlet draws from, cycled in order. */
  gauntletThemes: string[];
  /** Character bot id (data/bots.ts) guarding the chapter. */
  bossBotId: string;
}

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'first-moves', category: 'basics',
    gauntletThemes: ['hanging-piece', 'mate-in-1'],
    bossBotId: 'charlie-scout',
  },
  {
    id: 'the-mating-net', category: 'checkmates',
    gauntletThemes: ['mate-in-1', 'back-rank-mate', 'mate-in-2'],
    bossBotId: 'alon-luz',
  },
  {
    id: 'opening-ideas', category: 'openings',
    gauntletThemes: ['trapped-piece', 'mate-in-2'],
    bossBotId: 'rosie-reed',
  },
  {
    id: 'tricks-of-the-trade', category: 'tactics',
    gauntletThemes: ['pin', 'fork', 'skewer'],
    bossBotId: 'hazel-snap',
  },
  {
    id: 'the-quiet-board', category: 'strategy',
    gauntletThemes: ['quiet-move', 'defensive-move'],
    bossBotId: 'marcus-moss',
  },
  {
    id: 'the-last-twenty-moves', category: 'endgames',
    gauntletThemes: ['pawn-endgame', 'rook-endgame'],
    bossBotId: 'paloma-sol',
  },
  {
    id: 'the-immortals', category: 'history',
    gauntletThemes: ['sacrifice', 'deflection', 'attraction'],
    bossBotId: 'esperanza-gil',
  },
].map(chapter => ({
  ...chapter,
  get title() { return i18n.t(`chapters.${chapter.id}.title`, { ns: 'story' }); },
  get tagline() { return i18n.t(`chapters.${chapter.id}.tagline`, { ns: 'story' }); },
}) as StoryChapter);

export const chapterById = (id: string | undefined) => STORY_CHAPTERS.find(chapter => chapter.id === id);
