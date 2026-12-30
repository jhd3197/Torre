// The games there are, and new boards of them.
import { seeded } from '../drills';
import { extraGames } from './extra';
import { captureChain } from './games/chains';
import { findSquare } from './games/findSquare';
import { freePiece } from './games/freePiece';
import { pawnRun } from './games/pawnRun';
import { knightHops, rookRace } from './games/routes';
import { wayOut } from './games/wayOut';
import { LEVELS, type MiniGame, type Rng, type Scene } from './types';

export const GAMES: readonly MiniGame[] = [rookRace, wayOut, knightHops, captureChain, freePiece, pawnRun, findSquare, ...extraGames];
export const gameById = (id: string | undefined) => GAMES.find(game => game.id === id);

/** What makes two boards the same for a player. */
const print = ({ pieces, flag, stars, who, values, choices, flipped }: Scene) => JSON.stringify([Object.entries(pieces).sort(), flag, stars, who, values, choices, flipped]);

/** A new board, never the one just played. */
export function nextBoard(game: MiniGame, level: number, rng: Rng, last?: Scene): Scene {
  for (let tries = 1; ; tries++) {
    try {
      const scene = game.make(level, rng);
      if (!last || tries > 8 || print(scene) !== print(last)) return scene;
    } catch (error) {
      // A game that looks for a rare board can fail to find one. The next draw is another board.
      if (tries > 8) throw error;
    }
  }
}

/** A seed from words: today's date gives everybody the same mix. */
export function seedOf(words: string): number {
  let hash = 2166136261;
  for (const letter of words) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export interface Round { game: MiniGame; level: number; scene: Scene; seconds: number }

/** Every fourth board is one level harder. */
export const mixLevel = (index: number) => Math.min(LEVELS, 1 + Math.floor(index / 4));
/** The time gets shorter from board to board, down to a little more than half. */
export const mixPace = (index: number) => Math.max(0.55, 1 - index * 0.015);

/** A long row of boards: every game once before one comes back, never two of a family in a row while there is a choice. */
export function* mix(seed: number, games: readonly MiniGame[] = GAMES): Generator<Round, never> {
  const rng = seeded(seed);
  const last = new Map<string, Scene>();
  let bag: MiniGame[] = [], before: MiniGame | undefined;
  for (let index = 0; ; index++) {
    if (!bag.length) bag = rng.shuffle([...games]);
    const other = bag.findIndex(game => game.family !== before?.family);
    const [game] = bag.splice(Math.max(0, other), 1);
    const level = mixLevel(index);
    const scene = nextBoard(game, level, rng, last.get(game.id));
    last.set(game.id, scene);
    before = game;
    yield { game, level, scene, seconds: scene.seconds * mixPace(index) };
  }
}

/** Boards to solve for a level. */
export const LEVEL_BOARDS = 5;
/** One game at one level, for as long as somebody asks. */
export function* climb(game: MiniGame, level: number, seed: number): Generator<Round, never> {
  const rng = seeded(seed);
  let last: Scene | undefined;
  for (;;) {
    last = nextBoard(game, level, rng, last);
    yield { game, level, scene: last, seconds: last.seconds };
  }
}
