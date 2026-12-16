import type { GameSummary } from '../types';
import { api, ApiError } from './api';

export const FIRST_PAGE = 6;

export type GameResult = 'win' | 'loss' | 'draw';
export type GameFilter = 'all' | GameResult;

export interface ArchiveOverview {
  counts: Record<GameResult, number>;
  form: GameSummary[];
  rated: GameSummary[];
}

export interface GamePage {
  games: GameSummary[];
  engine: boolean;
  total?: number;
  matched?: number;
  revision?: string;
  overview?: ArchiveOverview;
}

export async function firstPage(signal: AbortSignal): Promise<GamePage> {
  try {
    return await api<GamePage>('api/games', { limit: FIRST_PAGE }, signal);
  } catch (error) {
    // A newer interface can still open an older, GET-only studio.
    if (signal.aborted || !(error instanceof ApiError) || ![404, 405].includes(error.status)) throw error;
    return api<GamePage>('api/games', undefined, signal);
  }
}

export function resultOf(game: GameSummary): GameResult | null {
  return game.user_result === 1 ? 'win' : game.user_result === 0 ? 'loss' : game.user_result === 0.5 ? 'draw' : null;
}

/** Older studios send a complete list. Derive their overview locally without a second call. */
export function overviewOf(page: GamePage) {
  const { games, overview, revision } = page;
  const total = page.total ?? games.length;
  if (overview) return { ...overview, total, revision };
  const counts = { win: 0, draw: 0, loss: 0 };
  const form: GameSummary[] = [];
  for (const game of games) {
    const result = resultOf(game);
    if (result) {
      counts[result]++;
      if (form.length < 20) form.push(game);
    }
  }
  return { total, counts, form, rated: games.filter(game => Number(game.user_rating) > 0), revision };
}
