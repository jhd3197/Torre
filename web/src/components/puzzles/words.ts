// What a puzzle screen says: the goal, how a try went, the graded score and the coach's quips.
import type { TFunction } from 'i18next';
import i18n from '../../i18n';
import type { Puzzle, PuzzleAttempt } from '../../types';

export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;

/** The FEN the solver starts from, for move numbers. */
export function fenAfterSetup(puzzle: Puzzle) {
  const [placement, turn, castling, ep, half, full] = puzzle.fen.split(' ');
  return [placement, turn === 'w' ? 'b' : 'w', castling, ep, half, turn === 'b' ? String(Number(full) + 1) : full].join(' ');
}

/** What the solver is after, said up front: mate in so many moves, a lasting advantage, or saving the game. */
export function puzzleGoal(t: TFunction<'puzzles'>, puzzle: Puzzle) {
  if (puzzle.defense) return t('solver.goalDefense');
  if (puzzle.mate) return t('solver.goalMate', { count: Math.ceil(puzzle.moves.length / 2) });
  if (puzzle.themes.some(theme => theme.slug === 'equality')) return t('solver.goalHold');
  return t('solver.goalWin');
}

export function missText(t: TFunction<'puzzles'>, misses: string[], hinted: boolean, revealed: boolean, partial = false) {
  const parts = [];
  if (misses.length) parts.push(t('missText.triedFirst', { moves: misses.join(', ') }));
  if (revealed) parts.push(t('missText.lookedAtSolution'));
  else if (hinted) parts.push(t('missText.usedHint'));
  parts.push(partial ? t('missText.partialCredit') : t('missText.inList'));
  return parts.join(' ');
}

/** "Score 112% · 4s · speed bonus +12%": the graded score behind the rating change. */
export function scoreText(t: TFunction<'puzzles'>, result: PuzzleAttempt) {
  const parts = [t('score.score', { percent: Math.round((result.score ?? 0) * 100) })];
  if (result.seconds != null) parts.push(t('attempt.seconds', { seconds: result.seconds }));
  if (result.time_bonus) parts.push(t('score.speedBonus', { percent: Math.round(result.time_bonus * 100) }));
  return parts.join(' · ');
}

/** One side's pieces in words, "Kg1, Re1, b2, f2" (pawns as bare squares); `letters` is K, Q, R, B, N in the language. */
export function piecesInWords(fen: string, white: boolean, letters = 'KQRBN') {
  const found: [number, string][] = [];
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let file = 0;
    for (const c of row) {
      if (/\d/.test(c)) { file += Number(c); continue; }
      if ((c === c.toUpperCase()) === white) {
        const order = 'kqrbnp'.indexOf(c.toLowerCase());
        found.push([order * 100 + file * 10 + (8 - r), `${order < 5 ? letters[order] : ''}${'abcdefgh'[file]}${8 - r}`]);
      }
      file += 1;
    }
  });
  return found.sort((a, b) => a[0] - b[0]).map(([, name]) => name).join(', ');
}

/** What the coach says when a puzzle ends or a move misses (coach.* in puzzles.json); picked by the puzzle, so it varies. */
export const lineFor = (lines: string[], key: string) => lines[[...key].reduce((sum, c) => sum + c.charCodeAt(0), 0) % lines.length];

/** The coach's quips for a moment (voice.json, written natively per language). */
export type VoiceMoment = 'capture' | 'check' | 'mate' | 'wrong' | 'great' | 'fast' | 'hint' | 'streak' | 'lostPiece';
export const voiceLines = (moment: VoiceMoment) => i18n.t(`voice:${moment}`, { returnObjects: true }) as string[];

const FAST_SOLVE = 12; // seconds
const STREAK = 3;

/** Which quip a finished puzzle earns: mate first, then a streak, a fast solve, a capture, plain praise.
 *  A missed puzzle earns none (the coach's kinder "missed" lines are used instead). */
export function cleanMoment({ clean, mate, captured, seconds, streak }: {
  clean: boolean; mate: boolean; captured: boolean; seconds: number; streak: number;
}): VoiceMoment | null {
  if (!clean) return null;
  if (mate) return 'mate';
  if (streak > 0 && streak % STREAK === 0) return 'streak';
  if (seconds < FAST_SOLVE) return 'fast';
  return captured ? 'capture' : 'great';
}
