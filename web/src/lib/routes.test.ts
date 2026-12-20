import { arenaGamePath, gamePath } from './routes';

test('game paths keep their ids safe in the address', () => {
  expect(gamePath(5)).toBe('/games/5');
  expect(gamePath('a/b', 3)).toBe('/games/a%2Fb/3');
  expect(arenaGamePath('m 1', 2)).toBe('/arena/m%201/2');
});
