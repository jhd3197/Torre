// The Arena's recorded matches (web/src/data/arena, one JSON file each, written by
// torre/tools/arena_shows.py). They are real games: the file says exactly who played, when, how a
// language model was asked and what it tried before each move. This module turns such a file into
// what the stage plays: the positions, the order of things to show, how long each one stays, and
// what the commentator says.
import shows from '../data/arena/index.json';
import { captureOf, durationWords, evalEventOf, hangsOf, moveWords, reviewLines, sacrificeOf, themeOf, type MoveReview } from './commentary';
import { repeats, replayBoards } from './replayBoard';
import { createFlag, createSetting } from './settings';
import { whiteWinPct } from './stage';
import type { ArenaAiEffort, BoardState, Grade, Impossible, Move } from '../types';

/** One side of a recorded match: a language model (`model`) or an engine (`engine`). */
export interface ShowPlayer {
  name: string;
  /** The model as Prompture names it: "openai/gpt-6-astra". */
  model?: string;
  /** How much the harness told it (arena.AI_LEVELS): 0 only the legal moves, 1 also what each one does. */
  help?: number;
  effort?: ArenaAiEffort | null;
  /** listed: it can only answer with a legal move. free: it may write any move. */
  answers?: 'listed' | 'free';
  /** A model on this computer: its size, how it was packed and the start of its file's hash. */
  build?: string;
  /** Tokens it could think about a move before it had to answer. */
  thinking?: number;
  engine?: string;
  /** The engine's own name for itself: "Stockfish 18". */
  version?: string;
  elo?: number | null;
  /** Seconds an engine had for each move. */
  movetime?: number;
}

export type MomentKind = 'random' | 'promotion' | 'impossible' | 'blunder' | 'brilliant' | 'great' | 'mate' | 'draw';

/** What a poster needs of a match; White is always first. */
export interface ShowCard {
  slug: string;
  date: string;
  players: [ShowPlayer, ShowPlayer];
  result: '1-0' | '0-1' | '1/2-1/2';
  /** How it ended, in python-chess's words: "checkmate", "threefold repetition". */
  end: string;
  plies: number;
  /** Impossible moves each side tried, and moves the rules had to pick for it. */
  impossible: [number, number];
  random: [number, number];
}

/** A whole match. Plies count from 1 (White's first move); `evals[0]` is the starting position. */
export interface Show extends Omit<ShowCard, 'plies' | 'impossible' | 'random'> {
  /** The Arena's own ids of the game; two when it was stopped and continued. */
  ids: string[];
  /** Answers a model gets before the rules pick a move for it, and how they pick. */
  tries: number;
  fallback: 'random';
  /** The engine that judged every position afterwards. */
  judge: string;
  uci: string;
  san: string;
  /** Per position, for White: centipawns, or "m3" and "m-2" for a mate. */
  evals: (number | string | null)[];
  /** Per move, how long a language model took. */
  seconds: (number | null)[];
  grades: Record<string, Grade>;
  /** The move the judge wanted, where a move was graded down. */
  best: Record<string, string>;
  /** The model's own reason for a move, shortened with "…". */
  says: Record<string, string>;
  impossible: Record<string, Impossible[]>;
  random: number[];
  moments: [number, MomentKind][];
  opening?: { ply: number; name: string } | null;
}

/** Every recorded match, in the order the page shows them. The first one opens the Arena. */
export const SHOWS = shows as unknown as ShowCard[];

const files = import.meta.glob<{ default: Show }>(['../data/arena/*.json', '!../data/arena/index.json']);

/** A match's file, loaded when it is watched. Null when there is no such match. */
export async function loadShow(slug: string): Promise<Show | null> {
  const load = files[`../data/arena/${slug}.json`];
  return load ? (await load()).default : null;
}

/** The voice and the move sounds of a match. Off at first: a page must not start to talk by itself. */
export const arenaSound = createFlag('chess-jd-arena-sound', false);

/** The matches seen to the end, by slug: their posters stop hiding who won. */
const watched = createSetting<string>('chess-jd-arena-watched', '', () => true);
export const useWatched = () => new Set(watched.use().split(' '));
export function markWatched(slug: string) {
  const seen = watched.get().split(' ').filter(Boolean);
  if (!seen.includes(slug)) watched.set([...seen, slug].join(' '));
}

/** Whether the model behind a player is a language model. */
export const isModel = (player: ShowPlayer) => !!player.model;

