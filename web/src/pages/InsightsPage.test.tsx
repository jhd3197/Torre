import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, renderAt, START } from '../test/harness';
import { costliest, heightAt, moments, placeOf, ridge, summit, trend, type Findings, type Slip } from '../components/insights/findings';

afterEach(() => { vi.useRealTimers(); });

const slip = (extra: Partial<Slip> = {}): Slip => ({
  game: 'g9', date: '2026.10.09', opponent: 'Granny Rose', bot: 'granny-rose', color: 'white', result: 0,
  ply: 41, number: 21, phase: 'middlegame', class: 'blunder', lost: 40, at: 0.5, ...extra,
});
const played = (i: number, accuracy = 70, result = 1) =>
  ({ game: `g${i}`, date: `2026.10.${String(i + 1).padStart(2, '0')}`, opponent: `Rival ${i}`, color: 'white' as const, result, accuracy });
const opening = (name: string, fen: string, won: number, lost: number) =>
  ({ name, fen, games: won + lost, won, drawn: 0, lost, last: played(4) });
/** Twelve analyzed games, most of them lost in the middlegame. */
const findings = (extra: Partial<Findings> = {}): Findings => ({
  games: 12, analyzed: 12, enough: { phases: 5, accuracy: 10, starts: 5, kinds: 5 },
  phases: {
    opening: { moves: 90, slips: 1, lost: 12, share: 9 }, middlegame: { moves: 200, slips: 6, lost: 98, share: 74 },
    endgame: { moves: 80, slips: 2, lost: 22, share: 17 },
  },
  slips: [slip(), slip({ game: 'g3', ply: 71, number: 36, phase: 'endgame', at: 0.4, lost: 22, opponent: 'Ned' }),
    slip({ game: 'g2', ply: 9, number: 5, phase: 'opening', at: 0.4, lost: 12 }), slip({ game: 'g7', ply: 55, number: 28, at: 0.9, lost: 25 })],
  accuracy: Array.from({ length: 12 }, (_, i) => played(i, i < 7 ? 70 : 81, i === 2 ? 0 : 1)),
  starts: [
    { color: 'white', move: 'e4', uci: 'e2e4', fen: START, games: 8, won: 6, drawn: 0, lost: 2,
      openings: [opening('Italian Game', `${START}#1`, 5, 0), opening('Four Knights Game', `${START}#2`, 1, 2)] },
  ],
  kinds: [{ skill: 'fork', title: 'Forks', slips: 2, games: 2, lost: 30 }, { skill: 'hanging-piece', title: 'Hanging pieces', slips: 5, games: 4, lost: 90 }],
  ...extra,
});
const show = (found: unknown, path = '/insights') => {
  const server = fakeServer();
  server.on('api/findings', () => found);
  return { server, ...renderAt(path) };
};

describe('the sums behind the pictures', () => {
  test('the range is highest where the most chances were lost', () => {
    const heights = ridge(findings().slips);
    expect(Math.max(...heights)).toBe(1);
    expect(Math.abs(summit(heights) - placeOf(slip()))).toBeLessThan(0.02);
    expect(heightAt(heights, 0.02)).toBeLessThan(0.1);
    expect(ridge([]).every(height => height === 0)).toBe(true);
    expect(costliest(findings())).toBe('middlegame');
  });

  test('the moments of a part come by their cost, and never so close that the faces cover each other', () => {
    const near = [slip({ game: 'a', at: 0.5, lost: 40 }), slip({ game: 'b', at: 0.52, lost: 39 }), slip({ game: 'c', at: 0.9, lost: 8 })];
    expect(moments(near, 'middlegame', 4).map(row => row.game)).toEqual(['a', 'c']);
    expect(moments(near, 'middlegame', 4, [placeOf(near[0])]).map(row => row.game)).toEqual(['c']);
  });

  test('a point or two up or down is still steady', () => {
    const rows = (before: number, now: number) => [...Array(6).fill({ accuracy: before }), ...Array(5).fill({ accuracy: now })];
    expect(trend(rows(70, 72)).way).toBe('steady');
    expect(trend(rows(70, 80))).toEqual({ now: 80, before: 70, way: 'up' });
    expect(trend(rows(80, 70)).way).toBe('down');
  });
});

