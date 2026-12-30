// One run of boards: lives, score and what went wrong. It knows nothing of clocks and screens.
import { climb, LEVEL_BOARDS, mix, type Round } from './index';
import type { Action, MiniGame, Scene } from './types';

export const LIVES = 3;

export type Plan =
  | { kind: 'mix' | 'today'; seed: number }
  | { kind: 'game'; game: MiniGame; level: number; seed: number };

/** A board that cost a life: how it stood, what was tried (nothing when the time ran out) and what was right. */
export interface Miss { round: Round; scene: Scene; tried?: Action; answer: readonly Action[] }

export interface RunState {
  index: number;
  round: Round;
  scene: Scene;
  solved: number;
  lives: number;
  misses: readonly Miss[];
  phase: 'play' | 'right' | 'wrong' | 'over';
}

export function createRun(plan: Plan) {
  const boards = plan.kind === 'game' ? climb(plan.game, plan.level, plan.seed) : mix(plan.seed);
  const draw = () => boards.next().value;
  let waiting: Round | null = null;
  const first = draw();
  let state: RunState = { index: 0, round: first, scene: first.scene, solved: 0, lives: LIVES, misses: [], phase: 'play' };

  const set = (change: Partial<RunState>) => (state = { ...state, ...change });
  const lose = (tried?: Action, scene = state.scene) => set({
    phase: 'wrong', scene, lives: state.lives - 1,
    misses: [...state.misses, { round: state.round, scene, tried, answer: state.round.game.answer(state.scene) }],
  });

  return {
    get state() { return state; },
    /** A move or a tap. While the scene still goes on by itself there is nothing to do. */
    act(action: Action): RunState {
      if (state.phase !== 'play' || state.scene.then) return state;
      const { verdict, scene } = state.round.game.act(state.scene, action);
      // A wrong move is taken back, so that the right one can be drawn. After a tap the board may show its secret.
      if (verdict === 'wrong') return lose(action, action.type === 'move' ? state.scene : scene);
      return set(verdict === 'solved' ? { scene, phase: 'right', solved: state.solved + 1 } : { scene });
    },
    /** The time is up. */
    expire: (): RunState => (state.phase === 'play' ? lose() : state),
    /** The scene has gone on: the other side has moved, or the pieces are covered. */
    settle: (): RunState => (state.scene.then ? set({ scene: state.scene.then.scene }) : state),
    /** Make the next board while this one is played, so nobody waits for it. */
    prepare() { waiting ??= draw(); },
    /** The next board, or the end. */
    next(): RunState {
      if (state.phase === 'play' || state.phase === 'over') return state;
      if (!state.lives || (plan.kind === 'game' && state.solved >= LEVEL_BOARDS)) return set({ phase: 'over' });
      const round = waiting ?? draw();
      waiting = null;
      return set({ index: state.index + 1, round, scene: round.scene, phase: 'play' });
    },
    stop: (): RunState => set({ phase: 'over' }),
  };
}
export type Run = ReturnType<typeof createRun>;

/** What a level is worth: a star for each life left once its boards are solved. */
export const starsOf = ({ solved, lives }: Pick<RunState, 'solved' | 'lives'>) => (solved >= LEVEL_BOARDS ? lives : 0);
