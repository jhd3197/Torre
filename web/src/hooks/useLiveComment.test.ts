// What Rooky says while a match of your own is played: one line at a time, and time to read it.
import { act, renderHook } from '@testing-library/react';
import { useLiveComment } from './useLiveComment';
import { replayBoards } from '../lib/replayBoard';
import type { ArenaMatch, Grade } from '../types';

type Current = NonNullable<ArenaMatch['current']>;
const UCI = 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6'.split(' '), SAN = 'e4 e5 Nf3 Nc6 Bc4 Nf6'.split(' ');

function after(plies: number, number = 1): Current {
  const moves = UCI.slice(0, plies).map((uci, i) => ({ uci, san: SAN[i] }));
  return { number, white: 0, opening: null, moves, notes: moves.map(() => ({})), board: { ...replayBoards(moves).at(-1)!, result: null, termination: null }, lastMove: UCI[plies - 1] ?? null } as unknown as Current;
}
const grades = (plies: number, last: Grade | null = null) => Array.from({ length: plies }, (_, i): Grade | null => (i === plies - 1 ? last : null));
const watch = () => renderHook(({ plies, last, extra = '', number }: { plies: number; last?: Grade; extra?: string; number?: number }) =>
  useLiveComment(after(plies, number), grades(plies, last), extra), { initialProps: { plies: 0 } as { plies: number; last?: Grade; extra?: string; number?: number } });

let now = 0;
beforeEach(() => { now = 1000; vi.spyOn(performance, 'now').mockImplementation(() => now); });
afterEach(() => { vi.restoreAllMocks(); });

test('a line stays until it has been read, unless something big happens', () => {
  const { result, rerender } = watch();
  expect(result.current).toBeNull();
  rerender({ plies: 3 });
  const first = result.current!;
  expect(first).toMatchObject({ game: 1, ply: 3 });
  expect(first.text).not.toBe('');
  now += 300;
  rerender({ plies: 4 });
  expect(result.current).toEqual(first);
  now += 20000;
  rerender({ plies: 5 });
  expect(result.current!.ply).toBe(5);
  now += 100;
  rerender({ plies: 6, last: 'blunder' });
  expect(result.current).toMatchObject({ ply: 6 });
});

test('a book move without words of its own gets what is known about it, and a new game starts in silence', () => {
  const { result, rerender } = watch();
  act(() => rerender({ plies: 1, last: 'book', extra: 'Magnus Carlsen played this in 666 of 1855 games.' }));
  expect(result.current!.text).toBe('Magnus Carlsen played this in 666 of 1855 games.');
  now += 20000;
  rerender({ plies: 0, number: 2 });
  expect(result.current).toBeNull();
});
