// An opening course (data/openingLines.ts) as something to play: its lines move by move, the reason for a move, and
// how much of it the player's repertoire (torre/learning/openings.py) already holds.
import { Chess } from 'chess.js';
import { OPENING_COURSES } from '../data/openingLines';
import type { Color, Move } from '../types';

/** A line of the repertoire. `cards` says for each of the player's moves whether it was learned and is due. */
export interface SavedLine { id: string; color: Color; text: string; added: string | null; cards?: Record<string, 'new' | 'due' | 'known'> }

export interface CourseLine {
  moves: Move[];
  /** The plies that stand on the board when it starts: an other answer begins where it leaves the main line. */
  from: number;
  /** "1. e4 e5 2. Nf3", the way the repertoire writes a line. */
  text: string;
}

/** "1. e4 e5 2. Nf3" from SAN moves played from the start. */
export const numbered = (sans: string[]) =>
  sans.map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san)).join(' ');

/** A move with its number: "3. Bc4", or "3… Nf6" for Black. */
export const withNumber = (san: string, ply: number) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'} ${san}`;

export const isMine = (side: Color, ply: number) => (ply % 2 === 0) === (side === 'white');

/** The moves of a line typed or written as "1. e4 e5 2. Nf3", up to the first one that is not legal. */
export function readLine(text: string): { moves: Move[]; whole: boolean } {
  const chess = new Chess(), moves: Move[] = [];
  const words = text.replace(/\d+\.+|…/g, ' ').trim().split(/\s+/).filter(Boolean);
  for (const word of words) {
    try {
      const move = chess.move(word);
      moves.push({ san: move.san, uci: move.lan });
    } catch { return { moves, whole: false }; }
  }
  return { moves, whole: true };
}

/** `moves` with one more, given as the board gives it ("g1f3"); none when it is not legal. */
export function played(moves: Move[], uci: string): Move[] | null {
  const chess = new Chess();
  try {
    for (const move of moves) chess.move(move.san);
    const { san, lan } = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return [...moves, { san, uci: lan }];
  } catch { return null; }
}

const lines = new Map<string, CourseLine[]>();

/** The lines of a course: the main one, then what the opponent often answers instead. */
export function linesOf(key: string): CourseLine[] {
  const known = lines.get(key);
  if (known) return known;
  const { moves, answers } = OPENING_COURSES[key], main = moves.split(' ');
  const made = [{ from: 0, sans: main }, ...answers.map(other => ({ from: other.after, sans: [...main.slice(0, other.after), ...other.moves.split(' ')] }))]
    .map(({ from, sans }) => ({ from, moves: readLine(sans.join(' ')).moves, text: numbered(sans) }));
  lines.set(key, made);
  return made;
}

/** Why the player's move at `ply` of line `index` is played, in the reader's language. */
export function reasonAt(key: string, index: number, ply: number): string {
  const course = OPENING_COURSES[key], { from } = linesOf(key)[index];
  const first = isMine(course.side, from) ? from : from + 1;
  return ply < first ? reasonAt(key, 0, ply) : (index ? course.answers[index - 1].why : course.why)[(ply - first) / 2];
}

/** The opening these moves belong to, among those the player has begun. */
export function courseOf(side: Color, sans: string[], repertoire: SavedLine[]): string | undefined {
  const text = numbered(sans);
  return Object.keys(OPENING_COURSES).find(key => OPENING_COURSES[key].side === side
    && linesOf(key).some(line => `${line.text} `.startsWith(`${text} `) && repertoire.some(own => own.color === side && own.text === line.text)));
}

/** The reason for the last of these moves, when a course of that side teaches it. */
export function reasonFor(side: Color, sans: string[]): string | undefined {
  const text = numbered(sans);
  for (const [key, course] of Object.entries(OPENING_COURSES)) {
    if (course.side !== side) continue;
    const index = linesOf(key).findIndex(line => line.text === text || line.text.startsWith(`${text} `));
    if (index >= 0) return reasonAt(key, index, sans.length - 1);
  }
}

