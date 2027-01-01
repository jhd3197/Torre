// The positions of a finished game, worked out in the browser: enough of a BoardState to draw every
// position and to describe every move (who attacks what, who is in check). It plays moves that were
// legal when they were played, so there is no legality check here, and `legal` stays empty: a
// recorded game is watched, not played.
import { applyUci, fromFen, squareName, type StagePosition } from './stage';
import { START_FEN } from './format';
import type { BoardState, Color, Move } from '../types';

const DIAGONALS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const LINES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const SLIDES: Record<string, number[][]> = { b: DIAGONALS, r: LINES, q: [...DIAGONALS, ...LINES] };

const isWhite = (symbol: string) => symbol === symbol.toUpperCase();
const inside = (file: number, row: number) => file >= 0 && file < 8 && row >= 0 && row < 8;

/** The squares a piece attacks, pieces in the way included as the last square of a line. */
function attacks(pieces: Map<number, string>, square: number, symbol: string): number[] {
  const file = square % 8, row = Math.floor(square / 8), kind = symbol.toLowerCase(), found: number[] = [];
  if (kind === 'p') {
    const ahead = row + (isWhite(symbol) ? -1 : 1);
    for (const side of [file - 1, file + 1]) if (inside(side, ahead)) found.push(ahead * 8 + side);
    return found;
  }
  const slides = SLIDES[kind];
  for (const [df, dr] of slides ?? (kind === 'n' ? JUMPS : [...DIAGONALS, ...LINES])) {
    let f = file + df, r = row + dr;
    while (inside(f, r)) {
      found.push(r * 8 + f);
      if (!slides || pieces.has(r * 8 + f)) break;
      f += df;
      r += dr;
    }
  }
  return found;
}

/** The pieces of a position as FEN writes them, with the side to move: one text per position. */
function placement(pieces: Map<number, string>, turn: Color): string {
  const rows = Array.from({ length: 8 }, (_, row) => Array.from({ length: 8 }, (_, file) => pieces.get(row * 8 + file) ?? ' ').join('')
    .replace(/ +/g, gap => String(gap.length)));
  return `${rows.join('/')} ${turn === 'white' ? 'w' : 'b'}`;
}

function boardOf(position: StagePosition, result: string | null, termination: string | null): BoardState {
  const pieces = new Map(position.pieces.map(piece => [piece.square, piece.symbol]));
  const turn: Color = position.turn === 'w' ? 'white' : 'black';
  const control: BoardState['control'] = {};
  for (let square = 0; square < 64; square++) control[squareName(square)] = { white: [], black: [] };
  for (const [square, symbol] of pieces) {
    for (const target of attacks(pieces, square, symbol)) control[squareName(target)][isWhite(symbol) ? 'white' : 'black'].push(squareName(square));
  }
  const king = [...pieces].find(([, symbol]) => symbol === (turn === 'white' ? 'K' : 'k'))?.[0];
  const attacked = king !== undefined && control[squareName(king)][turn === 'white' ? 'black' : 'white'].length > 0;
  return {
    fen: placement(pieces, turn), turn, pieces: Object.fromEntries([...pieces].map(([square, symbol]) => [squareName(square), symbol])),
    legal: [], check: attacked ? squareName(king) : null, result, termination, plans: {}, control,
  };
}

/** Every position of a game: boards[0] before the first move (the standard start, or `start`), boards[n] after move n. */
export function replayBoards(moves: Move[], result: string | null = null, termination: string | null = null, start = START_FEN): BoardState[] {
  let position = fromFen(start);
  const boards = [boardOf(position, null, null)];
  moves.forEach((move, i) => {
    ({ position } = applyUci(position, move.uci));
    const last = i === moves.length - 1;
    boards.push(boardOf(position, last ? result : null, last ? termination : null));
  });
  return boards;
}

/** How many earlier positions are the same as the one after move `ply`, with the same side to move. */
export const repeats = (boards: BoardState[], ply: number) => boards.slice(0, ply).filter(board => board.fen === boards[ply].fen).length;

