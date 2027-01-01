// Playing a recorded match: one thing after another, only while somebody watches, and to the end once.
import { act, renderHook } from '@testing-library/react';
import { useShow } from './useShow';
import { arenaSound, type Show } from '../lib/arenaShows';
import { resetVariety } from '../lib/commentary';
import { motion } from '../lib/settings';

const voice = vi.hoisted(() => ({ speak: vi.fn(), stop: vi.fn(), playEffect: vi.fn() }));
vi.mock('./useNarration', async load => ({ ...await load<object>(), useNarration: () => ({ speak: voice.speak, stop: voice.stop }) }));
vi.mock('../lib/sounds', async load => ({ ...await load<object>(), playEffect: voice.playEffect }));

const SHOW: Show = {
  slug: 'test', date: '2026-12-29', ids: ['a'], players: [{ name: 'A', model: 'x/a', answers: 'free', help: 0 }, { name: 'B', version: 'B 1' }],
  result: '1-0', end: 'checkmate', tries: 3, fallback: 'random', judge: 'Stockfish 18',
  uci: 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7', san: 'e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#',
  evals: [20, 30, 30, -20, -20, 0, 'm1', 'm0'], seconds: [1, null, 2, null, 3, null, 4], grades: { 6: 'blunder' }, best: { 6: 'g6' }, says: { 1: 'Center.', 6: 'I attack the queen.' },
  impossible: { 5: [{ move: 'Bc5', why: 'reach', piece: 'bishop', from: 'f1', to: 'c5' }] }, random: [], moments: [[6, 'blunder'], [7, 'mate']],
};

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); });
afterEach(() => { resetVariety(); vi.useRealTimers(); motion.set('system'); arenaSound.set(false); });

const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const watch = (inView = true) => renderHook(({ seen }) => useShow(SHOW, seen), { initialProps: { seen: inView } });
/** Lets it play until a move, a try or the end is reached. */
function playTo({ current }: { current: ReturnType<typeof useShow> }, done: () => boolean) {
  for (let i = 0; i < 400 && !done(); i++) wait(250);
  expect(done()).toBe(true);
  return current;
}

test('it plays from the curtain to the last move, with the impossible answer in between, and stays there', () => {
  const { result } = watch();
  expect(result.current).toMatchObject({ playing: true, ply: 0, ended: false, beat: { kind: 'open' } });
  const seen: string[] = [];
  playTo(result, () => {
    const { beat, ply } = result.current, name = beat.kind === 'try' ? `try ${beat.ply}` : `${ply}`;
    if (seen.at(-1) !== name) seen.push(name);
    return result.current.ended;
  });
  expect(seen).toEqual(['0', '1', '2', '3', '4', 'try 5', '5', '6', '7']);
  expect(result.current).toMatchObject({ playing: false, hasMoment: false, moment: 'mate', tried: [1, 0] });
  wait(60000);
  expect(result.current.ply).toBe(7);
  // From the end it starts over.
  act(() => result.current.toggle());
  expect(result.current).toMatchObject({ playing: true, ply: 0 });
});

test('it waits while it is paused, off the screen, or behind another tab', () => {
  const { result, rerender } = watch();
  playTo(result, () => result.current.ply === 1);
  act(() => result.current.toggle());
  wait(30000);
  expect(result.current).toMatchObject({ playing: false, ply: 1 });
  // On a pause the model's words are there for every move, not only for the big ones.
  expect(result.current.quote).toBe('Center.');
  act(() => result.current.toggle());
  rerender({ seen: false });
  wait(30000);
  expect(result.current.ply).toBe(1);
  rerender({ seen: true });
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  wait(30000);
  expect(result.current.ply).toBe(1);
  hidden.mockReturnValue(false);
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  playTo(result, () => result.current.ply === 2);
  hidden.mockRestore();
});

test('it does not start by itself for someone who asked for less motion', () => {
  motion.set('reduce');
  const { result } = watch();
  wait(30000);
  expect(result.current).toMatchObject({ playing: false, ply: 0 });
  act(() => result.current.toggle());
  playTo(result, () => result.current.ply === 1);
});

test('the button shows a big moment coming, then the moment, then the next one', () => {
  const { result } = watch();
  act(() => result.current.toggle());
  act(() => result.current.jump());
  expect(result.current).toMatchObject({ ply: 5, playing: true, moment: null });
  act(() => result.current.jump());
  expect(result.current).toMatchObject({ ply: 6, moment: 'blunder', quote: 'I attack the queen.' });
  act(() => result.current.jump());
  expect(result.current).toMatchObject({ ply: 7, moment: 'mate', ended: true });
  act(() => result.current.seek(3));
  expect(result.current).toMatchObject({ ply: 3, ended: false });
  act(() => result.current.seek(0));
  expect(result.current.beat).toEqual({ kind: 'open' });
});

test('twice as fast takes half the time', () => {
  const time = (fast: boolean) => {
    // The same comment both times: a longer one stays longer.
    resetVariety(() => 0);
    const { result, unmount } = watch();
    act(() => { result.current.setFast(fast); result.current.seek(3); });
    let ms = 0;
    while (result.current.ply === 3) { wait(50); ms += 50; }
    unmount();
    return ms;
  };
  const slow = time(false);
  expect(time(true)).toBeLessThanOrEqual(slow / 2 + 50);
});

test('with the sound on, the next move waits until the comment has been said', () => {
  arenaSound.set(true);
  const { result, unmount } = watch();
  act(() => result.current.seek(6));
  expect(voice.playEffect).toHaveBeenCalled();
  const [narration, done] = voice.speak.mock.lastCall as [{ parts: string[] }, () => void];
  expect(narration.parts).toEqual(result.current.lines);
  wait(30000);
  expect(result.current.ply).toBe(6);
  act(() => done());
  expect(result.current.ply).toBe(7);
  unmount();
  expect(voice.stop).toHaveBeenCalled();
});

test('without the sound nothing is heard', () => {
  const { result } = watch();
  playTo(result, () => result.current.ended);
  expect(voice.speak).not.toHaveBeenCalled();
  expect(voice.playEffect).not.toHaveBeenCalled();
});
