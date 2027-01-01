// Stars: up to three per game, and the best result against each bot, kept in this browser.
import type { Bot } from '../data/bots';
import type { BotCollection } from '../data/collections';
import type { Color } from '../types';

const STARS_KEY = 'chess-jd-stars-v1';

/** Moves of your own that count as playing a game out, win or lose. */
export const FULL_GAME_MOVES = 20;

/** A goal, named as in the `play` locale's result.goals. */
export interface StarGoal { id: 'last' | 'avoid' | 'win'; earned: boolean }

export type Outcome = 'win' | 'draw' | 'loss';

export function outcomeFor(result: string, you: Color): Outcome {
  if (result === '1/2-1/2') return 'draw';
  return (result === '1-0') === (you === 'white') ? 'win' : 'loss';
}

/** The three goals of a finished game: play it out, don't lose, win. */
export function starGoals(result: string, you: Color, yourMoves: number): StarGoal[] {
  const outcome = outcomeFor(result, you);
  return [
    { id: 'last', earned: outcome !== 'loss' || yourMoves >= FULL_GAME_MOVES },
    { id: 'avoid', earned: outcome !== 'loss' },
    { id: 'win', earned: outcome === 'win' },
  ];
}

/** Where a bot's stars are kept: Stockfish's per skill level, and an event's bots (on its rating ladder) apart
 *  from the same bot at its usual rating. */
export const starsKey = (bot: Pick<Bot, 'id'>, level: number, collection?: BotCollection) =>
  bot.id === 'sf18' ? `sf18-l${level}` : collection?.kind === 'season' ? `${collection.id}:${bot.id}` : bot.id;

export const starCount = (goals: StarGoal[]) => goals.filter(goal => goal.earned).length;

export function loadStars(): Record<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(STARS_KEY) ?? '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

/** Keep the best star count against `botId`; returns true when it improved. */
export function recordStars(botId: string, stars: number): boolean {
  const all = loadStars();
  if ((all[botId] ?? 0) >= stars) return false;
  all[botId] = stars;
  try { localStorage.setItem(STARS_KEY, JSON.stringify(all)); } catch { /* storage unavailable */ }
  return true;
}

export const totalStars = () => Object.values(loadStars()).reduce((sum, n) => sum + n, 0);

/** Forget every bot's stars (Settings' reset). */
export function clearStars() {
  try { localStorage.removeItem(STARS_KEY); } catch { /* storage unavailable */ }
}
