import type { StoryCheckResult } from '../types';
import type { BotResult } from './gameLibrary';

export interface BotSuggestion {
  target: number;
  reason: 'start' | 'story' | 'rating' | 'win' | 'draw' | 'loss';
}

// These are practice opponents to try, never estimates of the player's Elo.
const STORY_TARGET = { starter: 350, learning: 500, ready: 800 };

export function suggestBot(rating: number | null, placement?: StoryCheckResult, recent: BotResult[] = []): BotSuggestion {
  const base = rating ?? (placement ? STORY_TARGET[placement.band] : 450);
  const [last, ...earlier] = recent;
  if (last?.result === 'loss') {
    // Losing to a grandmaster gives no evidence the player should face another one.
    // Stay near a previous win/draw, and step down from the opponent who just won.
    const anchor = earlier.find(g => g.result !== 'loss' && g.elo)?.elo ?? base;
    const step = earlier[0]?.result === 'loss' ? 200 : 125;
    return { target: Math.max(300, Math.min(anchor, (last.elo ?? anchor) - step)), reason: 'loss' };
  }
  if (last?.elo) {
    return { target: last.elo + (last.result === 'win' ? 75 : 0), reason: last.result };
  }
  return { target: base, reason: rating ? 'rating' : placement ? 'story' : 'start' };
}
