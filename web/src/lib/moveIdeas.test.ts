import { moveIdeas } from './moveIdeas';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('a Colle player sees what c4 is for, and the reply', () => {
  const before = ['d2d4', 'g8f6', 'e2e3', 'd7d5', 'g1f3', 'c8g4'];
  expect(moveIdeas(START, before, ['c2c4', 'e7e6', 'b1c3', 'd5c4', 'f1c4'])).toEqual([
    { key: 'challenge', square: 'd5' },
    { key: 'protect', piece: 'pawn', square: 'd5' },
    { key: 'develop', piece: 'knight' },
    { key: 'take', piece: 'pawn', square: 'c4' },
    { key: 'recapture', piece: 'pawn', square: 'c4' },
  ]);
});

test('names forks, checks, mates, castling and promotion', () => {
  const idea = (fen: string, uci: string) => moveIdeas(fen, [], [uci])[0];
  expect(idea('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7')).toEqual({ key: 'check' });
  expect(idea('6k1/8/3r1q2/8/8/2N5/8/6K1 w - - 0 1', 'c3e4')).toEqual({ key: 'fork', piece: 'queen', square: 'f6', other: 'rook', otherSquare: 'd6' });
  expect(idea('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8')).toEqual({ key: 'mate' });
  expect(idea('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1')).toEqual({ key: 'castle' });
  expect(idea('8/P7/8/8/7k/8/8/K7 w - - 0 1', 'a7a8q')).toEqual({ key: 'promote', piece: 'queen' });
});

test('says nothing about a quiet move or a line it cannot read', () => {
  expect(moveIdeas(START, [], ['a2a3'])).toEqual([null]);
  expect(moveIdeas(START, [], ['e2e5'])).toEqual([]);
});
