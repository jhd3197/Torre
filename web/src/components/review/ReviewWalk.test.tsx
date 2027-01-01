// Going over a game you just played: the walk through its key moves, trying one again, and the points at the end.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { loadPlay, savePlay } from '../../lib/storage';
import { motion } from '../../lib/settings';
import { boardAfter, fakeServer, renderAt, START } from '../../test/harness';

const MOVES = [['e2e4', 'e4'], ['e7e5', 'e5'], ['d1h5', 'Qh5'], ['g8f6', 'Nf6'], ['h5e5', 'Qxe5+']].map(([uci, san]) => ({ uci, san }));
const line = (cp: number, uci: string, san: string) => ({ cp, mate: null, moves: [san], uci: [uci], depth: 14 });
// From White's side: even, until the queen goes out too early.
const LINES = [
  [line(30, 'e2e4', 'e4'), line(28, 'd2d4', 'd4')], [line(30, 'e7e5', 'e5')],
  [line(35, 'g1f3', 'Nf3'), line(-90, 'd2d4', 'd4')], [line(-300, 'g8f6', 'Nf6')],
  [line(-300, 'h5e5', 'Qxe5+'), line(-900, 'd2d4', 'd4')], [line(-300, 'd8e7', 'Qe7')],
];

let games = 0;
function finished({ paid = false, points = 10, played = MOVES } = {}) {
  const server = fakeServer(), gameId = `walk-${++games}`;
  let claimed = paid;
  server.on('api/review', body => {
    if (body?.cachedOnly) return { plies: [] };
    const from = Number(body?.from), to = Number(body?.to), moves = body?.moves as string[];
    return { plies: Array.from({ length: to - from + 1 }, (_, i) => ({
      ply: from + i, state: boardAfter(moves.slice(0, from + i)), lines: LINES[from + i], best: LINES[from + i][0].uci[0] })) };
  });
  server.on('api/move', body => ({ ...boardAfter([...(body?.moves as string[]), String(body?.move)]), san: body?.move === 'g1f3' ? 'Nf3' : 'd4', uci: body?.move }));
  server.on('api/judge', () => ({ verdict: 'worse', loss: 125 }));
  server.on('api/played', () => ({ recorded: true, improved: [], review: { points, paid: claimed } }));
  server.on('api/played/reviewed', () => { const earned = claimed ? 0 : points; claimed = true; return { points, paid: true, earned }; });
  savePlay({ initialFen: START, moves: played, playerColor: 'white', level: 4, result: '0-1', resigned: true, gameId, botId: 'marcus-moss', elo: 1180, rewarded: true, review: { points, paid } });
  const view = renderAt('/play');
  const paidFor = () => server.calls.filter(call => call.path === 'api/played/reviewed').length;
  return { ...view, server, gameId, paidFor };
}
const open = async () => fireEvent.click(await screen.findByRole('link', { name: /^Review the game/ }));
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const square = (name: string) => fireEvent.click(document.querySelector(`.r-board [data-square="${name}"]`)!);

beforeEach(() => motion.set('reduce'));
afterEach(() => { motion.set('system'); });

test('Rooky goes from the slip to the best move, and the points are paid once', async () => {
  const { location, paidFor } = finished();
  await open();
  expect(await screen.findByText('I found one move to fix and one you played very well.')).toBeVisible();
  const list = within(screen.getByRole('list'));
  expect(list.getAllByRole('button').map(row => row.querySelector('strong')!.textContent)).toEqual(['Move 2: Qh5', 'Move 3: Qxe5+']);
  press('Show me');
  expect(await screen.findByText('Qh5 was a blunder')).toBeVisible();
  expect(paidFor()).toBe(0);
  press('Next');
  expect(await screen.findByText('Qxe5+ was the best move')).toBeVisible();
  press('Finish');
  expect(await screen.findByText('+10 points')).toBeVisible();
  expect(paidFor()).toBe(1);
  press('See the result');
  await waitFor(() => expect(location().pathname).toBe('/play'));
  expect(await screen.findByRole('link', { name: /^Review the game.*Reviewed, 10 points earned$/ })).toBeVisible();
  expect(loadPlay()?.review).toEqual({ points: 10, paid: true });

  // A second look pays nothing and says so by leaving the points out.
  await open();
  expect(await screen.findByText('2 of 2 key moves seen')).toBeVisible();
  press('Show me');
  await screen.findByText('Qh5 was a blunder');
  press('Next');
  await screen.findByText('Qxe5+ was the best move');
  press('Finish');
  expect(await screen.findByText('That was your game')).toBeVisible();
  expect(screen.queryByText('+10 points')).toBeNull();
});

test('a slip can be tried again on the board: a wrong move, a hint, and the right one', async () => {
  finished();
  await open();
  await screen.findByText(/^I found one move to fix/);
  press('Show me');
  await screen.findByText('Qh5 was a blunder');
  press('Try a better move');
  expect(await screen.findByText('Press a piece, then where it should go.')).toBeVisible();
  square('d2'); square('d4');
  expect(await screen.findByText('Not d4', {}, { timeout: 3000 })).toBeVisible();
  expect(screen.getByText('There is something stronger.')).toBeVisible();
  square('d2'); square('d4');
  expect(await screen.findByText('Look at your knight on g1.', {}, { timeout: 3000 })).toBeVisible();
  square('g1'); square('f3');
  expect(await screen.findByText('Yes! Nf3')).toBeVisible();
  expect(screen.getByText('It keeps the game even.')).toBeVisible();
  press('Next');
  await screen.findByText('Qxe5+ was the best move');
  press('Finish');
  expect(await screen.findByText('You fixed your mistake too.')).toBeVisible();
});

test('the better move can be shown instead', async () => {
  finished();
  await open();
  await screen.findByText(/^I found one move to fix/);
  press('Show me');
  await screen.findByText('Qh5 was a blunder');
  press('Show me');
  expect(await screen.findByText('Nf3 was the move')).toBeVisible();
});

test('back and forward go one move at a time, with the buttons and the keys', async () => {
  finished();
  await open();
  await screen.findByText(/^I found one move to fix/);
  expect(screen.getByRole('button', { name: 'One move on' })).toBeDisabled();
  press('One move back');
  expect(await screen.findByText('2... Nf6')).toBeVisible();
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(await screen.findByText('Qh5 was a blunder')).toBeVisible();
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(await screen.findByText('Marcus Moss played this.')).toBeVisible();
});

test('without an engine the page with every move opens instead', async () => {
  // Other moves than above: what has been analysed once is remembered.
  const { server } = finished({ played: [{ uci: 'd2d4', san: 'd4' }, { uci: 'd7d5', san: 'd5' }] });
  server.on('api/review', () => { throw Object.assign(new Error('No engine'), { status: 503 }); });
  await open();
  expect(await screen.findByRole('button', { name: 'Moves' }, { timeout: 5000 })).toBeVisible();
});
