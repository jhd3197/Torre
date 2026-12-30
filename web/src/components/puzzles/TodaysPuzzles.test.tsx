import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { forgetAccount } from '../../hooks/useHostedAccount';
import { boardAfter, fakeServer, playMove, renderAt, START } from '../../test/harness';
import type { LessonCatalog, Puzzle, PuzzleCatalog, TodaySet } from '../../types';

// Every move waits for the one before it to be shown, so a whole set runs past 5 s on a busy machine.
vi.setConfig({ testTimeout: 20000 });

// White's e4 sets it up; Black (the solver) answers e5, White replies Nf3, Black finishes with Nc6.
const puzzle = (id: string): Puzzle => ({
  id, fen: START, setup: { uci: 'e2e4', san: 'e4' },
  moves: [{ uci: 'e7e5', san: 'e5' }, { uci: 'g1f3', san: 'Nf3' }, { uci: 'b8c6', san: 'Nc6' }],
  rating: 1200, mate: false, themes: [], game: null, progress: null,
});

const day = new Date().toISOString().slice(0, 10);
const todaySet = (extra: Partial<TodaySet> = {}): TodaySet => ({
  day, number: 79, set: 1, steps: [{ id: 'one', kind: 'again', result: null }, { id: 'two', kind: 'day', result: null }],
  done: 0, clean: 0, rating: 1489, gain: 0, xp: 0, ...extra,
});

const catalog = (extra: Partial<PuzzleCatalog> = {}): PuzzleCatalog => ({
  rating: 1489, rated: 12, total: 4500, missed: 0, trend: [], groups: [], themes: [], recent: [], problems: [], weak: [],
  week: 0, avg_seconds: null, runs: { streak: { best: 0, played: 0 }, storm: { best: 0, played: 0 } }, ...extra,
});

function serve(set = todaySet()) {
  const server = fakeServer();
  server.on('api/puzzles/today', body => body ? todaySet({ set: 2, steps: [{ id: 'three', kind: 'new', result: null }] }) : set);
  server.on(/^api\/puzzles\/(one|two|three)$/, (_, path) => puzzle(path.split('/').at(-1)!));
  server.on('api/position', body => {
    const moves = body?.moves as string[];
    return boardAfter(moves, moves.length % 2 ? ['e7e5', 'd7d5', 'b8c6'] : ['e2e4', 'g1f3']);
  });
  server.on('api/move', body => ({ ...boardAfter([...(body?.moves as string[]), String(body?.move)]), san: 'd5', uci: String(body?.move) }));
  server.on('api/puzzles/attempt', body => {
    const misses = body?.misses as string[], last = body?.id === 'two';
    return { id: body?.id, at: '', result: 'solved', misses, hint: false, revealed: false, seconds: 9, puzzle_rating: 1200, rated: true,
      score: misses.length ? 0.6 : 1, delta: misses.length ? 3 : 9, rating: 1498, themes: [], xp: last ? 15 : 5, set_done: last };
  });
  return server;
}

const shows = (name: string) => screen.findByRole('button', { name }, { timeout: 3000 });
const move = (from: string, to: string) => playMove(new RegExp(`on ${from}$`), new RegExp(`${to}$`));
const solve = async () => {
  await shows('White pawn on e4');
  await move('e7', 'e5');
  await shows('White knight on f3');
  await move('b8', 'c6');
};
const bars = () => [...document.querySelectorAll('.lesson-bars span')].map(bar => bar.className);

