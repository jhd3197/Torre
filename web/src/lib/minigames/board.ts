// The moves of chess on a board of any size. chess.js only knows 8 by 8, and the mini-games are played on small
// boards too. No castling and no en passant: these positions have no past. board.test.ts holds it against chess.js.
import type { Pieces, Rng, Size, Square } from './types';

const NAMES: Square[] = Array.from({ length: 64 }, (_, i) => 'abcdefgh'[i % 8] + ((i >> 3) + 1));
export const square = (file: number, rank: number): Square => NAMES[rank * 8 + file];
export const fileOf = (name: Square) => name.charCodeAt(0) - 97;
export const rankOf = (name: Square) => name.charCodeAt(1) - 49;
/** A square as a number and back, for the loops that work on a row of 64. */
export const indexOf = (name: Square) => fileOf(name) + rankOf(name) * 8;
export const nameOf = (index: number): Square => NAMES[index];
export const isWhite = (piece: string) => piece < 'a';
export const isDark = (name: Square) => (fileOf(name) + rankOf(name)) % 2 === 0;

/** Every square, in the order they are drawn: from the top left corner. */
export function squaresOf(size: Size, flipped = false): Square[] {
  const out: Square[] = [];
  for (let rank = size[1] - 1; rank >= 0; rank--) for (let file = 0; file < size[0]; file++) out.push(square(file, rank));
  return flipped ? out.reverse() : out;
}

// Making one board means trying thousands. So the loops below work on 64 numbers: 0 is an empty square, anything
// else is the code of the FEN letter, and a black piece is its white one plus 32.
const P = 80, N = 78, B = 66, R = 82, Q = 81, K = 75, BLACK = 32;
const isWhiteCode = (code: number) => code < 97;
export const rowOf = (pieces: Pieces): Uint8Array => {
  const row = new Uint8Array(64);
  for (const name in pieces) if (pieces[name]) row[indexOf(name)] = pieces[name].charCodeAt(0);
  return row;
};
const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] as const;
/** The four straight ways first, then the diagonal ones. */
const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** The squares a piece attacks, those of its own side included. */
function reach(row: Uint8Array, from: number, [files, ranks]: Size): number[] {
  const code = row[from], kind = code & ~BLACK, file = from & 7, rank = from >> 3, out: number[] = [];
  const hop = (df: number, dr: number) => {
    const f = file + df, r = rank + dr;
    if (f >= 0 && r >= 0 && f < files && r < ranks) out.push(r * 8 + f);
  };
  if (kind === N) for (const [df, dr] of JUMPS) hop(df, dr);
  else if (kind === K) for (const [df, dr] of WAYS) hop(df, dr);
  else if (kind === P) for (const df of [-1, 1]) hop(df, isWhiteCode(code) ? 1 : -1);
  else {
    for (let way = kind === B ? 4 : 0; way < (kind === R ? 4 : 8); way++) {
      const [df, dr] = WAYS[way];
      for (let f = file + df, r = rank + dr; f >= 0 && r >= 0 && f < files && r < ranks; f += df, r += dr) {
        out.push(r * 8 + f);
        if (row[r * 8 + f]) break;
      }
    }
  }
  return out;
}

/** The squares a piece can go to, its king's safety aside. */
export function goals(row: Uint8Array, from: number, size: Size): number[] {
  const code = row[from], white = isWhiteCode(code);
  if ((code & ~BLACK) !== P) return reach(row, from, size).filter(to => !row[to] || isWhiteCode(row[to]) !== white);
  const out = reach(row, from, size).filter(to => row[to] && isWhiteCode(row[to]) !== white);
  const step = white ? 8 : -8, rank = from >> 3, ahead = rank + (white ? 1 : -1);
  if (ahead >= 0 && ahead < size[1] && !row[from + step]) {
    out.push(from + step);
    if (size[1] === 8 && rank === (white ? 1 : 6) && !row[from + 2 * step]) out.push(from + 2 * step);
  }
  return out;
}

/** Where the pieces of one side stand that attack a square: all of them, or the first one found. */
function hunters(row: Uint8Array, to: number, white: boolean, [files, ranks]: Size, first: boolean): number[] {
  const file = to & 7, rank = to >> 3, side = white ? 0 : BLACK, out: number[] = [];
  const near = (df: number, dr: number, kind: number) => {
    const f = file + df, r = rank + dr;
    if (f >= 0 && r >= 0 && f < files && r < ranks && row[r * 8 + f] === kind + side) out.push(r * 8 + f);
  };
  for (const [df, dr] of JUMPS) near(df, dr, N);
  for (const [df, dr] of WAYS) near(df, dr, K);
  for (const df of [-1, 1]) near(df, white ? -1 : 1, P);
  for (let way = 0; way < 8 && !(first && out.length); way++) {
    const [df, dr] = WAYS[way];
    for (let f = file + df, r = rank + dr; f >= 0 && r >= 0 && f < files && r < ranks; f += df, r += dr) {
      const code = row[r * 8 + f];
      if (!code) continue;
      if (code === Q + side || code === (way < 4 ? R : B) + side) out.push(r * 8 + f);
      break;
    }
  }
  return out;
}

