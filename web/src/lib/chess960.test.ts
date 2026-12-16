import { castleMove, placedPieces } from './boardTools';
import { typedMove } from './moveInput';

test.each([
  ['f1g1', 'g1', 'f1'], ['g1h1', 'g1', 'f1'], ['e1f1', 'g1', 'f1'],
  ['d8c8', 'c8', 'd8'], ['c8a8', 'c8', 'd8'], ['e8d8', 'c8', 'd8'],
])('king and rook move together for %s', (uci, kingTo, rookTo) => {
  const from = uci.slice(0,2), to = uci.slice(2);
  const black = from[1] === '8', king = black ? 'k' : 'K', rook = black ? 'r' : 'R';
  const pieces = { [from]: king, [to]: rook };
  const board = { variant: 'chess960' as const, pieces, legal: [uci], castles: [{ uci, kingTo, rookTo }],
    turn: black ? 'black' as const : 'white' as const };
  expect(castleMove(board, from, to)).toBe(uci);
  expect(castleMove(board, to, from)).toBe(uci);
  expect(typedMove(board, kingTo[0] === 'c' ? 'O-O-O' : '0-0')).toBe(uci);
  expect(placedPieces(board, uci)).toEqual({ [kingTo]: king, [rookTo]: rook });
  expect(castleMove({ ...board, legal: [] }, from, to)).toBeNull();
  expect(pieces).toEqual({ [from]: king, [to]: rook });
});