test('today’s puzzles: a bar for each, the next one a tap away, and how it went at the end', async () => {
  const server = serve();
  const told: unknown[] = [];
  const listen = (event: Event) => told.push((event as CustomEvent).detail);
  window.addEventListener('torre-daily', listen);
  try {
    renderAt('/puzzles/today');
    await shows('White pawn on e4');
    expect(screen.getByText('You missed this one before', { selector: '.bubble-tag' })).toBeInTheDocument();
    expect(bars()).toEqual(['current', '']);
    await solve();
    expect(await screen.findByText('+9')).toBeInTheDocument();
    expect(bars()).toEqual(['done clean', '']);
    expect(told).toEqual([]);  // only the puzzle of the day counts for the site's daily streak
    // Another go at the same puzzle does not change how the first one went.
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await solve();
    await screen.findByText('Solved');
    expect(bars()).toEqual(['done clean', '']);

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await shows('White pawn on e4');
    expect(bars()).toEqual(['done clean', 'current']);
    await move('d7', 'd5');
    expect(await screen.findByText(/is not it/)).toBeInTheDocument();
    await solve();
    expect(await screen.findByText('Solved with help')).toBeInTheDocument();
    expect(told).toEqual([{ number: 79, solved: true, misses: 1 }]);

    fireEvent.click(screen.getByRole('button', { name: 'See how it went' }));
    expect(await screen.findByRole('heading', { name: 'Today’s puzzles are done' })).toBeInTheDocument();
    expect(screen.getByText('1 of 2 on the first try.')).toBeInTheDocument();
    expect(screen.getByText('+20')).toBeInTheDocument();
    expect(screen.getByText('+12')).toBeInTheDocument();
    expect(server.calls.filter(c => c.path === 'api/puzzles/attempt')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Play 2 more' }));
    await shows('White pawn on e4');
    expect(server.calls.filter(c => c.path === 'api/puzzles/today').map(c => c.body)).toEqual([undefined, {}]);
    expect(bars()).toEqual(['current']);
  } finally {
    window.removeEventListener('torre-daily', listen);
  }
});

test('a set left in the middle goes on where it stopped, and a finished one shows how it went', async () => {
  serve(todaySet({ steps: [{ id: 'one', kind: 'new', result: 'missed' }, { id: 'two', kind: 'day', result: null }], done: 1 }));
  const first = renderAt('/puzzles/today');
  await shows('White pawn on e4');
  expect(screen.getByText('Puzzle of the day', { selector: '.bubble-tag' })).toBeInTheDocument();
  expect(bars()).toEqual(['done missed', 'current']);
  first.unmount();
  serve(todaySet({ steps: [{ id: 'one', kind: 'new', result: 'solved' }, { id: 'two', kind: 'day', result: 'solved' }], done: 2, xp: 20, gain: -4 }));
  renderAt('/puzzles/today');
  expect(await screen.findByRole('heading', { name: 'Today’s puzzles are done' })).toBeInTheDocument();
  expect(screen.getByText('You worked through every one.')).toBeInTheDocument();
  expect(screen.getByText('−4')).toBeInTheDocument();
});

test('the piece tapped in the email opens the puzzle of the day, in hand when it is the right one', async () => {
  serve();
  const right = renderAt('/puzzles/today?piece=p');
  expect(await screen.findByText(/That’s the right piece/, {}, { timeout: 3000 })).toBeInTheDocument();
  expect(bars()).toEqual(['', 'current']);
  await waitFor(() => expect(screen.getByRole('button', { name: /on e7$/ })).toHaveAttribute('aria-pressed', 'true'));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /e5$/ })); });
  expect(await screen.findByText('Nf3', { selector: '.bubble-text strong' }, { timeout: 3000 })).toBeInTheDocument();
  right.unmount();
  serve();
  renderAt('/puzzles/today?piece=q');
  expect(await screen.findByText(/Not that piece/, {}, { timeout: 3000 })).toBeInTheDocument();
  expect(document.querySelector('[aria-pressed="true"][data-square]')).toBeNull();
});

test('the board in the email opens that puzzle, wherever it is in the set, and the others follow', async () => {
  serve();
  const page = renderAt('/puzzles/today?open=day');
  await shows('White pawn on e4');
  expect(screen.getByText('Puzzle of the day', { selector: '.bubble-tag' })).toBeInTheDocument();
  expect(bars()).toEqual(['', 'current']);
  await solve();
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
  await waitFor(() => expect(bars()).toEqual(['current', 'done clean']));
  page.unmount();
  // Played already: what is left opens.
  serve(todaySet({ steps: [{ id: 'one', kind: 'again', result: null }, { id: 'two', kind: 'day', result: 'clean' }], done: 1 }));
  renderAt('/puzzles/today?open=day');
  await shows('White pawn on e4');
  expect(bars()).toEqual(['current', 'done clean']);
});

