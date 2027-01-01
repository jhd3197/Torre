// What the review walks you through: the few moves that decided your game, and the words for each of them.
import { cachedBoard, reviewedEvals, reviewedResult, type PlyEval } from '../hooks/useChess';
import type { AnalyzedMove, BoardState, Color, EngineLine, EngineResult, GameDetail, Grade } from '../types';
import { sideToMove, startPly } from './format';
import { gradeOf } from './grades';

const SLIPS = 3; // more than this and nobody takes it in
/** A move this close to the best one (in centipawns) is right too. */
const AS_GOOD = 45;
const MATE = 10000;

/** One number from your side of the board. A mate counts as a very large lead. */
export function worth(line: Pick<EngineLine, 'cp' | 'mate'> | Pick<PlyEval, 'cp' | 'mate'> | null | undefined, you: Color) {
  if (!line) return 0;
  const value = line.mate != null ? Math.sign(line.mate) * (MATE - Math.abs(line.mate)) : line.cp ?? 0;
  return you === 'white' ? value : -value;
}

/** In how many moves the line mates for you, or 0. */
export const mateFor = (line: EngineLine | undefined, you: Color) =>
  line?.mate != null && (you === 'white' ? line.mate : -line.mate) > 0 ? Math.abs(line.mate) : 0;

/** How you stand, from lost (0) to winning (4). */
export const standing = (value: number) => value >= 400 ? 4 : value >= 130 ? 3 : value > -130 ? 2 : value > -400 ? 1 : 0;

export interface Walk {
  game: GameDetail; you: Color; last: number;
  boards: BoardState[]; results: (EngineResult | null)[];
  /** Your side's view of every position (index = ply). */
  values: number[];
  grades: (Grade | null)[];
  /** Your worst moves, and every move worth stopping at: those and your best one, in playing order. */
  slips: number[]; stops: number[];
}

/** The plain grade: the finer names (clinical, tricky...) belong to the full review. */
const plain = (move: AnalyzedMove | undefined): Grade => move ? gradeOf({ ...move, badge: undefined }) : 'good';

/** Null until every position has been looked at. */
export function buildWalk(game: GameDetail, you: Color, judged: Map<number, AnalyzedMove>, engineId: string): Walk | null {
  const { initialFen, moves } = game, last = moves.length;
  const evals = reviewedEvals(initialFen, moves, engineId);
  const boards = evals.map((_, ply) => cachedBoard(initialFen, moves, ply));
  if (!last || judged.size < last || evals.some(e => !e) || !boards.every((b): b is BoardState => !!b)) return null;
  const results = evals.map((_, ply) => reviewedResult(initialFen, moves, ply, engineId));
  const over = boards[last].result, values = evals.map(e => worth(e, you));
  if (over) values[last] = over === '1/2-1/2' ? 0 : (over === '1-0') === (you === 'white') ? MATE : -MATE;
  const grades = values.map((_, ply) => ply ? plain(judged.get(ply)) : null);
  const capped = (ply: number) => Math.max(-1200, Math.min(1200, values[ply]));
  const cost = (ply: number) => capped(ply - 1) - capped(ply);
  const yours = values.map((_, ply) => ply).filter(ply => ply > 0 && isYours(game, you, ply));
  const slips = yours.filter(ply => /^(blunder|mistake|miss)$/.test(grades[ply]!)).sort((a, b) => cost(b) - cost(a)).slice(0, SLIPS);
  const walk: Walk = { game, you, last, boards, results, values, grades, slips, stops: [] };
  const shine = yours.filter(ply => /^(best|great|brilliant)$/.test(grades[ply]!)).sort((a, b) => lead(walk, b) - lead(walk, a) || b - a)[0];
  walk.stops = [...slips, ...(shine ? [shine] : [])].sort((a, b) => a - b);
  return walk;
}

