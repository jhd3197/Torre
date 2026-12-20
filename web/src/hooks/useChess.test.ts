import { act, renderHook, waitFor } from '@testing-library/react';
import { boardAfter, fakeServer, START } from '../test/harness';
import type { Move } from '../types';
import { cachedBoard, fetchPosition, playMove, usePosition } from './useChess';

const e4 = { uci: 'e2e4', san: 'e4' };
const e5 = { uci: 'e7e5', san: 'e5' };

test('an engine reply with a complete confirmed position skips the redundant move request', async () => {
  const server = fakeServer();
  const fen = START.replace('0 1', '0 5');
  const next = { ...boardAfter([e4.uci, e5.uci]), ...e5 };
  expect(await playMove(fen, [e4], e5.uci, undefined, next)).toEqual(next);
  expect(await fetchPosition(fen, [e4.uci, e5.uci])).toEqual(next);
  expect(server.calls).toEqual([]);
  server.on('api/move', () => next);
  await playMove(fen, [e4], e5.uci, undefined, { ...next, uci:'a1a2' });
  expect(server.calls.map(c => c.path)).toEqual(['api/move']);
});

test('player moves, bot replies and takebacks render the right board immediately without extra requests', async () => {
  const server = fakeServer();
  server.on('api/move', body => ({
    ...boardAfter([...(body?.moves as string[]), String(body?.move)]),
    ...(body?.move === e4.uci ? e4 : e5),
  }));
  const start = await fetchPosition(START, []);
  const rendered = vi.fn();
  const { rerender } = renderHook(({ moves, enabled }) => {
    const view = usePosition(START, moves, enabled);
    rendered(view);
    return view;
  }, { initialProps: { moves: [] as Move[], enabled: true } });

  function show(moves: Move[], board: typeof start | null) {
    rendered.mockClear();
    rerender({ moves, enabled: !!board });
    expect(rendered.mock.calls[0][0]).toEqual({ board, current: !!board, error: null });
  }

  const player = await playMove(START, [], e4.uci);
  show([e4], player);
  const bot = await playMove(START, [e4], e5.uci);
  show([e4, e5], bot);
  show([e4], player);
  show([], start);
  show([e4], null);
  show([e4], player);
  expect(server.calls.map(c => c.path)).toEqual(['api/position', 'api/move', 'api/move']);
  expect(cachedBoard(START, [e5], 1)).toBeUndefined();
  expect(cachedBoard(START.replace('0 1', '0 2'), [e4], 1)).toBeUndefined();
});

test('failed, incomplete, mismatched and cancelled moves leave the position uncached', async () => {
  const server = fakeServer();
  const fen = START.replace('0 1', '0 3');
  server.on('api/move', () => { throw new Error('Illegal move'); });
  await expect(playMove(fen, [], e4.uci)).rejects.toThrow('Illegal move');
  server.on('api/move', () => ({ ...e4, result: null }));
  await playMove(fen, [], e4.uci);
  server.on('api/move', () => ({ ...boardAfter([e5.uci]), ...e5 }));
  await playMove(fen, [], e4.uci);
  const controller = new AbortController();
  server.on('api/move', () => ({ ...boardAfter([e4.uci]), ...e4 }));
  const move = playMove(fen, [], e4.uci, controller.signal);
  controller.abort();
  await move; // The fake server deliberately delivers the response after cancellation.
  expect(cachedBoard(fen, [e4], 1)).toBeUndefined();
  expect(cachedBoard(fen, [e5], 1)).toBeUndefined();
  await fetchPosition(fen, [e4.uci]);
  expect(server.calls.at(-1)?.path).toBe('api/position');
});

test('a stale request cannot replace the board after undo, and a failed load never enables an old board', async () => {
  const server = fakeServer();
  const fen = START.replace('0 1', '0 4');
  const start = await fetchPosition(fen, []);
  let release!: () => void;
  const delay = new Promise<void>(resolve => { release = resolve; });
  server.on('api/position', async () => { await delay; return boardAfter([e4.uci]); });
  const { result, rerender } = renderHook((moves: Move[]) => usePosition(fen, moves), { initialProps: [] as Move[] });
  rerender([e4]);
  expect(result.current).toEqual({ board: start, current: false, error: null });
  rerender([]);
  await act(async () => { release(); await delay; });
  expect(cachedBoard(fen, [e4], 1)).toBeUndefined();
  expect(result.current).toEqual({ board: start, current: true, error: null });

  server.on('api/position', () => { throw new Error('Offline'); });
  rerender([e4]);
  await waitFor(() => expect(result.current).toEqual({ board: start, current: false, error: 'Offline' }));
  rerender([]);
  expect(result.current).toEqual({ board: start, current: true, error: null });
});
