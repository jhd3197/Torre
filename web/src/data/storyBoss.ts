// The bosses' cards. Apart from data/story.ts, so reading the chapters does not load the whole bot list.
import { botById, isPlayable, type Bot } from './bots';
import type { StoryChapter } from './story';

/** The boss of a chapter, when the id resolves to a playable character. */
export const chapterBoss = (chapter: StoryChapter): Bot | undefined => {
  const bot = botById(chapter.bossBotId);
  return bot && isPlayable(bot) && bot.avatar ? bot : undefined;
};
