// The app on a phone: a tab bar instead of the drawer, and Home, the bot lobby, Play and the review laid out for it.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, renderAt, START } from '../test/harness';
import { keepAnswer } from '../lib/lastAnswer';
import type { GameDetail, LessonCatalog } from '../types';

/** A phone: every width query matches, motion preferences don't. */
function phone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width'), media: query,
    addEventListener: () => {}, removeEventListener: () => {},
  }));
}

const GAME = { id: 301, opponent: 'Duke-BOT', date: '2026.09.05', user_result: 1, user_color: 'white', plies: 4 };

function serveGame(server: ReturnType<typeof fakeServer>) {
  server.on('api/games', () => ({ games: [GAME], engine: true }));
  server.on('api/games/301', (): GameDetail => ({
    initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }, { uci: 'g1f3', san: 'Nf3' }, { uci: 'b8c6', san: 'Nc6' }],
    headers: { White: 'jhd3197', Black: 'Duke-BOT', Result: '1-0', Date: '2026.09.05' },
    record: { id: 301, user_color: 'white', opponent: 'Duke-BOT' },
  }));
}

test('on a phone the rail becomes a tab bar with five sections and More', async () => {
  phone();
  fakeServer();
  renderAt('/');
  await act(async () => {});
  expect(document.querySelector('.shell')).toHaveAttribute('data-rail', 'tabs');
  const tabs = screen.getByRole('navigation', { name: 'Studio sections' });
  expect(within(tabs).getAllByRole('link').map(link => link.textContent)).toEqual(['Home', 'Story', 'Play', 'Puzzles', 'Coach']);
  expect(within(tabs).getByRole('button', { name: 'More' })).toHaveAttribute('aria-haspopup', 'dialog');
  expect(within(tabs).getByRole('link', { name: 'Play' })).toHaveAttribute('href', '/play/bots');
  expect(within(tabs).getByRole('link', { name: 'Story' })).toHaveAttribute('href', '/story');
  expect(document.querySelector('.phone-door[href="/games"] img')).toHaveAttribute('src', 'art/topics/games.webp');
  expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
});

test('Home on a phone has settings at the top and your last games, each opening its review', async () => {
  phone();
  serveGame(fakeServer());
  renderAt('/');
  expect(await screen.findByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  const recent = await screen.findByRole('region', { name: 'Recent games' });
  expect(document.querySelector('.phone-door[href="/games/301"] img')).toHaveAttribute('src', 'art/topics/analysis.webp');
  expect(document.querySelector('.phone-door[href="/play/bots"] img')).toHaveAttribute('src', 'art/topics/bots.webp');
  expect(document.querySelector('.phone-door[href="/puzzles"] img')).toHaveAttribute('src', 'art/nav/puzzles.webp');
  expect(document.querySelector('.phone-door[href="/arena"] img')).toHaveAttribute('src', 'art/nav/arena.webp');
  expect(within(recent).getByRole('link', { name: /vs Duke-BOT/ })).toHaveAttribute('href', '/games/301');
  expect(within(recent).getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/games');
});

const LESSONS: LessonCatalog = { problems: [], lessons: [{
  slug: 'the-rook', title: 'The rook', summary: 'Rooks move in straight lines.', category: 'basics', level: 'beginner', minutes: 3,
  requires: [], unit: null, practice: null, steps: 4, step: 0, completed: null,
}] };
const PUZZLES = { rating: 1500, rated: 0, total: 100, missed: 0, trend: [], themes: [], groups: [], recent: [], problems: [], today: { done: 0, total: 8, set: 1 } };

test('Home on a phone puts the lesson first for a newcomer and lists the puzzles for today', async () => {
  phone();
  const server = fakeServer();
  server.on('api/lessons', () => LESSONS);
  server.on('api/puzzles', () => PUZZLES);
  renderAt('/');
  expect(await screen.findByRole('heading', { name: 'The rook', level: 1 })).toBeInTheDocument();
  const today = screen.getByRole('region', { name: 'Today' });
  expect(within(today).getByRole('link', { name: /Today’s puzzles\s*8 picked for you\s*Start/ })).toHaveAttribute('href', '/puzzles/today');
});

test('a player with a long history meets today’s puzzles first, though Home loads six games', async () => {
  phone();
  const server = fakeServer();
  server.on('api/lessons', () => LESSONS);
  server.on('api/puzzles', () => PUZZLES);
  server.on('api/games', () => ({ games: [GAME], engine: true, total: 40 }));
  renderAt('/');
  expect(await screen.findByRole('heading', { name: 'Today’s puzzles', level: 1 })).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Today' })).getByRole('link', { name: /The rook\s*Chapter 1 · Lesson\s*Start/ })).toBeInTheDocument();
});

test('Home opens on what it knew last time while the server is still starting', async () => {
  phone();
  keepAnswer('api/lessons', LESSONS);
  keepAnswer('api/puzzles', PUZZLES);
  keepAnswer('api/games', { games: [GAME], engine: true });
  const server = fakeServer();
  for (const path of ['api/lessons', 'api/puzzles', 'api/games']) server.on(path, () => new Promise(() => {}));
  renderAt('/');
  await act(async () => {});
  expect(screen.getByRole('heading', { name: 'The rook', level: 1 })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Today’s puzzles/ })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /vs Duke-BOT/ })).toHaveAttribute('href', '/games/301');
});