/** White's share of the winning chances, 0 to 100. */
export function whiteShare(value: number | string | null | undefined): number {
  if (value == null) return 50;
  return typeof value === 'string' ? (value.startsWith('m-') ? 0 : 100) : whiteWinPct(value);
}

const scoreOf = (value: number | string | null | undefined): [number | null, number | null] | null =>
  value == null ? null : typeof value === 'string' ? [null, Number(value.slice(1))] : [value, null];

// ---- what is shown, in order ----------------------------------------------------------

/** One thing at a time: the opening picture, an impossible answer before a move, or a move. */
export type Beat = { kind: 'open' } | { kind: 'try'; ply: number; index: number } | { kind: 'move'; ply: number };

export function beatsOf(show: Pick<Show, 'uci' | 'impossible'>): Beat[] {
  const beats: Beat[] = [{ kind: 'open' }];
  show.uci.split(' ').forEach((_, i) => {
    const ply = i + 1;
    show.impossible[ply]?.forEach((_, index) => beats.push({ kind: 'try', ply, index }));
    beats.push({ kind: 'move', ply });
  });
  return beats;
}

/** How many moves are on the board at a beat. */
export const plyAt = (beat: Beat) => (beat.kind === 'open' ? 0 : beat.kind === 'try' ? beat.ply - 1 : beat.ply);

/** Impossible moves each side has tried up to a beat, this one included. */
export function triedBy(show: Pick<Show, 'impossible'>, beat: Beat): [number, number] {
  const tried: [number, number] = [0, 0];
  if (beat.kind === 'open') return tried;
  for (const [key, list] of Object.entries(show.impossible)) {
    const ply = Number(key), side = ply % 2 ? 0 : 1;
    if (ply < beat.ply || (ply === beat.ply && beat.kind === 'move')) tried[side] += list.length;
    else if (ply === beat.ply && beat.kind === 'try') tried[side] += beat.index + 1;
  }
  return tried;
}

/** The next moment after a ply, or null when the last one has passed. */
export const nextMoment = (show: Pick<Show, 'moments'>, ply: number) => show.moments.find(([at]) => at > ply) ?? null;
export const momentAt = (show: Pick<Show, 'moments'>, ply: number) => show.moments.find(([at]) => at === ply)?.[1] ?? null;

// ---- which of the models' words are held up long enough to read ---------------------------

const QUOTE_EVERY = 6; // plies between two quotes in a quiet stretch
const QUOTE_CHARS = [24, 150] as const; // too short says nothing, too long stops the game

/** The plies whose words stay up while the match plays: every moment, the answer to it, and one now and
 *  then in between. Any other move shows its words when the match is paused on it. */
export function quotesOf(show: Pick<Show, 'says' | 'moments' | 'grades' | 'uci'>): Set<number> {
  const said = (ply: number) => show.says[ply]?.length ?? 0;
  const quotes = new Set<number>();
  for (const [ply] of show.moments) for (const near of [ply, ply + 1]) if (said(near)) quotes.add(near);
  const plies = show.uci.split(' ').length;
  let last = 0;
  for (let ply = 1; ply <= plies; ply++) {
    if (quotes.has(ply)) { last = ply; continue; }
    if (ply - last < QUOTE_EVERY || show.grades[ply] === 'book' || quotes.has(ply + 1)) continue;
    if (said(ply) >= QUOTE_CHARS[0] && said(ply) <= QUOTE_CHARS[1]) { quotes.add(ply); last = ply; }
  }
  return quotes;
}

// ---- how long each thing stays --------------------------------------------------------------

const OPEN_MS = 3200, BOOK_MS = 800, QUIET_MS = 1350, TRY_MS = 650, BIG_TRY_MS = 1900, MOMENT_MS = 3400;
const PER_WORD_MS = 210, LONGEST_READ_MS = 7500;

const words = (text = '') => text.split(/\s+/).filter(Boolean).length;
/** Time to read a text, on top of seeing the move. */
const reading = (text = '') => Math.min(LONGEST_READ_MS, words(text) * PER_WORD_MS);

/** Milliseconds a beat stays at normal speed, with what there is to read on it. */
export function beatMs(show: Show, beat: Beat, quote: string, line: string): number {
  if (beat.kind === 'open') return OPEN_MS;
  const moment = momentAt(show, beat.ply);
  if (beat.kind === 'try') return moment ? BIG_TRY_MS : TRY_MS;
  const base = moment ? MOMENT_MS : show.grades[beat.ply] === 'book' ? BOOK_MS : QUIET_MS;
  return Math.max(base, reading(quote) + reading(line) * 0.6 + 500);
}

