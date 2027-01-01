// Bring one pawn to the last rank before the black king gets them all. The king answers every move, as well as it can.
import { fileOf, find, rankOf, square, targets } from '../board';
import { defineGame, type Pieces, type Scene, type Size, type Square } from '../types';

const LEVEL: { size: Size; pawns: number; moves: number }[] = [
  { size: [4, 5], pawns: 2, moves: 2 }, { size: [5, 6], pawns: 2, moves: 3 }, { size: [5, 6], pawns: 2, moves: 4 }, { size: [6, 7], pawns: 2, moves: 4 },
  { size: [6, 7], pawns: 3, moves: 4 }, { size: [6, 7], pawns: 3, moves: 5 }, { size: [7, 7], pawns: 3, moves: 5 }, { size: [8, 8], pawns: 3, moves: 5 },
  { size: [8, 8], pawns: 3, moves: 6 }, { size: [8, 8], pawns: 3, moves: 7 },
];

/** One pawn per file, so a position is a rank for each file (-1: none) and the king. */
interface Field { size: Size; ranks: readonly number[]; king: number }

const KING_STEPS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const;
type Push = [file: number, rank: number];

/** Knows whether White gets a queen. It plays the moves on one row of ranks and takes them back, and it remembers. */
function solver({ size: [files, ranks], ranks: start, king: home }: Field) {
  const row = [...start], seen = new Map<number, boolean>();
  let king = home;
  const key = () => { let sum = king; for (let file = 0; file < files; file++) sum = sum * 9 + row[file] + 1; return sum; };
  const at = (file: number, rank: number) => king === rank * 8 + file;

  /** The pawn moves, the pawn nearest to its goal first. */
  function pushes(): Push[] {
    const out: Push[] = [];
    for (let file = 0; file < files; file++) {
      const rank = row[file];
      if (rank < 0 || at(file, rank + 1)) continue;
      out.push([file, rank + 1]);
      if (ranks === 8 && rank === 1 && !at(file, 3)) out.push([file, 3]);
    }
    return out.sort((a, b) => b[1] - a[1]);
  }
  /** Where the king can go: never next to a pawn's teeth, and a guarded pawn is safe from it. Taking a pawn comes first. */
  function flights(): number[] {
    const out: number[] = [], file = king & 7, rank = king >> 3;
    for (const [df, dr] of KING_STEPS) {
      const f = file + df, r = rank + dr;
      if (f < 0 || r < 0 || f >= files || r >= ranks || row[f - 1] === r - 1 || row[f + 1] === r - 1) continue;
      if (row[f] === r) out.unshift(r * 8 + f);
      else out.push(r * 8 + f);
    }
    return out;
  }
  function pushed<T>([file, rank]: Push, then: () => T): T {
    const old = row[file];
    row[file] = rank;
    const result = then();
    row[file] = old;
    return result;
  }
  function fled<T>(to: number, then: () => T): T {
    const old = king, file = to & 7, taken = row[file] === to >> 3;
    king = to;
    if (taken) row[file] = -1;
    const result = then();
    if (taken) row[file] = to >> 3;
    king = old;
    return result;
  }
  /** White to move. Pawns only walk forward, so the search ends. */
  function wins(): boolean {
    const now = key(), known = seen.get(now);
    if (known !== undefined) return known;
    const won = pushes().some(push => push[1] === ranks - 1 || pushed(push, holds));
    seen.set(now, won);
    return won;
  }
  /** White still wins whatever the king answers. */
  const holds = (): boolean => { const replies = flights(); return replies.length ? replies.every(to => fled(to, wins)) : wins(); };
  /** A move that keeps the win, or none. */
  const right = () => pushes().find(push => push[1] === ranks - 1 || pushed(push, holds));
  /** The king's best answer: one that stops the pawns, else the one that comes closest to the pawn in front. */
  function reply(): number | undefined {
    const replies = flights(), front = row.indexOf(Math.max(...row));
    const far = (to: number) => Math.max(Math.abs((to & 7) - front), Math.abs((to >> 3) - ranks + 1));
    return replies.find(to => !fled(to, wins)) ?? [...replies].sort((a, b) => far(a) - far(b))[0];
  }
  /** How many moves a perfect run takes from here. 0: there is none. */
  function length(moves = 1): number {
    const push = right();
    if (!push) return 0;
    if (push[1] === ranks - 1) return moves;
    return pushed(push, () => { const to = reply(); return to === undefined ? length(moves + 1) : fled(to, () => length(moves + 1)); });
  }
  return { wins, right, reply, length, trapped: () => pushes().some(push => push[1] < ranks - 1 && !pushed(push, holds)) };
}
const push = (field: Field, [file, rank]: Push): Field => ({ ...field, ranks: field.ranks.map((r, f) => (f === file ? rank : r)) });
const flee = (field: Field, king: number): Field => ({ ...field, king, ranks: field.ranks.map((rank, file) => (rank >= 0 && king === rank * 8 + file ? -1 : rank)) });

