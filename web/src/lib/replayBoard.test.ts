// The positions of a finished game, worked out without the server.
import { repeats, replayBoards } from './replayBoard';
import type { Move } from '../types';

const line = (text: string): Move[] => text.split(' ').map(uci => ({ uci, san: uci }));

test('the first board is the start, and the last one carries the result', () => {
  const boards = replayBoards(line('f2f3 e7e5 g2g4 d8h4'), '0-1', 'checkmate');
  expect(boards).toHaveLength(5);
  expect(Object.keys(boards[0].pieces)).toHaveLength(32);
  expect(boards[0]).toMatchObject({ turn: 'white', check: null, result: null, termination: null, legal: [] });
  expect(boards[3].result).toBeNull();
  expect(boards[4]).toMatchObject({ turn: 'white', check: 'e1', result: '0-1', termination: 'checkmate' });
  expect(boards[4].control.e1.black).toEqual(['h4']);
});

test('castling takes the rook along, en passant takes the pawn, and a pawn becomes what it was promoted to', () => {
  const castled = replayBoards(line('e2e4 e7e5 g1f3 g8f6 f1c4 f8c5 e1g1')).at(-1)!;
  expect(castled.pieces).toMatchObject({ g1: 'K', f1: 'R' });
  expect(castled.pieces.h1).toBeUndefined();
  const passed = replayBoards(line('e2e4 a7a6 e4e5 d7d5 e5d6')).at(-1)!;
  expect(passed.pieces.d6).toBe('P');
  expect(passed.pieces.d5).toBeUndefined();
  const knight = replayBoards(line('b7a8n'), null, null, 'r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1').at(-1)!;
  expect(knight.pieces.a8).toBe('N');
  expect(knight.turn).toBe('black');
});

test('lines stop at the first piece, and that piece is attacked', () => {
  const [board] = replayBoards([]);
  expect(board.control.b1.white).toEqual(['a1']);
  expect(board.control.a3.white.sort()).toEqual(['b1', 'b2']);
  expect(board.control.a4.white).toEqual([]);
});

test('a position that comes back is counted, with the same side to move', () => {
  const boards = replayBoards(line('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'));
  expect(repeats(boards, 3)).toBe(0);
  expect(repeats(boards, 4)).toBe(1);
  expect(repeats(boards, 8)).toBe(2);
});
