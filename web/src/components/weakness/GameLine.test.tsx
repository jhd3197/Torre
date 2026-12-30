import { fireEvent, render, screen } from '@testing-library/react';
import '../../i18n';
import type { FocusRow } from '../CoachHome';
import { GameLine, TREND_GAMES } from './GameLine';

const game = (i: number, ok: boolean): FocusRow['history'][number] =>
  ({ game: `g${i}`, date: `2026.10.${String(i + 1).padStart(2, '0')}`, opponent: `Rival ${i}`, bot: null, ok, ply: ok ? null : 15 });
const line = (slips: number[], count: number) => Array.from({ length: count }, (_, i) => game(i, !slips.includes(i)));

test('up to ten games the line counts what is missing for a trend', () => {
  render(<GameLine history={line([1], 7)} open={null} onOpen={() => {}} />);
  expect(document.querySelectorAll('.game-half')).toHaveLength(1);
  expect(screen.getByText(new RegExp(`${TREND_GAMES - 7}`), { selector: 'p' })).toBeInTheDocument();
});

test('from ten games on the older half stands against the newer one', () => {
  render(<GameLine history={line([0, 1, 2, 9], 11)} open={null} onOpen={() => {}} />);
  const halves = [...document.querySelectorAll('.game-half')];
  expect(halves.map(half => half.querySelectorAll('li').length)).toEqual([6, 5]);
  expect(halves.map(half => half.querySelectorAll('li[data-slip]').length)).toEqual([3, 1]);
});

test('a game with the slip opens it, and says which one is on the board', () => {
  const open = vi.fn();
  render(<GameLine history={line([1], 3)} open="g1" onOpen={open} />);
  const slip = screen.getByRole('button', { name: /Rival 1/ });
  expect(slip).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(slip);
  expect(open).toHaveBeenCalledWith('g1');
  expect(screen.getAllByRole('button')).toHaveLength(1);
});