/** The squares a piece attacks, those of its own side included. */
export const attacks = (pieces: Pieces, from: Square, size: Size): Square[] => reach(rowOf(pieces), indexOf(from), size).map(at => NAMES[at]);
/** The squares a piece can go to, its king's safety aside. */
export const targets = (pieces: Pieces, from: Square, size: Size): Square[] => goals(rowOf(pieces), indexOf(from), size).map(at => NAMES[at]);
/** Where the pieces of one side stand that attack a square: all of them, or the first one found. */
export const attackers = (pieces: Pieces, to: Square, white: boolean, size: Size, first = false): Square[] =>
  hunters(rowOf(pieces), indexOf(to), white, size, first).map(at => NAMES[at]);

/** Every square that one side attacks. */
export const guarded = (pieces: Pieces, white: boolean, size: Size): Set<Square> => {
  const row = rowOf(pieces);
  return new Set(sideOf(pieces, white).flatMap(name => reach(row, indexOf(name), size).map(at => NAMES[at])));
};

/** The pieces after a move. A pawn on the last rank becomes a queen. */
export function after(pieces: Pieces, from: Square, to: Square, size: Size): Pieces {
  const { [from]: piece, ...rest } = pieces;
  const last = rankOf(to) === (isWhite(piece) ? size[1] - 1 : 0);
  return { ...rest, [to]: last && piece === 'P' ? 'Q' : last && piece === 'p' ? 'q' : piece };
}

export const squaresWith = (pieces: Pieces, test: (piece: string) => boolean) => Object.keys(pieces).filter(name => test(pieces[name]));
export const sideOf = (pieces: Pieces, white: boolean) => squaresWith(pieces, piece => isWhite(piece) === white);

/** Without a king there is no check. */
export function inCheck(pieces: Pieces, white: boolean, size: Size): boolean {
  const row = rowOf(pieces), king = row.indexOf(white ? K : K + BLACK);
  return king >= 0 && hunters(row, king, !white, size, true).length > 0;
}

/** The legal moves of one side. Counting stops above `most`, for a caller that only wants to know whether there are few. */
export function legalMoves(pieces: Pieces, white: boolean, size: Size, most = Infinity): [Square, Square][] {
  const moves: [Square, Square][] = [], row = rowOf(pieces), king = row.indexOf(white ? K : K + BLACK);
  for (const name of sideOf(pieces, white)) {
    const from = indexOf(name), code = row[from];
    for (const to of goals(row, from, size)) {
      const taken = row[to];
      if ((taken & ~BLACK) === K) continue;
      if (king >= 0) {
        // Each move is played on the row and taken back.
        row[from] = 0;
        row[to] = code;
        const lost = hunters(row, from === king ? to : king, !white, size, true).length > 0;
        row[from] = code;
        row[to] = taken;
        if (lost) continue;
      }
      moves.push([name, NAMES[to]]);
      if (moves.length > most) return moves;
    }
  }
  return moves;
}

export const isMate = (pieces: Pieces, white: boolean, size: Size) => inCheck(pieces, white, size) && !legalMoves(pieces, white, size, 0).length;

export const VALUE: Record<string, number> = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };
export const valueOf = (piece: string) => VALUE[piece.toUpperCase()];

/** Some pieces of one side, never more of a kind than a real game has. */
export const army = (rng: Rng, count: number, white: boolean) => rng.shuffle([...'QRRBBNNPPPPP']).slice(0, count).map(kind => (white ? kind : kind.toLowerCase()));

/** Put pieces on free squares at random. Pawns keep off the first and the last rank. */
export function scatter(rng: Rng, size: Size, kinds: readonly string[], onto: Pieces = {}): Pieces {
  const pieces: Record<Square, string> = { ...onto };
  const [files, ranks] = size;
  let room = files * ranks - Object.keys(pieces).length;
  for (const kind of kinds) {
    if (!room) break;
    const pawn = kind === 'P' || kind === 'p';
    for (let tries = 0; tries < 60; tries++) {
      const at = square(rng.int(files), pawn ? 1 + rng.int(ranks - 2) : rng.int(ranks));
      if (pieces[at]) continue;
      pieces[at] = kind;
      room--;
      break;
    }
  }
  return pieces;
}

/** The fewest moves from one square to all others, with the square before each on the way there. */
export function spread(from: Square, next: (at: Square) => readonly Square[]) {
  const far = new Map([[from, 0]]), before = new Map<Square, Square>();
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    for (const to of next(queue[i])) {
      if (far.has(to)) continue;
      far.set(to, far.get(queue[i])! + 1);
      before.set(to, queue[i]);
      queue.push(to);
    }
  }
  return { far, before };
}

/** One shortest way between two squares, or null. */
export function route(from: Square, to: Square, next: (at: Square) => readonly Square[]): [Square, Square][] | null {
  const { before } = spread(from, next);
  if (from !== to && !before.has(to)) return null;
  const way: [Square, Square][] = [];
  for (let at = to; at !== from; at = before.get(at)!) way.unshift([before.get(at)!, at]);
  return way;
}

/** Try until a board is good. Games ask for less as the attempts go up, so this ends (games.test.ts tries hundreds of seeds). */
export function find<T>(tries: number, make: (attempt: number) => T | null): T {
  for (let attempt = 0; attempt < tries; attempt++) {
    const found = make(attempt);
    if (found) return found;
  }
  throw new Error('No board found.');
}
