// What a mini-game is: it makes a board from a random source, judges one move at a time and knows the answer.
// Everything here is plain data, so a board can be made, played and checked without a screen.
import type { seeded } from '../drills';

export type Rng = ReturnType<typeof seeded>;
/** A square by name. A small board starts at a1. */
export type Square = string;
/** Files and ranks. */
export type Size = readonly [number, number];
/** FEN letters by square. Yours are the capital letters. */
export type Pieces = Readonly<Record<Square, string>>;

export type Action =
  | { type: 'move'; from: Square; to: Square }
  | { type: 'tap'; square: Square }
  | { type: 'pick'; choice: string };

/** An answer to tap under the board: words, a piece, a picture or a small board. */
export interface Choice {
  id: string;
  /** A text of the game (`games.<game>.<label>`): shown, or read out when there is a picture. A piece has its own name. */
  label?: string;
  values?: Record<string, string | number>;
  piece?: string;
  art?: string;
  board?: { size: Size; pieces: Pieces };
}

/** One moment of a board: what stands on it and what the player can do. */
export interface Scene<D = unknown> {
  /** The task, as a text of the game (`games.<game>.<ask>`). */
  ask: string;
  values?: Record<string, string | number>;
  size: Size;
  pieces: Pieces;
  /** Seen from Black's side. */
  flipped?: boolean;
  /** Files and ranks written on the edge. */
  letters?: boolean;
  /** Where each of your pieces can go. */
  moves?: Readonly<Record<Square, readonly Square[]>>;
  /** Squares that take a tap. */
  taps?: readonly Square[];
  choices?: readonly Choice[];
  flag?: Square;
  stars?: readonly Square[];
  /** What lies there instead of a star. */
  starArt?: string;
  /** Squares done right so far. */
  found?: readonly Square[];
  /** One square the question is about. */
  spot?: Square;
  /** One piece the question is about. */
  who?: string;
  /** Pictures standing on squares: a tree, a rock. */
  props?: Readonly<Record<Square, string>>;
  look?: 'ice';
  /** A cloud lies over the board, or has just gone. */
  cloud?: 'over' | 'gone';
  /** Without a board: the answers are boards, or the task is a word. */
  bare?: boolean;
  /** Moves you have left. */
  left?: number;
  /** Seconds for this board at the first speed of the mix. */
  seconds: number;
  /** The move that led here, or two pieces that changed places. */
  moved?: readonly [Square, Square];
  swapped?: boolean;
  /** The scene goes on by itself after `ms`: the other side answers, or the pieces are covered. */
  then?: { ms: number; scene: Scene<D> };
  data: D;
}

export type Verdict = 'on' | 'solved' | 'wrong';
export interface Step<D = unknown> { verdict: Verdict; scene: Scene<D> }

/** How a game shows itself on the page: a few squares of board and the moves played on it. */
export interface Demo {
  size: Size;
  pieces: Pieces;
  flag?: Square;
  stars?: readonly Square[];
  starArt?: string;
  props?: Readonly<Record<Square, string>>;
  look?: 'ice';
  /** A square that is marked before anything moves. */
  mark?: Square;
  /** `a1a4` moves a piece, `a4` marks a square, `Qa8` puts a piece there. */
  play: readonly string[];
}

/** Pictures of one character: watching, glad, and sorry for you. */
export interface Host { calm: string; glad: string; sorry: string }

export interface MiniGame<D = unknown> {
  /** Its address and its texts (`games.<id>`). */
  id: string;
  /** Games of one family do not follow each other in the mix. */
  family: string;
  /** The ground it is played on. */
  tone: 'mint' | 'sun' | 'lime' | 'peach' | 'sky' | 'sand';
  /** Played against the clock on its own too: speed is the game. */
  quick?: boolean;
  demo: Demo;
  /** Who stands beside its board on the page: a picture under `art/`. */
  friend: string;
  /** Who watches you play and reacts, when it is not Rooky. */
  host?: Host;
  /** A new board. Levels go from 1 to LEVELS. */
  make(level: number, rng: Rng): Scene<D>;
  /** What an action leads to. The screen only offers actions the scene allows. */
  act(scene: Scene<D>, action: Action): Step<D>;
  /** What is right from here: all of it when nobody answers, otherwise the next move. */
  answer(scene: Scene<D>): Action[];
}

/** Each game keeps its own data in its scenes. The list of games does not need to know it. */
export const defineGame = <D>(game: MiniGame<D>): MiniGame => game as unknown as MiniGame;

export const LEVELS = 10;
