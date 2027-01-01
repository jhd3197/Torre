// Games of one piece on its way to a flag in the fewest moves. What stands in the way makes each of them different.
import { find, route, scatter, spread, targets } from '../board';
import { defineGame, type MiniGame, type Pieces, type Scene, type Size, type Square } from '../types';

export interface Way { goal: Square }
/** What one level asks for: the board, how many moves the flag is away and how much stands in the way. */
export interface WayLevel { size: Size; moves: number; blocks: number }

interface WayGame extends Pick<MiniGame, 'id' | 'family' | 'tone' | 'demo' | 'friend'> {
  piece: string;
  levels: readonly WayLevel[];
  seconds: (level: WayLevel) => number;
  /** What stands in the way. Your own pawns, unless the game brings something else. */
  block?: string;
  extra?: Partial<Scene<Way>>;
  next?: (pieces: Pieces, at: Square, size: Size) => readonly Square[];
}

/** A board to cross in the fewest moves. A move that makes the way longer is a mistake at once. */
export function wayGame({ piece, levels, seconds, block = 'P', extra, next = targets, ...game }: WayGame): MiniGame {
  const standing = (scene: Scene<Way>) => Object.keys(scene.pieces).find(name => scene.pieces[name] === piece)!;
  const step = (pieces: Pieces, size: Size, from: Square) => {
    const { [from]: _, ...rest } = pieces;
    return (at: Square) => next({ ...rest, [at]: piece }, at, size);
  };
  const at = (scene: Omit<Scene<Way>, 'moves'>): Scene<Way> => {
    const from = Object.keys(scene.pieces).find(name => scene.pieces[name] === piece)!;
    return { ...scene, moves: { [from]: next(scene.pieces, from, scene.size) } };
  };
  return defineGame<Way>({
    ...game,
    make(level, rng) {
      const plan = levels[level - 1];
      return find(900, attempt => {
        // After many tries a flag one move nearer will do.
        const wanted = plan.moves - Math.floor(attempt / 300);
        const pieces = scatter(rng, plan.size, [piece, ...Array<string>(plan.blocks).fill(block)]);
        const from = Object.keys(pieces).find(name => pieces[name] === piece)!;
        const { far } = spread(from, step(pieces, plan.size, from));
        const goals = [...far.keys()].filter(name => far.get(name) === wanted);
        if (!goals.length) return null;
        const goal = rng.pick(goals);
        return at({ ask: 'ask', size: plan.size, pieces, flag: goal, left: wanted, seconds: seconds(plan), data: { goal }, ...extra });
      });
    },
    act(scene, action) {
      if (action.type !== 'move') return { verdict: 'on', scene };
      const { [action.from]: _, ...rest } = scene.pieces;
      const pieces = { ...rest, [action.to]: piece };
      const left = scene.left! - 1;
      const moved: Scene<Way> = at({ ...scene, pieces, left, moved: [action.from, action.to] });
      if (action.to === scene.data.goal) return { verdict: 'solved', scene: moved };
      const needed = spread(action.to, step(pieces, scene.size, action.to)).far.get(scene.data.goal) ?? Infinity;
      return { verdict: needed > left ? 'wrong' : 'on', scene: moved };
    },
    answer(scene) {
      const from = standing(scene);
      return (route(from, scene.data.goal, step(scene.pieces, scene.size, from)) ?? []).map(([a, b]) => ({ type: 'move', from: a, to: b }));
    },
  });
}

const board = (side: number): Size => [side, side];

export const rookRace = wayGame({
  id: 'rook-race', family: 'way', tone: 'mint', piece: 'R', friend: 'art/mascot/determined.webp',
  demo: {
    size: [5, 4], pieces: { a1: 'R', b2: 'P', c1: 'P', d3: 'P', e2: 'P', a4: 'P' }, flag: 'e4', play: ['a1a3', 'a3c3', 'c3c4', 'c4e4'],
  },
  levels: [
    { size: board(5), moves: 2, blocks: 5 }, { size: board(5), moves: 2, blocks: 7 }, { size: board(5), moves: 3, blocks: 8 },
    { size: board(6), moves: 3, blocks: 11 }, { size: board(6), moves: 4, blocks: 13 }, { size: board(7), moves: 4, blocks: 16 },
    { size: board(7), moves: 5, blocks: 19 }, { size: board(8), moves: 5, blocks: 22 }, { size: board(8), moves: 6, blocks: 25 },
    { size: board(8), moves: 7, blocks: 27 },
  ],
  seconds: ({ moves }) => 6 + 3 * moves,
});

export const knightHops = wayGame({
  id: 'knight-hops', family: 'way', tone: 'lime', piece: 'N', friend: 'art/home/knight-sneak.webp',
  demo: { size: [4, 4], pieces: { a1: 'N', b2: 'P', c1: 'P' }, flag: 'd4', play: ['a1b3', 'b3d4'] },
  levels: [
    { size: board(5), moves: 2, blocks: 0 }, { size: board(5), moves: 2, blocks: 4 }, { size: board(5), moves: 3, blocks: 4 },
    { size: board(6), moves: 3, blocks: 6 }, { size: board(6), moves: 3, blocks: 10 }, { size: board(7), moves: 4, blocks: 10 },
    { size: board(7), moves: 4, blocks: 14 }, { size: board(8), moves: 4, blocks: 14 }, { size: board(8), moves: 5, blocks: 18 },
    { size: board(8), moves: 5, blocks: 22 },
  ],
  seconds: ({ moves }) => 6 + 4 * moves,
});