test('on torre.sh the friends door takes the place of the arena, and today has room for the chest', async () => {
  phone();
  const marker = document.createElement('meta');
  marker.name = 'activity-links';
  document.head.append(marker);
  try {
    fakeServer();
    renderAt('/');
    await act(async () => {});
    expect(document.querySelector('.phone-doors torre-play-actions')).toBeInTheDocument();
    expect(document.querySelector('.phone-door[href="/arena"]')).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Today' })).queryByRole('link')).toBeNull();
    expect(document.querySelector('.phone-today torre-today')).toBeInTheDocument();
  } finally { marker.remove(); }
});

test('the phone lobby opens a bot in a sheet, and Start begins the game without the tab bar', async () => {
  phone();
  fakeServer();
  const { location } = renderAt('/play/bots');
  expect(await screen.findByRole('heading', { name: 'Pick a bot' })).toBeInTheDocument();
  const first = document.querySelector<HTMLButtonElement>('.bot-cells button')!;
  fireEvent.click(first);
  const sheet = await screen.findByRole('dialog');
  fireEvent.click(within(sheet).getByRole('button', { name: 'Start game' }));
  await waitFor(() => expect(location().pathname).toBe('/play'));
  // A game keeps the whole screen: no tab bar to tap away by accident.
  expect(screen.queryByRole('navigation', { name: 'Studio sections' })).toBeNull();
  // Before your first move the game can still be left without counting.
  expect(await screen.findByRole('button', { name: /Leave game/ })).toBeInTheDocument();
  expect(screen.getByText('Moves appear here. Tap one to look back.')).toBeInTheDocument();
});

test('a review on a phone gives the tab bar\'s room to its own controls', async () => {
  phone();
  serveGame(fakeServer());
  const { location } = renderAt('/games/301');
  expect(await screen.findByRole('link', { name: 'Back' })).toHaveAttribute('href', '/games');
  expect(screen.queryByRole('navigation', { name: 'Studio sections' })).toBeNull();
  // The opening review runs first; the tabs come once it is done.
  await waitFor(() => expect(screen.queryByRole('status', { name: 'Reviewing your game' })).toBeNull());
  fireEvent.click(await screen.findByRole('button', { name: 'Moves' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Next move' }));
  await waitFor(() => expect(location().pathname).toBe('/games/301/1'));
  expect(screen.getByRole('button', { name: /^Go to move 1, e4/ })).toHaveAttribute('aria-current', 'step');
});

test('signed in on a phone (no rail, so no account menu), Settings opens with your account and its way out', async () => {
  phone();
  const server = fakeServer();
  server.on('auth/me', () => ({ name: 'Ana', email: 'ana@example.com', admin: false }));
  server.on('auth/leaderboard-profile', () => ({ joined: false, alias: null, tag: null, country: null, shareProgress: false }));
  const slot = document.createElement('meta');
  slot.name = 'activity-links';
  document.head.append(slot);
  try {
    const { location } = renderAt('/settings');
    fireEvent.click(await screen.findByRole('link', { name: /Ana.*ana@example\.com/ }));
    await waitFor(() => expect(location().pathname).toBe('/settings/account'));
    expect(await screen.findByRole('link', { name: 'Sign out' })).toHaveAttribute('href', 'logout');
  } finally {
    slot.remove();
  }
});

test('Settings on a phone lists the sections, and each opens as a page of its own', async () => {
  phone();
  fakeServer();
  const { location } = renderAt('/settings');
  // The sidebar's section is left out: a phone has a tab bar.
  expect(await screen.findByRole('link', { name: /Board & pieces/ })).toHaveAttribute('href', '/settings/display');
  expect(screen.queryByRole('link', { name: /^Sidebar/ })).toBeNull();
  // Neither does the search offer it, or keys that a phone has not got.
  const search = screen.getByRole('searchbox', { name: 'Search settings' });
  for (const missing of ['sidebar', 'shortcuts']) {
    fireEvent.change(search, { target: { value: missing } });
    expect(screen.getByRole('heading', { name: `No setting matches “${missing}”.` })).toBeInTheDocument();
  }
  fireEvent.change(search, { target: { value: '' } });
  fireEvent.click(screen.getByRole('link', { name: /^Sound/ }));
  await waitFor(() => expect(location().pathname).toBe('/settings/sound'));
  expect(await screen.findByRole('switch', { name: 'Mute everything' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
});
