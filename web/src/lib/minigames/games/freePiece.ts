// One black piece can be taken and nobody takes back. All others are guarded, or out of reach.
import { after, army, find, inCheck, legalMoves, scatter, sideOf, valueOf } from '../board';
import { defineGame, type Pieces, type Size, type Square } from '../types';

interface Free { piece: Square; by: Square }

const LEVEL: { size: Size; own: number; foes: number; kings: boolean }[] = [
  { size: [5, 5], own: 2, foes: 3, kings: false }, { size: [5, 5], own: 2, foes: 4, kings: false }, { size: [6, 6], own: 3, foes: 4, kings: false },
  { size: [6, 6], own: 3, foes: 5, kings: true }, { size: [7, 7], own: 3, foes: 6, kings: true }, { size: [7, 7], own: 4, foes: 6, kings: true },
  { size: [8, 8], own: 4, foes: 7, kings: true }, { size: [8, 8], own: 5, foes: 8, kings: true }, { size: [8, 8], own: 5, foes: 9, kings: true },
  { size: [8, 8], own: 6, foes: 10, kings: true },
];

/** What White can take: for free, at a fair price (somebody takes back), or with a profit all the same. */
function prices(pieces: Pieces, size: Size) {
  const free = new Map<Square, Square>(), fair = new Set<Square>();
  let profit = false;
  for (const [from, to] of legalMoves(pieces, true, size)) {
    if (!pieces[to]) continue;
    const next = after(pieces, from, to, size);
    if (!legalMoves(next, false, size).some(([, reply]) => reply === to)) free.set(to, from);
    else if (valueOf(pieces[from]) < valueOf(pieces[to])) profit = true;
    else fair.add(to);
  }
  return { free, fair, profit };
}

export const freePiece = defineGame<Free>({
  id: 'free-piece', family: 'eye', tone: 'sky', friend: 'art/mascot/gift.webp',
  demo: { size: [4, 3], pieces: { a1: 'B', c3: 'n', d3: 'r', b3: 'p', d1: 'p' }, play: ['c3', 'a1c3'] },
  make(level, rng) {
    const { size, own, foes, kings } = LEVEL[level - 1];
    return find(3000, attempt => {
      const pieces = scatter(rng, size, [...(kings ? ['K', 'k'] : []), ...army(rng, own, true), ...army(rng, foes, false)]);
      if (inCheck(pieces, true, size) || inCheck(pieces, false, size)) return null;
      const { free, fair, profit } = prices(pieces, size);
      // Something else has to be in reach too, or there is nothing to look at.
      if (free.size !== 1 || profit || (level > 1 && attempt < 2000 && fair.size < (level > 6 ? 2 : 1))) return null;
      const [piece, by] = [...free][0];
      return { ask: 'ask', size, pieces, taps: sideOf(pieces, false), seconds: 9 + level * 0.8, data: { piece, by } };
    });
  },
  act(scene, action) {
    if (action.type !== 'tap') return { verdict: 'on', scene };
    const { piece, by } = scene.data;
    if (action.square !== piece) return { verdict: 'wrong', scene };
    return { verdict: 'solved', scene: { ...scene, pieces: after(scene.pieces, by, piece, scene.size), moved: [by, piece] } };
  },
  answer: scene => [{ type: 'tap', square: scene.data.piece }],
});