describe('on torre.sh', () => {
  const slot = document.createElement('meta');
  slot.name = 'activity-links';
  beforeEach(() => { document.head.append(slot); forgetAccount(); });
  afterEach(() => slot.remove());
  const done = todaySet({ steps: [{ id: 'one', kind: 'new', result: 'clean' }], done: 1, clean: 1, xp: 15 });
  const signedIn = (choices: object, emails = true) => {
    const server = serve(done);
    server.on('auth/me', () => ({ name: 'Ana', email: 'ana@example.com', emails }));
    server.on('auth/email-settings', body => body ? { ...choices, daily: true } : choices);
    return server;
  };

  test('a finished set offers tomorrow’s puzzle by email, and says once it is on', async () => {
    const server = signedIn({ daily: false, reminders: true, weekly: true });
    renderAt('/puzzles/today');
    fireEvent.click(await screen.findByRole('button', { name: 'Email me tomorrow’s puzzle' }));
    expect(await screen.findByText('Done. It arrives every morning.')).toBeInTheDocument();
    expect(server.calls.filter(c => c.path === 'auth/email-settings' && c.body).map(c => c.body))
      .toEqual([{ daily: true, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }]);
  });

  test('whoever gets it already, or cannot, is not asked', async () => {
    const has = signedIn({ daily: true });
    const first = renderAt('/puzzles/today');
    await screen.findByRole('heading', { name: 'Today’s puzzles are done' });
    await waitFor(() => expect(has.calls.some(c => c.path === 'auth/email-settings')).toBe(true));
    expect(screen.queryByRole('button', { name: 'Email me tomorrow’s puzzle' })).toBeNull();
    first.unmount();
    forgetAccount();
    const off = signedIn({ daily: false }, false);
    renderAt('/puzzles/today');
    await screen.findByRole('heading', { name: 'Today’s puzzles are done' });
    expect(off.calls.some(c => c.path === 'auth/email-settings')).toBe(false);
  });
});

test('the puzzles page starts with today’s set', async () => {
  serve().on('api/puzzles', () => catalog({ today: { done: 3, total: 8, set: 1 } }));
  renderAt('/puzzles');
  const scene = within(await screen.findByRole('region', { name: 'Today’s puzzles' }));
  expect(scene.getByRole('link', { name: 'Puzzle 4' })).toHaveAttribute('href', '/puzzles/today');
  expect(scene.getByRole('img', { name: '3 of 8 done' }).querySelectorAll('.in')).toHaveLength(3);
});

describe('Home', () => {
  const lessons: LessonCatalog = { problems: [], lessons: [{
    slug: 'the-rook', title: 'The rook', summary: 'Rooks move in straight lines.', category: 'basics', level: 'beginner', minutes: 3,
    requires: [], unit: null, practice: null, steps: 4, step: 0, completed: null,
  }] };
  const home = (extra: Partial<PuzzleCatalog>) => {
    const server = serve();
    server.on('api/lessons', () => lessons);
    server.on('api/puzzles', () => catalog({ today: { done: 0, total: 8, set: 1 }, ...extra }));
    return renderAt('/');
  };

  test('someone who solves puzzles meets today’s first', async () => {
    home({ rated: 12 });
    expect(await screen.findByRole('heading', { name: 'Today’s puzzles' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/puzzles/today');
    // They are the hero, so the island below keeps to your rating.
    expect(screen.getByRole('link', { name: /^Puzzles\s*Rating 1489/ })).toHaveAttribute('href', '/puzzles');
  });

  test('a newcomer meets the lesson first, and today’s puzzles under their island', async () => {
    home({ rated: 2 });
    expect(await screen.findByRole('heading', { name: 'The rook' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start the lesson' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Puzzles\s*8 new puzzles today$/ })).toHaveAttribute('href', '/puzzles');
  });
});
