import { screen, waitFor } from '@testing-library/react';
import { engineEntry, fakeServer, renderAt, STOCKFISH } from '../test/harness';

const marker = document.createElement('meta');
marker.name = 'activity-links';
beforeEach(() => { document.head.append(marker); });
afterEach(() => marker.remove());

test('host actions replace local training before the account loads', async () => {
  fakeServer();
  renderAt('/play/bots');
  await waitFor(() => expect(document.querySelector('torre-play-actions')).toBeInTheDocument());
  expect(document.querySelector('#train-bot, a[href="/play/bots/yours"]')).toBeNull();
});

test('hosted engine links show only available players and ignore training queries', async () => {
  const server = fakeServer();
  server.on('api/engines', () => ({ engines: [STOCKFISH, engineEntry('lc0', 'Leela')] }));
  renderAt('/play/bots/engines?train=1');
  expect(await screen.findByText('Start game', { selector: 'button' })).toBeEnabled();
  expect(screen.queryByText('Leela Zero')).toBeNull();
  expect(screen.queryByText(/installed locally/i)).toBeNull();
});

test('a direct link to Legends waits for the hosted roster and omits downloads', async () => {
  const server = fakeServer();
  server.on('api/masters', () => ({
    masters: [{ id: 'Carlsen', name: 'Magnus Carlsen', games: 20, wins: 12, draws: 7, losses: 1, elo: 2882, rated: true }],
    missing: [{ id: 'Tal', name: 'Mikhail Tal' }],
  }));
  const { location } = renderAt('/play/bots/legends');
  expect(await screen.findByText('Magnus Carlsen', { selector: '.bot-card strong' })).toBeInTheDocument();
  expect(location().pathname).toBe('/play/bots/legends');
  expect(screen.queryByText('Mikhail Tal')).toBeNull();
});

test('old engine management links land on analysis without starting installer polling', async () => {
  const server = fakeServer();
  const { location } = renderAt('/settings/engines');
  await waitFor(() => expect(location().pathname).toBe('/settings/analysis'));
  expect(document.querySelector('a[href="/settings/engines"]')).toBeNull();
  expect(server.calls.some(c => c.path === 'api/engines/install')).toBe(false);
});

test('the hosted journal has its own slot on the overview', async () => {
  fakeServer();
  renderAt('/coach/progress');
  expect(await screen.findByRole('heading', { name: 'My progress' })).toBeInTheDocument();
  expect(document.querySelector('torre-progress')).toBeInTheDocument();
  expect(document.querySelector('.studio-stats-link')).toHaveAttribute('href', '/coach/progress#insights');
});

test('a progress filter goes directly to the game stats', async () => {
  fakeServer();
  renderAt('/coach/progress?grade=best');
  expect(await screen.findByRole('heading', { name: 'Game stats' })).toBeInTheDocument();
  expect(document.querySelector('torre-progress, .studio-stats-link')).toBeNull();
});
