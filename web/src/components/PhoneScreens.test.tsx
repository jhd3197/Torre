// The app on a phone: a tab bar instead of the drawer, and Home, the bot lobby, Play and the review laid out for it.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, renderAt, START } from '../test/harness';
import type { GameDetail } from '../types';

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

test('on a phone the rail becomes a tab bar with the five main places', async () => {
  phone();
  fakeServer();
  renderAt('/');
  await act(async () => {});
  expect(document.querySelector('.shell')).toHaveAttribute('data-rail', 'tabs');
  const tabs = screen.getByRole('navigation', { name: 'Studio sections' });
  expect(within(tabs).getAllByRole('link').map(link => link.textContent)).toEqual(['Home', 'Play', 'Story', 'Puzzles', 'Profile']);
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
  expect(document.querySelector('.phone-door[href="/puzzles"] img')).toHaveAttribute('src', 'art/badges/tactician-color.webp');
  expect(document.querySelector('.phone-door[href="/arena"] img')).toHaveAttribute('src', 'art/topics/middlegame.webp');
  expect(within(recent).getByRole('link', { name: /vs Duke-BOT/ })).toHaveAttribute('href', '/games/301');
  expect(within(recent).getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/games');
});

test('the phone lobby opens a bot in a sheet, and Start begins the game without the tab bar', async () => {
  phone();
  fakeServer();
  const { location } = renderAt('/play/bots');
  expect(await screen.findByRole('heading', { name: 'Pick a bot' })).toBeInTheDocument();
  const first = document.querySelector<HTMLButtonElement>('.phone-bot-grid button')!;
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

test('signed in on a phone (no rail, so no account menu), Profile offers Sign out', async () => {
  phone();
  const server = fakeServer();
  server.on('auth/me', () => ({ name: 'Juan', email: 'juan@example.com', admin: false }));
  renderAt('/profile');
  expect(await screen.findByRole('link', { name: 'Sign out' })).toHaveAttribute('href', 'logout');
  expect(screen.getByText('Signed in as juan@example.com')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
});

test('Settings on a phone lists the sections, and each opens as a page of its own', async () => {
  phone();
  fakeServer();
  const { location } = renderAt('/settings');
  // The sidebar's section is left out: a phone has a tab bar.
  expect(await screen.findByRole('link', { name: /Board & pieces/ })).toHaveAttribute('href', '/settings/display');
  expect(screen.queryByRole('link', { name: /^Sidebar/ })).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: /^Sound/ }));
  await waitFor(() => expect(location().pathname).toBe('/settings/sound'));
  expect(await screen.findByRole('switch', { name: 'Mute everything' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
});
