import { expect, test } from 'vitest';
import { coloursOf } from './models';

test('a piece set may bring its own colours to the table, and a broken value never turns the pieces invisible', () => {
  const board = document.createElement('div');
  document.body.append(board);
  const turned = coloursOf(board);
  board.style.setProperty('--solid-white', '.97 .66 .21  .62 .03 .07  1');
  board.style.setProperty('--solid-black', 'gold');
  const [white, black] = coloursOf(board);
  expect(white).toEqual([[0.97, 0.66, 0.21], [0.62, 0.03, 0.07], 1]);
  expect(black).toEqual(turned[1]);
  board.remove();
});
