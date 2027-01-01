import { gameById, seedOf } from './index';
import { moments } from './demo';
import { nextLevel } from './record';
import { createRun, LIVES, starsOf, type Run } from './run';
import type { Action, Demo } from './types';

const level = () => createRun({ kind: 'game', game: gameById('find-square')!, level: 1, seed: 3 });
const answer = (run: Run): Action => run.state.round.game.answer(run.state.scene)[0];
const mistake = (run: Run): Action => {
  const right = answer(run);
  return { type: 'tap', square: run.state.scene.taps!.find(at => right.type === 'tap' && at !== right.square)! };
};
/** Play one board to its end and go on. */
function play(run: Run, how: 'right' | 'wrong' | 'late') {
  if (how === 'late') run.expire();
  else if (how === 'wrong') run.act(mistake(run));
  else while (run.state.phase === 'play') { while (run.state.scene.then) run.settle(); run.act(answer(run)); }
  return run.next();
}

test('five boards are a level, and each life left is a star', () => {
  const run = level();
  play(run, 'right');
  play(run, 'wrong');
  for (let i = 0; i < 3; i++) play(run, 'right');
  expect(run.state).toMatchObject({ phase: 'play', solved: 4, lives: 2, index: 5 });
  expect(starsOf(run.state)).toBe(0);
  play(run, 'right');
  expect(run.state).toMatchObject({ phase: 'over', solved: 5, lives: 2 });
  expect(starsOf(run.state)).toBe(2);
});

test('three mistakes end a run, and each is kept with what was tried and what was right', () => {
  const run = level();
  const right = answer(run), tried = mistake(run);
  play(run, 'wrong');
  play(run, 'late');
  expect(run.state.misses[0]).toMatchObject({ tried, answer: [right] });
  expect(run.state.misses[1].tried).toBeUndefined();
  expect(play(run, 'wrong')).toMatchObject({ phase: 'over', lives: 0, solved: 0 });
  expect(run.state.misses).toHaveLength(LIVES);
  // Nothing happens after the end.
  expect(run.act(right)).toBe(run.state);
  expect(run.next()).toBe(run.state);
});

test('a wrong move is taken back, and nothing can be done while a board goes on by itself', () => {
  const run = createRun({ kind: 'game', game: gameById('rook-race')!, level: 4, seed: 8 });
  const { scene, round } = run.state;
  const [from] = Object.keys(scene.moves!);
  const wrong = scene.moves![from].map(to => ({ type: 'move' as const, from, to })).find(move => round.game.act(scene, move).verdict === 'wrong')!;
  run.act(wrong);
  expect(run.state).toMatchObject({ phase: 'wrong', lives: 2 });
  expect(run.state.scene).toBe(scene);

  const waiting = createRun({ kind: 'game', game: { ...round.game, make: () => ({ ...scene, then: { ms: 100, scene } }) }, level: 1, seed: 1 });
  const before = waiting.state;
  expect(waiting.act(wrong)).toBe(before);
  expect(waiting.settle().scene).toBe(scene);
});

test('a mix goes on until the lives are gone, and one that is stopped keeps its score', () => {
  const run = createRun({ kind: 'today', seed: seedOf('mix 2026-12-29') });
  for (let i = 0; i < 12; i++) { run.prepare(); play(run, 'right'); }
  expect(run.state).toMatchObject({ phase: 'play', solved: 12, index: 12, lives: LIVES });
  expect(run.state.round.level).toBe(4);
  expect(run.stop()).toMatchObject({ phase: 'over', solved: 12 });
});

test('the first level that is still open, and the last one when all are done', () => {
  expect(nextLevel(undefined, 10)).toBe(1);
  expect(nextLevel([3, 1, 0, 2], 10)).toBe(3);
  expect(nextLevel([1, 1, 1], 3)).toBe(3);
});

test('a small board plays its moves: a piece takes, picks up stars on its way, changes and appears', () => {
  const demo: Demo = { size: [4, 4], pieces: { a1: 'R', a4: 'n' }, stars: ['a3', 'c1'], mark: 'b2', play: ['a1a4', 'Qa4', 'Nd1', 'a4'] };
  const row = moments(demo).map(({ men, stars, mark }) => ({ men: men.filter(man => !man.gone).map(man => man.piece + man.at), stars, mark }));
  expect(row).toEqual([
    { men: ['Ra1', 'na4'], stars: ['a3', 'c1'], mark: 'b2' },
    { men: ['Ra4'], stars: ['c1'], mark: undefined },
    { men: ['Qa4'], stars: ['c1'], mark: undefined },
    { men: ['Qa4', 'Nd1'], stars: ['c1'], mark: undefined },
    { men: ['Qa4', 'Nd1'], stars: ['c1'], mark: 'a4' },
  ]);
  // A knight jumps over what lies between.
  expect(moments({ size: [3, 3], pieces: { a1: 'N' }, stars: ['a2', 'b3'], play: ['a1b3'] })[1].stars).toEqual(['a2']);
});
