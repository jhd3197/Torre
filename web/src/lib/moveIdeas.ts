// What each move of an engine line does, read off the board: the reason a line works, move by move.
// Only facts the position shows are said; a move with nothing plain to say about it gets no words.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

/** A phrase under `explore.idea` in the board translations, with the pieces it names. */
export interface MoveIdea { key: string; piece?: string; square?: string; other?: string; otherSquare?: string }

/** Translation keys under `pieces`. */
const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

const play = (board: Chess, uci: string) =>
  board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** The enemy pieces the piece on `from` attacks. */
function targets(board: Chess, from: Square, enemy: Color) {
  return board.board().flat().filter(p => p?.color === enemy && p.type !== 'k'
    && board.attackers(p.square, enemy === 'w' ? 'b' : 'w').includes(from)) as { square: Square; type: PieceSymbol; color: Color }[];
}

function ideaOf(before: Chess, uci: string, took: string | null): { idea: MoveIdea | null; after: Chess } {
  const after = new Chess(before.fen());
  const move = play(after, uci);
  const { from, to, color: us } = move;
  const them: Color = us === 'w' ? 'b' : 'w';
  const say = (idea: MoveIdea | null) => ({ idea, after });
  const name = (type: PieceSymbol) => NAME[type];

  if (after.isCheckmate()) return say({ key: 'mate' });
  if (move.isKingsideCastle() || move.isQueensideCastle()) return say({ key: 'castle' });
  if (move.promotion) return say({ key: 'promote', piece: name(move.promotion) });
  if (move.captured) {
    return say({ key: took === to ? 'recapture' : 'take', piece: name(move.captured), square: to });
  }
  if (after.isCheck()) return say({ key: 'check' });

  // Only what the move adds: a piece it already attacked from its old square is not news.
  const already = new Set(targets(before, from, them).map(p => p.square));
  const fresh = targets(after, to, them).filter(p => !already.has(p.square));
  const threats = fresh.filter(p => VALUE[p.type] > VALUE[move.piece] || !after.attackers(p.square, them).length)
    .sort((a, b) => VALUE[b.type] - VALUE[a.type]);
  const [first, second] = threats;
  if (second) return say({ key: 'fork', piece: name(first.type), square: first.square, other: name(second.type), otherSquare: second.square });
  if (first) return say({ key: 'attack', piece: name(first.type), square: first.square });
  const rival = move.piece === 'p' && fresh.find(p => p.type === 'p');
  if (rival) return say({ key: 'challenge', square: rival.square });

  // A piece that was attacked by something cheaper, or by anything while unprotected, and now is not attacked.
  const danger = before.attackers(from, them);
  if (move.piece !== 'p' && move.piece !== 'k' && !after.attackers(to, them).length
    && danger.some(square => VALUE[before.get(square)!.type] < VALUE[move.piece] || !before.attackers(from, us).length)) {
    return say({ key: 'escape', piece: name(move.piece) });
  }
  // One of our attacked pieces gains this one as a defender.
  const saved = after.board().flat().find(p => p && p.color === us && p.type !== 'k' && p.square !== to
    && after.attackers(p.square, us).includes(to) && !before.attackers(p.square, us).includes(from)
    && before.attackers(p.square, them).length > 0);
  if (saved) return say({ key: 'protect', piece: name(saved.type), square: saved.square });
  if ((move.piece === 'n' || move.piece === 'b') && from[1] === (us === 'w' ? '1' : '8')) return say({ key: 'develop', piece: name(move.piece) });
  if (move.piece === 'p' && /^[de][45]$/.test(to)) return say({ key: 'centre' });
  return say(null);
}

/** An idea for each move of `line`, played after `before`. Empty for a position chess.js cannot read (Chess960). */
export function moveIdeas(initialFen: string, before: string[], line: string[]): (MoveIdea | null)[] {
  try {
    let board = new Chess(initialFen);
    let took: string | null = null; // the square of the last capture, where taking back is a recapture
    for (const uci of before) took = play(board, uci).captured ? uci.slice(2, 4) : null;
    return line.map(uci => {
      const { idea, after } = ideaOf(board, uci, took);
      took = board.get(uci.slice(2, 4) as Square) ? uci.slice(2, 4) : null;
      board = after;
      return idea;
    });
  } catch {
    return [];
  }
}