export interface Learned {
  /** For each line of the course, whether the repertoire holds it. */
  saved: boolean[];
  /** Those lines in the repertoire. */
  ids: string[];
  /** The player's different moves in the course, how many of them were learned and how many of those are due. */
  total: number; known: number; due: number;
}

const totals = new Map<string, number>();

/** The positions of a course in which the player moves; two lines often share the first ones. */
function movesIn(key: string): number {
  if (!totals.has(key)) {
    const side = OPENING_COURSES[key].side, places = new Set<string>();
    for (const line of linesOf(key)) {
      const chess = new Chess();
      line.moves.forEach((move, ply) => {
        if (isMine(side, ply)) places.add(chess.fen().split(' ').slice(0, 3).join(' '));
        chess.move(move.san);
      });
    }
    totals.set(key, places.size);
  }
  return totals.get(key)!;
}

/** How much of a course is in the player's repertoire. */
export function learnedOf(key: string, repertoire: SavedLine[]): Learned {
  const { side } = OPENING_COURSES[key];
  const found = linesOf(key).map(line => repertoire.find(own => own.color === side && own.text === line.text));
  const cards = Object.assign({}, ...found.map(line => line?.cards ?? {})) as Record<string, string>;
  const states = Object.values(cards);
  return {
    saved: found.map(Boolean), ids: found.flatMap(line => line ? [line.id] : []),
    total: movesIn(key), known: states.filter(state => state !== 'new').length, due: states.filter(state => state === 'due').length,
  };
}

/** The three moments every player needs an opening for: the first move with White, and an answer to e4 and to d4. */
export const PLACES = ['white', 'e4', 'd4'] as const;
export type Place = (typeof PLACES)[number];

export const placeOf = (key: string): Place => {
  const { side, shelf } = OPENING_COURSES[key];
  return side === 'white' ? 'white' : shelf === 'd4' ? 'd4' : 'e4';
};
/** The moment a position of the repertoire belongs to. */
export const momentOf = (color: Color, line: string[]): Place => color === 'white' ? 'white' : line[0] === 'e4' ? 'e4' : 'd4';
export const openingsAt = (place: Place) => Object.keys(OPENING_COURSES).filter(key => placeOf(key) === place);

const isKnown = ({ known, total }: Learned) => known >= total;

/** Whether the player knows a whole opening for this moment. */
export const answered = (place: Place, repertoire: SavedLine[]) => openingsAt(place).some(key => isKnown(learnedOf(key, repertoire)));

/** The opening to show first at a moment: one that was begun, else the next new one, else the first. */
export function suggested(place: Place, repertoire: SavedLine[]): string {
  const all = openingsAt(place), learned = new Map(all.map(key => [key, learnedOf(key, repertoire)]));
  const begun = all.find(key => learned.get(key)!.known > 0 && !isKnown(learned.get(key)!));
  return begun ?? all.find(key => !isKnown(learned.get(key)!)) ?? all[0];
}

/** The lines of the repertoire that belong to no course: the player typed them in. */
export const ownLines = (repertoire: SavedLine[]) => repertoire.filter(line =>
  !Object.entries(OPENING_COURSES).some(([key, course]) => course.side === line.color && linesOf(key).some(taught => taught.text === line.text)));

// ── The repertoire as the server tells it (api/openings) ──────────────────

export interface OpeningCard {
  id: string;
  source: 'games' | 'custom';
  color: Color;
  fen: string;
  line: string[];
  seen: number | null;
  opening: string | null;
}

export interface OpeningDeck {
  total: number;
  learned: number;
  due: number;
  new: number;
  new_total: number;
  new_per_day: number;
  next_due: string | null;
  colors: Record<Color, number>;
  /** The next one to ask: what is due first, then new ones. */
  card: OpeningCard | null;
  lines: SavedLine[];
}

export interface OpeningAnswer {
  correct: boolean;
  san: string;
  best: string;
  best_san: string;
  source: 'games' | 'custom';
  seen: number | null;
  played: { san: string; count: number }[];
  corrected: boolean;
  reviewed: boolean;
  next_review: string;
  xp?: number;
  next: OpeningDeck;
}
