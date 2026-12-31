import type { PlaySave } from './storage';
import { outcomeFor } from './stars';

// Keep a pointer, never a second copy of the moves. The lesson is recomputed
// from the current save only when opened. A rematch invalidates the pointer.
const moveKey = () => 'torre-return-move';

function marker() {
  try { return JSON.parse(localStorage.getItem(moveKey()) ?? 'null'); }
  catch { return null; }
}

function mark(id: string, at: number) {
  try { localStorage.setItem(moveKey(), JSON.stringify({ id, at })); }
  catch { /* A review still works without persistent storage. */ }
}

export function availableMove(game: PlaySave | null): number {
  if (!game?.rewarded || !game.gameId || !game.result || outcomeFor(game.result, game.playerColor) !== 'loss') return 0;
  const saved = marker();
  return saved?.id === game.gameId && Number.isFinite(saved.at) ? saved.at : 0;
}

export function rememberMove(game: PlaySave) {
  if (!game.gameId || !game.result || outcomeFor(game.result, game.playerColor) !== 'loss') return;
  // Reopening the results after solving must not put the exercise back.
  if (marker()?.id !== game.gameId) mark(game.gameId, Date.now());
}

export function finishMove(game: PlaySave) {
  if (game.gameId && availableMove(game)) mark(game.gameId, 0);
}