test('twelve bot games say where they are lost, how it goes and what costs most, each with one thing to do', async () => {
  show(findings());
  expect(await screen.findByRole('heading', { name: 'The middlegame costs you the most' })).toBeInTheDocument();
  expect(screen.getByText('Your last 12 games')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Practice the middlegame' })).toHaveAttribute('href', '/train?phase=middlegame');

  expect(screen.getByRole('heading', { name: 'Your accuracy is going up' })).toBeInTheDocument();
  expect(screen.getByText('81% in the last 5 games, 70% before')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Lost against Rival 2, 70%' })).toHaveAttribute('href', '/games/g2');
  expect(screen.getByRole('link', { name: 'Review your weakest game' })).toHaveAttribute('href', '/games/g0');

  // The costliest kind leads, whatever order it came in.
  expect(screen.getByRole('heading', { name: 'Hanging pieces in 4 of 12 games' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Practice these' })).toHaveAttribute('href', '/train?skill=hanging-piece');
});

test('another part of the game shows its own moments and its own practice', async () => {
  show(findings());
  fireEvent.click(await screen.findByRole('button', { name: 'Endgame 17%' }));
  expect(screen.getByRole('link', { name: 'Move 36 against Ned' })).toHaveAttribute('href', '/games/g3/71');
  expect(screen.queryByRole('link', { name: 'Move 28 against Granny Rose' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Practice the endgame' })).toHaveAttribute('href', '/train?phase=endgame');
});

test('each colour lists its openings, and the board shows the one you pick', async () => {
  show(findings());
  const white = within(await screen.findByRole('region', { name: 'With White you won 6 of 8' }));
  // The one that goes worst is open first.
  expect(white.getByRole('button', { name: /Four Knights Game/ })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(white.getByRole('button', { name: /Italian Game/ }));
  expect(white.getByRole('button', { name: /Italian Game/ })).toHaveAttribute('aria-pressed', 'true');
  expect(white.getByRole('link', { name: 'Learn it' })).toHaveAttribute('href', expect.stringMatching(/^\/openings/));
  expect(white.getByRole('img', { name: '5 won, 0 drawn, 0 lost' })).toBeInTheDocument();
  expect(screen.getByText('No games with Black yet')).toBeInTheDocument();
});

describe('too few games for a claim', () => {
  const few = (count: number, saved = count) => findings({ games: saved, analyzed: count, accuracy: findings().accuracy.slice(0, count), slips: [], starts: [], kinds: [] });

  test('without a game it asks for the first ones', async () => {
    show(few(0));
    expect(await screen.findByRole('heading', { name: 'Play 5 games' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play a game' })).toHaveAttribute('href', '/play');
    expect(screen.getByRole('link', { name: 'Bring in games' })).toHaveAttribute('href', '/import');
  });

  test('with some it says how many are missing', async () => {
    show(few(3));
    expect(await screen.findByRole('heading', { name: '2 more games' })).toBeInTheDocument();
    expect(document.querySelectorAll('.too-early-seats li')).toHaveLength(5);
    expect(document.querySelectorAll('.too-early-seats li > *')).toHaveLength(3);
  });

  test('games the engine has not read are analyzed from here, with the progress in sight', async () => {
    const { server } = show(few(0, 9));
    let running = false;
    const job = () => ({ running, total: 9, done: running ? 1 : 0, failed: 0, current: running ? { opponent: 'Duke-BOT' } : null, error: null, remaining: 9, outdated: 0, engine: true });
    server.on('api/analysis', job);
    server.on('api/analysis/start', () => { running = true; return job(); });
    expect(await screen.findByRole('heading', { name: '9 games still have to be analyzed' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Analyze all' }));
    expect(await screen.findByText('1 of 9, against Duke-BOT')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  });

  test('up to ten games the accuracy shows without a trend', async () => {
    show(findings({ games: 7, analyzed: 7, accuracy: findings().accuracy.slice(0, 7) }));
    expect(await screen.findByRole('heading', { name: 'Your accuracy' })).toBeInTheDocument();
    expect(screen.getByText('3 more games and you will see where it is going')).toBeInTheDocument();
  });
});

describe('your moves by grade', () => {
  test('from the best to the worst, without the ones that say nothing', async () => {
    const { server } = show(findings());
    server.on(/^api\/insights\/moves/, () => ({ counts: { blunder: 8, book: 5, brilliant: 1, forced: 1, good: 4, mistake: 7 }, total: 26, offset: 0, limit: 5, examples: [] }));
    const moves = within(await screen.findByRole('region', { name: 'Your moves' }));
    expect(moves.getAllByRole('button').map(button => button.textContent)).toEqual(['1 Brilliant', '4 Good', '7 Mistakes', '8 Blunders']);
  });

  test('a grade opens its saved moves on a board, without asking the engine', async () => {
    // A date of another year says the year as well.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T12:00:00') });
    const { server, location } = show(findings(), '/insights?grade=greedy');
    server.on(/^api\/insights\/moves/, () => ({
      counts: { greedy: 1 }, total: 1, offset: 0, limit: 5, examples: [{
        id: 'first', ply: 9, number: 5, color: 'white', san: 'Nxd4', opponent: 'Rival', date: '2026.09.04',
        reason: 'check', piece: 'pawn', before: { fen: START }, played: { fen: START, san: 'Nxd4', uci: 'f3d4' },
        reply: { fen: START, san: 'Qa5+', uci: 'd8a5' },
      }],
    }));
    expect(await screen.findByText(/took their pawn on d4/)).toHaveTextContent('Qa5+');
    expect(screen.getByText('Rival, Sep 4')).toBeInTheDocument();
    expect(screen.getByRole('dialog').querySelector('a')).toHaveAttribute('href', '/games/first/9');
    expect(server.calls.some(call => ['api/engine', 'api/review', 'api/analysis/start'].includes(call.path))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(location().search).toBe(''));
  });
});

test.each([
  ['/insights/openings', '/insights#openings'], ['/insights/nope', '/insights'], ['/coach/progress/blunders', '/insights'], ['/coach/progress?grade=greedy', '/insights?grade=greedy'],
])('the old address %s leads to %s', async (from, to) => {
  const { location } = show(findings(), from);
  await waitFor(() => expect(location().pathname + location().search + location().hash).toBe(to));
});

test('a failed load says so and tries again', async () => {
  let broken = true;
  const server = fakeServer();
  server.on('api/findings', () => { if (broken) throw new Error('offline'); return findings(); });
  renderAt('/insights');
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load analysis.');
  broken = false;
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('heading', { name: 'The middlegame costs you the most' })).toBeInTheDocument();
});
