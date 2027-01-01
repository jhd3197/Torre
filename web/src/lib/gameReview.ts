// The points for going over your own game: what the server offers, and what this browser remembers of it.
import { api } from './api';
import { loadPlay, savePlay } from './storage';

/** What the server says about a finished game: the points its review would pay, 0 when there are none. */
export interface ReviewPay { points: number; paid: boolean }

const isPay = (data: unknown): data is ReviewPay =>
  !!data && typeof (data as ReviewPay).points === 'number' && typeof (data as ReviewPay).paid === 'boolean';

/** The saved game keeps it, so the page still knows after a reload. */
export function rememberPay(gameId: string, pay: unknown) {
  const game = loadPlay();
  if (isPay(pay) && game?.gameId === gameId) savePlay({ ...game, review: pay });
}

/** You have seen every key move of a game: it pays once. Null when the server could not be asked. */
export async function finishReview(gameId: string): Promise<ReviewPay & { earned: number } | null> {
  try {
    const answer = await api<ReviewPay & { earned: number }>('api/played/reviewed', { gameId });
    if (!isPay(answer)) return null;
    rememberPay(gameId, { points: answer.points, paid: answer.paid });
    return { ...answer, earned: answer.earned || 0 };
  } catch { return null; }
}
