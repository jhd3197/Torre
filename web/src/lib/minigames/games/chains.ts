// Every move takes a piece, until none is left. In one game your piece stays what it is; in another it becomes what it takes.
import { find, sideOf, squaresOf, targets } from '../board';
import { defineGame, type MiniGame, type Pieces, type Rng, type Scene, type Size, type Square } from '../types';

export interface ChainLevel { size: Size; pieces: number; with: string }
interface ChainGame extends Pick<MiniGame, 'id' | 'family' | 'tone' | 'demo' | 'friend'> {
  levels: readonly ChainLevel[];
  /** Your piece turns into the one it takes. */
  become?: boolean;
}

export function chainGame({ levels, become = false, ...game }: ChainGame): MiniGame {
  const take = (pieces: Pieces, from: Square, to: Square): Pieces => {
    const { [from]: mine, [to]: taken, ...rest } = pieces;
    return { ...rest, [to]: become ? taken.toUpperCase() : mine };
  };
  const captures = (pieces: Pieces, from: Square, size: Size) => targets(pieces, from, size).filter(to => pieces[to]);
  /** An order that takes them all, or null. */
  const solve = (pieces: Pieces, from: Square, size: Size): [Square, Square][] | null => {
    if (Object.keys(pieces).length === 1) return [];
    for (const to of captures(pieces, from, size)) {
      const rest = solve(take(pieces, from, to), to, size);
      if (rest) return [[from, to], ...rest];
    }
    return null;
  };
  /** A walk from square to square with a piece left on each, so the board has an answer by the way it is made. */
  const walk = (rng: Rng, { size, pieces: count, with: kinds }: ChainLevel): Pieces | null => {
    const from = rng.pick(squaresOf(size));
    const steps: { at: Square; as: string }[] = [{ at: from, as: rng.pick([...kinds]) }];
    const crossed = new Set<Square>();
    for (let i = 0; i < count; i++) {
      const { at, as } = steps[i];
      const used = new Set(steps.map(step => step.at));
      // Squares already taken are empty again, so the way may lead across them, but nothing new may stand on it.
      const free = targets({ [at]: as }, at, size).filter(to => !used.has(to) && !crossed.has(to));
      if (!free.length) return null;
      const to = rng.pick(free);
      const line = targets({ [at]: as, [to]: 'p' }, at, size);
      for (const name of line) if (between(at, to, name)) crossed.add(name);
      steps.push({ at: to, as: become ? rng.pick([...kinds]) : as });
    }
    return Object.fromEntries(steps.map((step, i) => [step.at, i === 0 ? step.as : (become ? step.as : rng.pick(['p', 'n', 'b', 'r', 'q'])).toLowerCase()]));
  };
  const at = (scene: Omit<Scene<null>, 'moves'>): Scene<null> => {
    const [from] = sideOf(scene.pieces, true);
    return { ...scene, moves: { [from]: captures(scene.pieces, from, scene.size) } };
  };
  return defineGame<null>({
    ...game,
    make(level, rng) {
      const plan = levels[level - 1];
      return find(600, attempt => {
        const pieces = walk(rng, plan);
        if (!pieces) return null;
        const [from] = sideOf(pieces, true);
        if (!solve(pieces, from, plan.size)) return null;
        // From the second level on, one of the first moves has to lead nowhere.
        const first = captures(pieces, from, plan.size);
        const traps = first.filter(to => !solve(take(pieces, from, to), to, plan.size));
        if (level > 1 && attempt < 400 && !traps.length) return null;
        return at({ ask: 'ask', size: plan.size, pieces, seconds: 6 + 2.5 * plan.pieces, data: null });
      });
    },
    act(scene, action) {
      if (action.type !== 'move') return { verdict: 'on', scene };
      const pieces = take(scene.pieces, action.from, action.to);
      const next = at({ ...scene, pieces, moved: [action.from, action.to] });
      if (Object.keys(pieces).length === 1) return { verdict: 'solved', scene: next };
      return { verdict: solve(pieces, action.to, scene.size) ? 'on' : 'wrong', scene: next };
    },
    answer(scene) {
      const [from] = sideOf(scene.pieces, true);
      return (solve(scene.pieces, from, scene.size) ?? []).map(([a, b]) => ({ type: 'move', from: a, to: b }));
    },
  });
}

/** Whether a square lies on the straight line between two others. */
function between(from: Square, to: Square, name: Square): boolean {
  const [f, r, x, y, a, b] = [from, to, name].flatMap(s => [s.charCodeAt(0), s.charCodeAt(1)]);
  const [dx, dy] = [x - f, y - r];
  if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return false;
  const far = Math.max(Math.abs(dx), Math.abs(dy)), step = Math.max(Math.abs(a - f), Math.abs(b - r));
  return step > 0 && step < far && a - f === Math.sign(dx) * step && b - r === Math.sign(dy) * step;
}

const board = (side: number): Size => [side, side];

export const captureChain = chainGame({
  id: 'capture-chain', family: 'chain', tone: 'peach', friend: 'art/home/tumbling.webp',
  demo: { size: [6, 3], pieces: { a1: 'R', c1: 'n', c3: 'p', f3: 'b', f1: 'q' }, play: ['a1c1', 'c1c3', 'c3f3', 'f3f1'] },
  levels: [
    { size: board(5), pieces: 3, with: 'R' }, { size: board(5), pieces: 3, with: 'RB' }, { size: board(5), pieces: 4, with: 'RBQ' },
    { size: board(6), pieces: 4, with: 'NQ' }, { size: board(6), pieces: 5, with: 'RBQ' }, { size: board(6), pieces: 5, with: 'NQ' },
    { size: board(7), pieces: 6, with: 'RBQ' }, { size: board(7), pieces: 6, with: 'NQ' }, { size: board(8), pieces: 7, with: 'RQN' },
    { size: board(8), pieces: 8, with: 'QN' },
  ],
});
