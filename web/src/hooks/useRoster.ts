// Everyone there is to play and how each of them stands to you. The wide lobby and the phone's show the same people.
import { useMemo } from 'react';
import { COACH_BOT, coachRating, type Bot } from '../data/bots';
import { keptCount, lockOf, type BotCollection } from '../data/collections';
import { isKept, loadEvents } from '../lib/events';
import { sharedNames } from '../lib/botName';
import { loadStars, starsKey } from '../lib/stars';
import type { useBotCollections } from './useBotCollections';

export interface BotPick { bot: Bot; collection: BotCollection }
export type Difficulty = 'fair' | 'hard' | 'easy' | 'boss';

/** How hard a bot is for you, from the gap between its rating and yours. */
export function difficulty(elo: number, yours: number): Difficulty {
  const gap = elo - yours;
  return gap < -250 ? 'easy' : gap < 100 ? 'fair' : gap < 400 ? 'hard' : 'boss';
}
/** Your own level first, then the ones to grow into. */
export const NEAR_FIRST: readonly Difficulty[] = ['fair', 'hard', 'easy', 'boss'];

/** `level` is Stockfish's skill level: its stars are kept for each. */
export function useRoster({ collections, rating, suggestion: { target } }: ReturnType<typeof useBotCollections>, level = 1) {
  const stars = loadStars();
  const progress = loadEvents();

  // Each once, from where they live. In an event somebody else's bot only wears a costume.
  const everyone = useMemo(() => {
    const seen = new Set<string>();
    return collections.filter(c => c.kind !== 'season').flatMap((collection): BotPick[] => collection.bots.map(bot => ({ bot, collection })))
      .filter(({ bot }) => !seen.has(bot.id) && !!seen.add(bot.id));
  }, [collections]);
  const shared = useMemo(() => sharedNames(everyone.map(({ bot }) => bot)), [everyone]);

  const ratingOf = (bot: Bot) => bot.coach ? coachRating(target) : bot.elo;
  const distance = ({ bot }: BotPick) => Math.abs(ratingOf(bot) - target);
  const beaten = ({ bot, collection }: BotPick) => collection.kind === 'season'
    ? isKept(collection.id, bot.id, progress) : (stars[starsKey(bot, level, collection)] ?? 0) >= 3;
  const lock = ({ bot, collection }: BotPick) => lockOf(collection, bot, progress);
  const byDistance = (picks: readonly BotPick[]) => [...picks].sort((a, b) => distance(a) - distance(b));
  /** Who to play first among these: near your level, open, and somebody you have not beaten yet. */
  const nearest = (picks: readonly BotPick[]) => {
    const open = byDistance(picks.filter(pick => !pick.bot.coach && !lock(pick)));
    return open.find(pick => !beaten(pick)) ?? open[0] ?? picks[0];
  };

  return {
    everyone, shared, distance, beaten, lock, byDistance, nearest,
    coach: { bot: COACH_BOT, collection: collections.find(c => c.id === 'always')! } as BotPick,
    /** Somebody for a first game: a person, not an engine or a legend. */
    next: nearest(everyone.filter(({ collection: c }) => c.kind !== 'core' || c.id === 'always')),
    /** The event that is on. Of two, the one that leaves first. */
    event: collections.filter(c => c.kind === 'season' && c.status === 'live').sort((a, b) => a.end! - b.end!)[0] as BotCollection | undefined,
    /** What to write under a bot: its rating, or Stockfish's level. */
    strength: (bot: Bot) => bot.id === 'sf18' ? `L${level}` : ratingOf(bot),
    levelOf: (bot: Bot) => difficulty(ratingOf(bot), rating ?? target),
    /** How many of a collection you have beaten. An event counts those you beat while it was on. */
    won: (collection: BotCollection) => collection.kind === 'season' ? keptCount(collection, progress)
      : collection.bots.filter(bot => beaten({ bot, collection })).length,
    /** Everyone whose name, trade or habits have these words in them. */
    find: (words: string) => {
      const q = words.trim().toLowerCase();
      return everyone.filter(({ bot }) => `${bot.name} ${bot.kind} ${bot.tags.join(' ')}`.toLowerCase().includes(q));
    },
  };
}
export type Roster = ReturnType<typeof useRoster>;
