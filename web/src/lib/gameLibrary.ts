import type { GameSummary } from '../types';
import { api, ApiError } from './api';

export const FIRST_PAGE = 6;

export type GameResult = 'win' | 'loss' | 'draw';
export type GameFilter = 'all' | GameResult;
export interface BotResult { result: GameResult; elo: number | null }
export interface Rival { opponent: string; bot_id?: string | null; counts: Record<GameResult, number> }

export interface ArchiveOverview {
  counts: Record<GameResult, number>;
  form: GameSummary[];
  rated: GameSummary[];
  bot_form?: BotResult[];
  /** The opponent met most, and the win against the strongest one. Older servers send neither. */
  rival?: Rival | null;
  best_win?: GameSummary | null;
}

export interface GamePage {
  games: GameSummary[];
  engine: boolean;
  total?: number;
  matched?: number;
  revision?: string;
  overview?: ArchiveOverview;
  /** With a bot filter: the whole record against that bot. */
  counts?: Record<GameResult, number>;
}

/** Older games, and those with a bot that has no portrait, saved only its id: "granny-rose", "v2024.02".
 *  A name has a capital or a space. */
const oldBotId = (game: GameSummary) =>
  game.type === 'studio' && /^[a-z0-9.-]+$/.test(game.opponent ?? '') ? game.opponent : undefined;

/** A page of the library, for the search and filters given. */
export async function gamesPage(request: object | undefined, signal: AbortSignal): Promise<GamePage> {
  const page = await api<GamePage>('api/games', request, signal);
  if (!Array.isArray(page?.games)) return page;
  const { overview } = page;
  // The shell requests the first six games on every route. Leave the roster and
  // its translations to pages that show bots unless there are old ids to resolve.
  if (!page.games.some(oldBotId) && !overview?.form.some(oldBotId)) return page;
  const roster = await import('../data/bots').catch(() => null);
  if (!roster) return page; // A missing chunk must not hide the games.
  const named = (game: GameSummary): GameSummary => {
    const id = oldBotId(game);
    const bot = id && roster.botById(id);
    return bot ? { ...game, opponent: bot.name } : game;
  };
  return { ...page, games: page.games.map(named), ...(overview ? { overview: { ...overview, form: overview.form.map(named) } } : {}) };
}

export async function firstPage(signal: AbortSignal): Promise<GamePage> {
  try {
    return await gamesPage({ limit: FIRST_PAGE }, signal);
  } catch (error) {
    // A newer interface can still open an older, GET-only studio.
    if (signal.aborted || !(error instanceof ApiError) || ![404, 405].includes(error.status)) throw error;
    return gamesPage(undefined, signal);
  }
}

export function resultOf(game: GameSummary): GameResult | null {
  return game.user_result === 1 ? 'win' : game.user_result === 0 ? 'loss' : game.user_result === 0.5 ? 'draw' : null;
}

export function countResults(games: GameSummary[]): Record<GameResult, number> {
  const counts = { win: 0, draw: 0, loss: 0 };
  for (const game of games) {
    const result = resultOf(game);
    if (result) counts[result]++;
  }
  return counts;
}

/** Older studios send a complete list. Derive their overview locally without a second call. */
export function overviewOf(page: GamePage) {
  const { games, overview, revision } = page;
  const total = page.total ?? games.length;
  if (overview) return { ...overview, total, revision };
  const form = games.filter(resultOf).slice(0, 20);
  return { total, counts: countResults(games), form, rated: games.filter(game => Number(game.user_rating) > 0), bot_form: undefined,
    rival: undefined, best_win: undefined, revision };
}