// ---- the positions and the commentary ---------------------------------------------------------

/** What the commentator knows of a match, recorded or still in play. */
export interface Commented {
  show: Pick<Show, 'grades' | 'evals' | 'best' | 'seconds' | 'random' | 'opening'> & { result: Show['result'] | null };
  moves: Move[];
  /** boards[0] is the start, boards[n] stands after move n. */
  boards: BoardState[];
  /** The thinks long enough to be worth a word: the longest few of the match. */
  longThink: number;
  outOfBook: number | null;
}

export interface Reel extends Commented {
  show: Show;
  beats: Beat[];
  quotes: Set<number>;
}

/** The first move that neither side knew from an opening book. */
function leavesBook(grades: Show['grades'], plies: number): number | null {
  for (let ply = 2; ply <= plies; ply++) if (grades[ply] !== 'book' && grades[ply - 1] === 'book') return ply;
  return null;
}

export function reelOf(show: Show): Reel {
  const san = show.san.split(' ');
  const moves = show.uci.split(' ').map((uci, i) => ({ uci, san: san[i] }));
  const thinks = show.seconds.filter((s): s is number => s !== null).sort((a, b) => b - a);
  return {
    show, moves, boards: replayBoards(moves, show.result, show.end), beats: beatsOf(show), quotes: quotesOf(show),
    longThink: Math.max(30, thinks[2] ?? Infinity), outOfBook: leavesBook(show.grades, moves.length),
  };
}

const LIVE_LONG_THINK = 45; // seconds: nobody knows yet which thinks of a live match will be its longest

/** A match in play, for the commentator. The judge only gives the last position's score and no better move,
 *  so nothing is said about either. `grades[i]` and `seconds[i]` belong to move i + 1. */
export function commentedLive(moves: Move[], grades: (Grade | null)[], seconds: (number | null)[], random: number[], board: BoardState): Commented {
  const known = Object.fromEntries(grades.flatMap((grade, i) => (grade ? [[i + 1, grade]] : [])));
  return {
    show: { grades: known, evals: [], best: {}, seconds, random, opening: null, result: board.result as Show['result'] | null },
    moves, boards: replayBoards(moves, board.result, board.termination), longThink: LIVE_LONG_THINK, outOfBook: leavesBook(known, moves.length),
  };
}

const SLIPS: Grade[] = ['miss', 'mistake', 'blunder'];

/** What the commentator says about a move, as recorded lines (lib/commentary.ts). They are drawn fresh on
 *  each call. In the opening only its name and castling are worth a word. */
export function commentOn(reel: Commented, ply: number, openingName: (name: string) => string = name => name): string[] {
  const { show, moves, boards } = reel;
  const move = moves[ply - 1], before = boards[ply - 1], after = boards[ply];
  const grade = show.grades[ply] ?? 'good';
  const theme = themeOf(move.san, move.uci, before, after, moves[ply - 2], ply, moves[ply - 3]);
  const opening = show.opening?.ply === ply ? openingName(show.opening.name) : null;
  const inBook = grade === 'book';
  if (inBook && !opening && !theme?.kind.startsWith('castle')) return [];
  const [was, is, earlier] = [ply - 1, ply, ply - 2].map(at => scoreOf(show.evals[at]));
  const moverWhite = ply % 2 === 1;
  const review: MoveReview = {
    san: move.san, grade, capture: captureOf(before, after, move.uci), theme, sacrifice: sacrificeOf(before, after, move.uci),
    hangs: hangsOf(before, after, move.uci), evalEvent: evalEventOf(was, is, moverWhite, earlier), moverWhite,
    answersSlip: SLIPS.includes(show.grades[ply - 1]), repetition: repeats(boards, ply),
    firstCapture: move.san.includes('x') && ply > 16 && !moves.slice(0, ply - 1).some(m => m.san.includes('x')),
    result: ply === moves.length ? show.result : null, bestSan: show.best[ply] ?? null, opening, outOfBook: reel.outOfBook === ply,
    thinkSeconds: show.seconds[ply - 1], longThink: reel.longThink,
  };
  return reviewLines(review, show.random.includes(ply));
}

/** The same lines to read: the move the engine wanted and the time a move took are recorded without a full stop. */
export function commentText({ show }: Commented, ply: number, lines: string[]): string {
  const open = [moveWords(show.best[ply] ?? '').at(-1), durationWords(show.seconds[ply - 1] ?? 0)];
  return lines.map(line => (open.includes(line) ? `${line}.` : line)).join(' ');
}
