import { Chess } from 'chess.js';
import { seeded } from '../drills';
import { after, attackers, inCheck, isMate, legalMoves, scatter, squaresOf } from './board';
import type { Pieces, Size } from './types';

const BOARD: Size = [8, 8];
const fen = (pieces: Pieces, turn: 'w' | 'b') => {
  const rows = [];
  for (let rank = 8; rank > 0; rank--) rows.push([...'abcdefgh'].map(file => pieces[file + rank] ?? '1').join('').replace(/1+/g, run => String(run.length)));
  return `${rows.join('/')} ${turn} - - 0 1`;
};
const MEN = ['Q', 'q', 'R', 'r', 'B', 'b', 'N', 'n', 'P', 'p', 'P', 'p', 'P', 'p', 'R', 'n'];

test('the moves are those of chess, on two hundred random positions', () => {
  const rng = seeded(11);
  for (let i = 0; i < 200; i++) {
    const pieces = scatter(rng, BOARD, ['K', 'k', ...rng.shuffle(MEN).slice(0, 4 + (i % 12))]);
    for (const white of [true, false]) {
      const chess = new Chess(fen(pieces, white ? 'w' : 'b'), { skipValidation: true });
      if (new Chess(fen(pieces, white ? 'b' : 'w'), { skipValidation: true }).isCheck()) continue; // the other king could be taken
      const theirs = new Set(chess.moves({ verbose: true }).map(move => move.from + move.to));
      expect(new Set(legalMoves(pieces, white, BOARD).map(move => move.join('')))).toEqual(theirs);
      expect(inCheck(pieces, white, BOARD)).toBe(chess.isCheck());
      expect(isMate(pieces, white, BOARD)).toBe(chess.isCheckmate());
    }
  }
});

test('who attacks a square is the same as in chess.js', () => {
  const rng = seeded(5);
  for (let i = 0; i < 60; i++) {
    const pieces = scatter(rng, BOARD, ['K', 'k', ...rng.shuffle(MEN).slice(0, 10)]);
    const chess = new Chess(fen(pieces, 'w'), { skipValidation: true });
    for (const name of squaresOf(BOARD)) {
      expect(attackers(pieces, name, true, BOARD).sort()).toEqual([...chess.attackers(name as 'a1', 'w')].sort());
      expect(attackers(pieces, name, false, BOARD).sort()).toEqual([...chess.attackers(name as 'a1', 'b')].sort());
    }
  }
});

test('a small board ends at its own edge, and a pawn becomes a queen on its last rank', () => {
  expect(legalMoves({ a1: 'R' }, true, [3, 2]).map(([, to]) => to).sort()).toEqual(['a2', 'b1', 'c1']);
  expect(after({ b4: 'P' }, 'b4', 'b5', [5, 5])).toEqual({ b5: 'Q' });
  expect(squaresOf([2, 2])).toEqual(['a2', 'b2', 'a1', 'b1']);
  expect(squaresOf([2, 2], true)).toEqual(['b1', 'a1', 'b2', 'a2']);
});
