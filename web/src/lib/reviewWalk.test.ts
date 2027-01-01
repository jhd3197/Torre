import type { BoardState, EngineResult, GameDetail, Grade } from '../types';
import { graphY, mateFor, moveNumber, rightMoves, standing, tell, worth, type Walk } from './reviewWalk';

const line = (cp: number | null, uci: string, san: string, mate: number | null = null) => ({ cp: cp as number, mate, uci: [uci], moves: [san], depth: 14 });
const say = (key: string, values?: Record<string, string | number>) => [key, ...Object.values(values ?? {})].join(' ');

/** A game of one move with the analysis before and after it. */
function walkOf({ before, after = [], grade, values, slip = true, pieces = {}, next, you = 'white', san = 'Qh5' }: {
  before: ReturnType<typeof line>[]; after?: ReturnType<typeof line>[]; grade: Grade; values: [number, number];
  slip?: boolean; pieces?: Record<string, string>; next?: string; you?: 'white' | 'black'; san?: string;
}) {
  const moves = [{ uci: 'd1h5', san }, ...(next ? [{ uci: next, san: 'reply' }] : [])];
  const board = { pieces } as BoardState;
  return {
    game: { initialFen: `8/8/8/8/8/8/8/8 ${you[0]} - - 0 7`, moves, headers: {} } as unknown as GameDetail, you, last: moves.length,
    boards: [board, board, board], results: [{ lines: before } as EngineResult, { lines: after } as EngineResult, null],
    values, grades: [null, grade], slips: slip ? [1] : [], stops: [1],
  } satisfies Walk;
}

test('a position is worth the same lead to either side, and a mate more than any lead', () => {
  expect(worth({ cp: 80, mate: null }, 'white')).toBe(80);
  expect(worth({ cp: 80, mate: null }, 'black')).toBe(-80);
  expect(worth({ cp: null, mate: -2 }, 'black')).toBeGreaterThan(5000);
  expect(worth(null, 'white')).toBe(0);
  expect(mateFor(line(null, 'd1h5', 'Qh5', -3), 'black')).toBe(3);
  expect(mateFor(line(null, 'd1h5', 'Qh5', -3), 'white')).toBe(0);
  expect([-500, -200, 0, 200, 500].map(standing)).toEqual([0, 1, 2, 3, 4]);
});

test('a game that starts later keeps its own move numbers', () => {
  expect(moveNumber(walkOf({ before: [], grade: 'good', values: [0, 0] }).game, 1)).toBe(7);
});

test('every move about as good as the best one counts as right, and never the one played', () => {
  const walk = walkOf({ before: [line(50, 'g1f3', 'Nf3'), line(40, 'd1h5', 'Qh5'), line(20, 'b1c3', 'Nc3'), line(-20, 'a2a3', 'a3')], grade: 'mistake', values: [50, -200] });
  expect(rightMoves(walk, 1).map(l => l.moves[0])).toEqual(['Nf3', 'Nc3']);
});

test('a blunder says what it cost: the piece that was taken, or could be', () => {
  const lost = { before: [line(20, 'g1f3', 'Nf3')], after: [line(-700, 'g6h5', 'gxh5')], grade: 'blunder' as Grade, values: [20, -700] as [number, number], pieces: { h5: 'Q' } };
  expect(tell(walkOf({ ...lost, next: 'g6h5' }), 1, 'Ivo', say)).toMatchObject({ pose: 'shocked', title: 'blunder Qh5', text: 'took Ivo piece.q gxh5 after.0', brief: 'took Ivo piece.q gxh5' });
  expect(tell(walkOf({ ...lost, next: 'a7a6' }), 1, 'Ivo', say).text).toMatch(/^couldTake Ivo piece.q/);
  // Against Rooky it was Rooky who took it.
  expect(tell(walkOf({ ...lost, next: 'g6h5' }), 1, null, say).text).toMatch(/^coachTook/);
});

test('a slip without a lost piece says how the game turned', () => {
  const walk = walkOf({ before: [line(20, 'g1f3', 'Nf3')], grade: 'mistake', values: [20, -200] });
  expect(tell(walk, 1, 'Ivo', say)).toEqual({ pose: 'sheepish', title: 'mistake Qh5', text: 'before.2 after.1', brief: undefined });
  const ahead = walkOf({ before: [line(900, 'g1f3', 'Nf3')], grade: 'mistake', values: [900, 500] });
  expect(tell(ahead, 1, 'Ivo', say).text).toBe('gaveBack');
});

test('a missed mate is a miss with a number, and the best move says why it was one', () => {
  expect(tell(walkOf({ before: [line(null, 'g1f3', 'Nf3', 2)], grade: 'miss', values: [9998, 300] }), 1, 'Ivo', say)).toMatchObject({ title: 'missedMate Qh5', text: 'hadMate 2' });
  const good = { slip: false, grade: 'best' as Grade };
  expect(tell(walkOf({ ...good, before: [line(10, 'd1h5', 'Qh5'), line(-400, 'a2a3', 'a3')], values: [10, 10] }), 1, 'Ivo', say)).toMatchObject({ pose: 'proud', title: 'best Qh5', text: 'only' });
  expect(tell(walkOf({ ...good, before: [line(500, 'd1h5', 'Qxh5'), line(450, 'a2a3', 'a3')], values: [500, 500], pieces: { h5: 'r' }, san: 'Qxh5' }), 1, 'Ivo', say).text).toBe('takes prize.r keep.4');
  expect(tell(walkOf({ ...good, before: [line(null, 'd1h5', 'Qh5#', 1)], values: [9999, 10000], san: 'Qh5#' }), 1, 'Ivo', say).text).toBe('mated');
});

test('the graph goes up when you do better and never leaves its box', () => {
  expect(graphY(0, 60)).toBe(30);
  expect(graphY(300, 60)).toBeLessThan(30);
  expect(graphY(-300, 60)).toBeGreaterThan(30);
  expect(graphY(10000, 60)).toBeGreaterThanOrEqual(3);
  expect(graphY(-10000, 60)).toBeLessThanOrEqual(57);
});
