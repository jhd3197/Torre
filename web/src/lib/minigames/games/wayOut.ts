// Your king is in check and exactly one move saves it: a step away, a piece in between, or taking the attacker.
import { army, fileOf, find, inCheck, legalMoves, rankOf, scatter, sideOf, squaresOf, targets } from '../board';
import { defineGame, type Pieces, type Size, type Square } from '../types';

interface Escape { move: [Square, Square] }
type Kind = 'run' | 'block' | 'take';

const LEVEL: { size: Size; own: number; foes: number }[] = [
  { size: [5, 5], own: 2, foes: 2 }, { size: [5, 5], own: 2, foes: 3 }, { size: [6, 6], own: 2, foes: 3 }, { size: [6, 6], own: 3, foes: 3 },
  { size: [7, 7], own: 3, foes: 4 }, { size: [7, 7], own: 4, foes: 4 }, { size: [8, 8], own: 4, foes: 5 }, { size: [8, 8], own: 5, foes: 5 },
  { size: [8, 8], own: 6, foes: 6 }, { size: [8, 8], own: 7, foes: 7 },
];

/** Where each of your pieces reaches. Whether the king is safe afterwards is the question. */
export const freely = (pieces: Pieces, size: Size) => Object.fromEntries(sideOf(pieces, true)
  .map(from => [from, targets(pieces, from, size).filter(to => pieces[to] !== 'k')] as const).filter(([, to]) => to.length));

const kindOf = (pieces: Pieces, [from, to]: [Square, Square]): Kind => pieces[from] === 'K' ? 'run' : pieces[to] ? 'take' : 'block';

export const wayOut = defineGame<Escape>({
  id: 'way-out', family: 'king', tone: 'sun', friend: 'art/home/king-bush.webp',
  demo: { size: [4, 4], pieces: { a1: 'K', b1: 'P', b2: 'P', a4: 'r', d3: 'R' }, play: ['d3a3'] },
  make(level, rng) {
    const { size, own, foes } = LEVEL[level - 1];
    const kind = rng.pick<Kind>(['run', 'block', 'take']);
    const [files, ranks] = size;
    const edge = squaresOf(size).filter(at => [0, files - 1].includes(fileOf(at)) || [0, ranks - 1].includes(rankOf(at)));
    return find(2500, attempt => {
      // The king and a piece that looks at it first, then the others around them. A king that shall not run stands
      // at the edge, between its own pieces.
      const king = rng.pick(kind === 'run' ? squaresOf(size) : edge), foe = rng.pick(['r', 'b', 'n', 'q']);
      const from = rng.pick(targets({ [king]: foe.toUpperCase() }, king, size));
      const men = army(rng, own, true), start: Record<Square, string> = { [king]: 'K', [from]: foe };
      if (kind !== 'run') {
        for (const at of rng.shuffle(targets(start, king, size)).slice(0, 2)) {
          if (men.length > 1 && !start[at]) start[at] = rankOf(at) === 0 || rankOf(at) === ranks - 1 ? rng.pick(['R', 'B', 'N']) : men.pop()!;
        }
      }
      const pieces = scatter(rng, size, ['k', ...men, ...army(rng, foes - 1, false)], start);
      if (!inCheck(pieces, true, size) || inCheck(pieces, false, size)) return null;
      const moves = legalMoves(pieces, true, size, 1);
      if (moves.length !== 1 || (attempt < 2000 && kindOf(pieces, moves[0]) !== kind)) return null;
      return { ask: 'ask', size, pieces, spot: king, moves: freely(pieces, size), seconds: 13 + level * 0.6, data: { move: moves[0] } };
    });
  },
  act(scene, action) {
    if (action.type !== 'move') return { verdict: 'on', scene };
    const [from, to] = scene.data.move;
    const { [action.from]: piece, ...rest } = scene.pieces;
    return {
      verdict: action.from === from && action.to === to ? 'solved' : 'wrong',
      scene: { ...scene, pieces: { ...rest, [action.to]: piece }, moved: [action.from, action.to] },
    };
  },
  answer: scene => [{ type: 'move', from: scene.data.move[0], to: scene.data.move[1] }],
});
