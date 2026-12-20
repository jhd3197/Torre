import { afterEach, expect, it, vi } from 'vitest';
import { browserLines, parseLine } from './browserEngine';

const fen = '8/5pk1/6p1/7p/3p1P2/PR6/rb1R1P1P/6K1 b - - 0 31';

afterEach(() => vi.unstubAllGlobals());

it('converts Stockfish UCI lines from Black’s perspective to SAN and White scores', () => {
  const info = 'info depth 14 seldepth 22 multipv 1 score cp -165 nodes 10000 pv a2a1 g1g2 b2c3';
  expect(parseLine(fen, info)).toMatchObject({ depth: 14, cp: 165, mate: null, moves: ['Ra1+', 'Kg2', 'Bc3'] });
  expect(parseLine(fen, info.replace('cp -165', 'mate 3'))?.mate).toBe(-3);
  expect(parseLine(fen, info.replace('nodes', 'upperbound nodes'))).toBeUndefined();
});

it('terminates a local search when the player moves away', async () => {
  const terminate = vi.fn();
  vi.stubGlobal('Worker', class { terminate = terminate; postMessage() {} });
  const controller = new AbortController();
  const request = browserLines(fen, [], 'quick', controller.signal);
  controller.abort();
  await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  expect(terminate).toHaveBeenCalledOnce();
});
