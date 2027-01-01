import { screen, waitFor, within } from '@testing-library/react';
import { savePlay } from '../lib/storage';
import { boardAfter, fakeServer, playMove, renderAt, START } from '../test/harness';

const row = (alias: string, points: number, place: number, me = false) =>
  ({ alias, points, me, wins: 0, country: null, following: false, places: { world: { points: place } } });
const before = [row('Calm Owl', 62, 1), row('Quick Fox', 47, 2), row('Late Crab', 44, 3), row('Me', 40, 4, true)];
const after = [row('Calm Owl', 62, 1), { ...row('Me', 50, 2, true), wins: 1 }, row('Quick Fox', 47, 3), row('Late Crab', 44, 4)];

/** A game that one move wins, on a site that keeps a list. */
async function win({ joined = true, coached = false, signedIn = true, recorded = true, phone = false,
  initial = before, opponents = after } = {}) {
  if (phone) vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const server = fakeServer();
  let won = false;
  if (signedIn) server.on('auth/me', () => ({ email: 'player@example.org' }));
  server.on('auth/bot-leaderboard', () => ({ joined, top: 20, need: {}, rows: won ? opponents : initial }));
  server.on('api/played', () => { won = true; return { improved: [], recorded }; });
  server.on('api/position', body => {
    const moves = body?.moves as string[];
    return { ...boardAfter(moves), ...(moves.length ? { result: '1-0', termination: 'checkmate' } : {}) };
  });
  server.on('api/move', body => ({ san: 'e4#', uci: body?.move, result: '1-0' }));
  savePlay({ initialFen: START, moves: [], playerColor: 'white', level: 4, result: null, botId: 'marcus-moss', elo: 1180, ...(coached ? { coached: true } : {}) });
  renderAt('/play');
  const asked = () => server.calls.filter(call => call.path === 'auth/bot-leaderboard').length;
  await screen.findByRole('button', { name: /on e2$/ });
  if (coached) return asked;
  if (signedIn) await waitFor(() => expect(asked()).toBe(1));
  await playMove(/on e2$/, /e4$/);
  if (phone) return asked;
  // The ways on are there from the start.
  await screen.findByRole('heading', { name: 'You won!' }, { timeout: 4000 });
  expect(within(document.querySelector<HTMLElement>('.o-act')!).getByRole('button', { name: /^Rematch/ })).toBeEnabled();
  return asked;
}

test('a win shows your row above the names it passed, once the site has counted it', async () => {
  const asked = await win();
  expect(await screen.findByRole('heading', { name: 'Up from 4 to 2 this week' })).toBeInTheDocument();
  expect(screen.getByText(/^12 points to place/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'See the whole list' })).toHaveAttribute('href', '/leaderboard');
  const parts = (line: Element) => [...line.querySelectorAll(':scope > :not([aria-hidden])')].map(part => part.textContent);
  expect(document.querySelectorAll('.o-week .player-face')).toHaveLength(4);
  expect(parts(document.querySelector('.o-week .me')!)).toEqual(['2', 'You', '50']);
  expect([...document.querySelectorAll('.o-week li:not(.me)')].map(parts)).toEqual([['1', 'Calm Owl', '62'], ['3', 'Quick Fox', '47'], ['4', 'Late Crab', '44']]);
  expect(asked()).toBe(2);
});

test('a first place says that nobody is ahead', async () => {
  const initial = [row('Calm Owl', 49, 1), ...before.slice(1)];
  const opponents = [{ ...row('Me', 50, 1, true), wins: 1 }, row('Calm Owl', 49, 2), ...after.slice(2)];
  await win({ initial, opponents });
  expect(await screen.findByText(/^Nobody is ahead of you/)).toBeInTheDocument();
});

test('a phone keeps the new place to one line', async () => {
  const asked = await win({ phone: true });
  const climb = await screen.findByRole('link', { name: /^Up from 4 to 2 this week/ }, { timeout: 4000 });
  expect(climb).toHaveAttribute('href', '/leaderboard');
  expect(climb).toHaveTextContent(/12 points to place/);
  expect(document.querySelector('.o-week')).toBeNull();
  expect(asked()).toBe(2);
});

test('a result the journal did not record cannot claim points from another game', async () => {
  const asked = await win({ recorded: false });
  expect(asked()).toBe(1);
  expect(document.querySelector('.o-week, [href="/leaderboard"]')).toBeNull();
});

test('it stays quiet where nothing can climb', async () => {
  await win({ joined: false });
  expect(document.querySelector('.o-week, [href="/leaderboard"]')).toBeNull();
});

test('a game with Rooky’s help is practice and asks for no list', async () => {
  const asked = await win({ coached: true });
  expect(document.querySelector('.o-week, [href="/leaderboard"]')).toBeNull();
  expect(asked()).toBe(0);
});

test('the game on your own computer has no list', async () => {
  const asked = await win({ signedIn: false });
  expect(document.querySelector('.o-week, [href="/leaderboard"]')).toBeNull();
  expect(asked()).toBe(0);
});