export const isYours = (game: GameDetail, you: Color, ply: number) => (ply % 2 === 1) === (sideToMove(game.initialFen) === you);
export const moveNumber = (game: GameDetail, ply: number) => Math.floor((startPly(game.initialFen) + ply - 1) / 2) + 1;
const linesBefore = (walk: Walk, ply: number) => walk.results[ply - 1]?.lines ?? [];

/** How much better your move was than the next best one. */
function lead(walk: Walk, ply: number) {
  const [, second] = linesBefore(walk, ply);
  return second ? Math.min(900, walk.values[ply - 1] - worth(second, walk.you)) : 0;
}

/** The moves that would have been right at a slip, best first. */
export function rightMoves(walk: Walk, ply: number): EngineLine[] {
  const lines = linesBefore(walk, ply), best = lines[0] && worth(lines[0], walk.you), played = walk.game.moves[ply - 1].uci;
  return lines.filter(line => line.uci.length && line.uci[0] !== played && best - worth(line, walk.you) <= AS_GOOD);
}

/** Every square a move touches, and the one it ends on. */
export const squaresOf = (uci: string): [string, string] => [uci.slice(0, 2), uci.slice(2, 4)];

type Say = (key: string, values?: Record<string, string | number>) => string;
/** `brief` is the one sentence a phone has room for. */
export interface Words { pose: string; title: string; text: string; brief?: string }

/** What Rooky says about a key move. `name` is the opponent, null when it was Rooky. */
export function tell(walk: Walk, ply: number, name: string | null, say: Say): Words {
  const { game, you, values, grades, boards } = walk;
  const move = game.moves[ply - 1].san, kind = grades[ply], before = linesBefore(walk, ply)[0], mate = mateFor(before, you);
  if (walk.slips.includes(ply)) {
    if (kind === 'miss') return { pose: 'thinking', title: say(mate ? 'missedMate' : 'missed', { move }), text: mate ? say('hadMate', { n: mate }) : say('hadMore') };
    const answer = walk.results[ply]?.lines[0], reply = answer?.uci[0], hit = reply && boards[ply].pieces[reply.slice(2, 4)];
    const took = game.moves[ply]?.uci === reply;
    const loses = reply && hit && !/p/i.test(hit)
      ? say((name ? took ? 'took' : 'couldTake' : took ? 'coachTook' : 'coachCouldTake'), { name: name ?? '', piece: say('piece.' + hit.toLowerCase()), move: answer.moves[0] }) : '';
    const was = standing(values[ply - 1]), now = standing(values[ply]);
    const swing = was > now ? [!loses && say(`before.${was}`), say(`after.${now}`)].filter(Boolean).join(' ') : say(was > 2 ? 'gaveBack' : 'harder');
    return { pose: kind === 'blunder' ? 'shocked' : 'sheepish', title: say(kind === 'blunder' ? 'blunder' : 'mistake', { move }), text: [loses, swing].filter(Boolean).join(' '), brief: loses || undefined };
  }
  const prize = boards[ply - 1].pieces[game.moves[ply - 1].uci.slice(2, 4)]?.toLowerCase(), now = standing(values[ply]);
  const castles = move.startsWith('O-O');
  const takes = prize && !castles && /[nbrq]/.test(prize) ? say(move.includes('+') ? 'takesCheck' : 'takes', { piece: say('prize.' + prize) }) : '';
  return {
    pose: 'proud', title: say(kind === 'best' ? 'best' : 'great', { move }),
    text: move.includes('#') ? say('mated') : mate ? say('mateSeen', { n: mate })
      : lead(walk, ply) > 150 && now < 4 ? say('only') : [takes, say(`keep.${now}`)].filter(Boolean).join(' '),
  };
}

/** The line of the game on a graph `height` tall, from your side: up is good for you. */
export const graphY = (value: number, height: number) =>
  height / 2 - Math.sign(value) * (1 - Math.exp(-Math.abs(value) / 380)) * (height / 2 - 3);