const name = (at: number): Square => square(at % 8, at >> 3);
const piecesOf = ({ ranks, king }: Field): Pieces => ({
  ...Object.fromEntries(ranks.flatMap((rank, file) => (rank < 0 ? [] : [[square(file, rank), 'P']]))), [name(king)]: 'k',
});
const open = (scene: Omit<Scene<Field>, 'moves' | 'pieces'>): Scene<Field> => {
  const pieces = piecesOf(scene.data);
  const moves = Object.keys(pieces).filter(at => pieces[at] === 'P').map(from => [from, targets(pieces, from, scene.size)] as const);
  return { ...scene, pieces, moves: Object.fromEntries(moves.filter(([, to]) => to.length)) };
};

export const pawnRun = defineGame<Field>({
  id: 'pawn-run', family: 'pawns', tone: 'lime', friend: 'art/home/leapfrog.webp',
  demo: { size: [3, 6], pieces: { a2: 'P', c2: 'P', b6: 'k' }, play: ['a2a3', 'b6a5', 'c2c3', 'a5b4', 'c3c4', 'b4a3', 'c4c5', 'a3b4', 'c5c6', 'Qc6'] },
  make(level, rng) {
    const { size, pawns, moves } = LEVEL[level - 1];
    return find(900, attempt => {
      const files = rng.shuffle([...Array(size[0]).keys()]).slice(0, pawns);
      const highest = Math.max(1, size[1] - 3 - Math.floor(level / 3));
      const ranks = Array.from({ length: size[0] }, (_, file) => (files.includes(file) ? 1 + rng.int(highest) : -1));
      const field: Field = { size, ranks, king: rng.int(size[1]) * 8 + rng.int(size[0]) };
      const file = field.king % 8, rank = field.king >> 3;
      if (ranks[file] === rank || ranks[file - 1] === rank - 1 || ranks[file + 1] === rank - 1) return null;
      const sight = solver(field), need = sight.length();
      if (!need || need < moves - Math.floor(attempt / 300)) return null;
      // One of the first moves has to lose, or there is nothing to decide.
      if (attempt < 800 && !sight.trapped()) return null;
      return open({ ask: 'ask', size, seconds: 6 + 2.4 * need, data: field });
    });
  },
  act(scene, action) {
    if (action.type !== 'move') return { verdict: 'on', scene };
    const { from, to } = action;
    const field = push(scene.data, [fileOf(from), rankOf(to)]);
    const played: Scene<Field> = { ...scene, pieces: piecesOf(field), moved: [from, to], moves: {}, data: field };
    if (rankOf(to) === scene.size[1] - 1) return { verdict: 'solved', scene: { ...played, pieces: { ...played.pieces, [to]: 'Q' } } };
    const king = solver(field).reply();
    if (king === undefined) return { verdict: solver(field).wins() ? 'on' : 'wrong', scene: open(played) };
    const next = flee(field, king);
    const answered = open({ ...played, moved: [name(field.king), name(king)], data: next });
    return { verdict: solver(next).wins() ? 'on' : 'wrong', scene: { ...played, then: { ms: 420, scene: answered } } };
  },
  answer(scene) {
    const move = solver(scene.data).right();
    if (!move) return [];
    return [{ type: 'move', from: square(move[0], scene.data.ranks[move[0]]), to: square(move[0], move[1]) }];
  },
});
