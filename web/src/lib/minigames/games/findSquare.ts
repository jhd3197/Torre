// A square by its name, on a board without letters. Later more squares in a row, from the other side, among pieces.
import { scatter, squaresOf } from '../board';
import { defineGame, type Scene, type Size, type Square } from '../types';

interface Names { left: Square[] }

const SIZE: Size = [8, 8];
const LEVEL: { count: number; letters?: boolean; crowd?: number; flipped?: boolean }[] = [
  { count: 1, letters: true }, { count: 2, letters: true }, { count: 2 }, { count: 3 }, { count: 3, crowd: 10 },
  { count: 2, letters: true, flipped: true }, { count: 2, flipped: true }, { count: 3, flipped: true },
  { count: 3, flipped: true, crowd: 12 }, { count: 4, flipped: true, crowd: 18 },
];
const CROWD = ['K', 'k', 'Q', 'q', 'R', 'r', 'B', 'b', 'N', 'n', 'P', 'p', 'P', 'p', 'P', 'p', 'P', 'p'];

const asked = (scene: Omit<Scene<Names>, 'values'>): Scene<Names> => ({ ...scene, values: { square: scene.data.left[0] } });

export const findSquare = defineGame<Names>({
  id: 'find-square', family: 'names', tone: 'sand', quick: true, friend: 'art/home/bishop-telescope.webp',
  demo: { size: [3, 3], pieces: {}, mark: 'b2', play: ['c3', 'a1', 'c1', 'b2'] },
  make(level, rng) {
    const { count, letters, crowd = 0, flipped } = LEVEL[level - 1];
    const taps = squaresOf(SIZE);
    const left = rng.shuffle(taps).slice(0, count);
    return asked({
      ask: 'ask', size: SIZE, pieces: scatter(rng, SIZE, CROWD.slice(0, crowd)), taps, letters, flipped, found: [],
      seconds: 3 + count * (flipped ? 3.6 : 3), data: { left },
    });
  },
  act(scene, action) {
    if (action.type !== 'tap') return { verdict: 'on', scene };
    const [square, ...left] = scene.data.left;
    if (action.square !== square) return { verdict: 'wrong', scene };
    const found = [...(scene.found ?? []), square];
    if (!left.length) return { verdict: 'solved', scene: { ...scene, found } };
    return { verdict: 'on', scene: asked({ ...scene, found, data: { left } }) };
  },
  answer: scene => scene.data.left.map(square => ({ type: 'tap', square })),
});
