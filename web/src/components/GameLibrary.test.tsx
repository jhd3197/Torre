import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { fakeServer, renderAt } from '../test/harness';

const games = Array.from({ length: 6 }, (_, index) => ({
  id: index, opponent: 'Recent ' + index, user_result: 1, date: '2026.10.01',
}));
const page = {
  engine: true, games, total: 42, matched: 42, revision: 'v1',
  overview: {
    counts: { win: 21, draw: 11, loss: 10 }, form: games,
    rated: [{ id: 31, date: '2026.09.01', user_rating: 1750 }],
  },
};
const cards = () => screen.queryAllByRole('link', { name: /Replay game against/ });
const more = () => screen.getByRole('button', { name: 'Show more games' });
const search = () => screen.getByLabelText('Search games by opponent');

test('library actions include bot games when the imported game list is empty', async () => {
  const server = fakeServer();
  server.on('api/library/export.jdm', () => { throw new Error('No saved games to export.'); });
  server.on('api/import/status', () => ({ phase: 'idle' }));
  renderAt('/games');
  const download = await screen.findByRole('button', { name: 'Export JDM' });
  expect(screen.getByRole('button', { name: 'Export PGN' })).toBeEnabled();
  fireEvent.click(download);
  expect(await screen.findByRole('alert')).toHaveTextContent('No saved games to export.');
  fireEvent.click(screen.getByRole('link', { name: 'Import PGN or JDM' }));
  expect(await screen.findByRole('radio', { name: /PGN file or JDM/ })).toHaveAttribute('aria-checked', 'true');
});

test('a game against a bot saved before names were kept shows the name, not the id', async () => {
  const server = fakeServer();
  const bot = { id: 'b', type: 'studio', opponent: 'granny-rose', user_result: 1, date: '2026.10.02' };
  server.on('api/games', () => ({ ...page, games: [bot], total: 1, matched: 1 }));
  renderAt('/games');
  expect(await screen.findByRole('link', { name: /Replay game against Granny Rose/ })).toHaveAttribute('href', '/games/b');
});

test('?bot= shows only that bot, keeps it through the filters and returns there from a game', async () => {
  const server = fakeServer();
  const rose = { id: 'rose', type: 'studio', bot_id: 'granny-rose', opponent: 'granny-rose', user_result: 1, date: '2026.10.02' };
  server.on('api/games', body => body?.bot
    ? { ...page, games: body.result === 'loss' ? [] : [rose], matched: body.result === 'loss' ? 0 : 1, counts: { win: 1, draw: 0, loss: 0 } } : page);
  const { location } = renderAt('/games?bot=granny-rose');
  expect(await screen.findByRole('heading', { name: 'Your games with Granny Rose' })).toBeVisible();
  expect(await screen.findByText('1 won · 0 drawn · 0 lost')).toBeVisible();
  expect(cards()).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Compact library' })).toBeNull();
  expect(screen.queryByLabelText('Search games by opponent')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Losses' }));
  expect(await screen.findByText('No games match this search.')).toBeVisible();
  expect(location().search).toBe('?bot=granny-rose&result=loss');
  expect(screen.getByText('1 won · 0 drawn · 0 lost')).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'Show all games' }));
  expect(await screen.findByText('42 games in your collection')).toBeVisible();
  expect(cards()).toHaveLength(6);
});

test('a fully loaded library filters by bot without another request', async () => {
  const server = fakeServer();
  const played = ['granny-rose', 'alon'].map(id => ({ id, type: 'studio', bot_id: id, opponent: id, user_result: 1, date: '2026.10.02' }));
  server.on('api/games', () => ({ ...page, games: played, total: 2, matched: 2 }));
  renderAt('/games?bot=granny-rose');
  expect(await screen.findByText('1 won · 0 drawn · 0 lost')).toBeVisible();
  expect(cards()).toHaveLength(1);
  expect(server.calls.filter(c => c.path === 'api/games')).toHaveLength(1);
});

test('compact asks before rewriting, reports measured savings and does not follow the library filter', async () => {
  const server = fakeServer();
  server.on('api/games', () => page);
  server.on('api/library/compact', () => ({ beforeBytes: 8500, afterBytes: 2000, games: 42 }));
  renderAt('/games');
  fireEvent.click(await screen.findByRole('button', { name: 'Compact library' }));
  expect(screen.getByText('torre compact --restore')).toBeVisible();
  fireEvent.click(screen.getByText('Cancel'));
  expect(server.calls.some(c => c.path === 'api/library/compact')).toBe(false);
  fireEvent.click(screen.getByText('Compact library'));
  fireEvent.click(screen.getByText('Compact now'));
  expect(await screen.findByText(/Saved 6.5 kB across 42 games/)).toBeVisible();
  expect(server.calls.find(c => c.path === 'api/library/compact')?.body).toEqual({});
});

test('the first six games arrive once, then Show more requests only the next twelve', async () => {
  const server = fakeServer();
  const archiveCalls = () => server.calls.filter(c => c.path === 'api/games');
  server.on('api/games', body => {
    if (body?.offset == null) return page;
    const next = Array.from({ length: 12 }, (_, i) => ({ id: 6 + i, opponent: 'Later ' + i, date: '2026.01.01' }));
    return { ...page, games: next };
  });
  renderAt('/games');
  expect(await screen.findByText('42 games in your collection')).toBeVisible();
  expect(cards()).toHaveLength(6);
  expect(archiveCalls().map(c => c.body)).toEqual([{ limit: 6 }]);
  fireEvent.click(more());
  await waitFor(() => expect(cards()).toHaveLength(18));
  expect(archiveCalls()[1].body).toEqual({ offset: 6, limit: 12, q: '', result: 'all' });
});

test('opponent and result search sees beyond the first page and ignores late responses', async () => {
  const server = fakeServer();
  let release: (page: unknown) => void = () => {};
  server.on('api/games', body => {
    if (body?.offset == null) return page;
    if (body.q === 'slow') return new Promise(resolve => { release = resolve; });
    return { ...page, matched: 1, games: [{ id: 'found', opponent: 'Rook & Pawn', user_result: 0, date: '2026.01.01' }] };
  });
  renderAt('/games');
  await screen.findByText('42 games in your collection');
  fireEvent.change(search(), { target: { value: 'slow' } });
  await waitFor(() => expect(server.calls.some(c => c.body?.q === 'slow')).toBe(true));
  fireEvent.change(search(), { target: { value: 'Rook & Pawn' } });
  fireEvent.click(screen.getByRole('button', { name: 'Losses' }));
  expect(await screen.findByText('1 game in your collection')).toBeVisible();
  expect(cards()[0]).toHaveAttribute('href', '/games/found');
  expect(server.calls.some(c => c.body?.q === 'rook & pawn' && c.body?.result === 'loss')).toBe(true);
  await act(async () => { release(page); });
  expect(cards()[0]).toHaveAttribute('href', '/games/found');
  expect(document.querySelector('#game-count')).toHaveTextContent('42');
});

test('a failed page can be retried without discarding visible games', async () => {
  const server = fakeServer();
  let attempt = 0;
  server.on('api/games', body => {
    if (body?.offset == null) return page;
    if (attempt++ === 0) throw new Error('offline');
    return { ...page, matched: 7, games: [{ id: 9, opponent: 'Retried' }] };
  });
  renderAt('/games');
  await screen.findByText('42 games in your collection');
  fireEvent.click(more());
  const retry = await screen.findByRole('button', { name: 'Retry' });
  expect(cards()).toHaveLength(6);
  fireEvent.click(retry);
  await waitFor(() => expect(cards()).toHaveLength(7));
});

test('a changed archive revision reloads page one instead of mixing snapshots', async () => {
  const server = fakeServer();
  let changed = false;
  server.on('api/games', body => {
    if (body?.offset != null) changed = true;
    if (!changed) return page;
    return { ...page, revision: 'v2', games: [{ id: 'fresh', opponent: 'Fresh' }, ...games.slice(1)] };
  });
  renderAt('/games');
  await screen.findByText('42 games in your collection');
  fireEvent.click(more());
  await waitFor(() => expect(cards()[0]).toHaveAttribute('href', '/games/fresh'));
  expect(cards()).toHaveLength(6);
});

test('old complete responses keep local filtering and require no further calls', async () => {
  const server = fakeServer();
  server.on('api/games', () => ({ games: [...games, { id: 10, opponent: 'Classic', user_result: 0 }], engine: true }));
  renderAt('/games');
  await screen.findByText('7 games in your collection');
  fireEvent.click(screen.getByRole('button', { name: 'Losses' }));
  expect(cards()).toHaveLength(1);
  expect(cards()[0]).toHaveAttribute('href', '/games/10');
  expect(server.calls.filter(c => c.path === 'api/games')).toHaveLength(1);
});

test('profile totals and ratings cover the archive, not just the latest six', async () => {
  const server = fakeServer();
  server.on('api/games', () => page);
  renderAt('/profile');
  expect(await screen.findByText('42 games in your archive')).toBeVisible();
  expect(screen.getByText('Wins').parentElement).toHaveTextContent('Wins2150%');
  expect(screen.getByRole('link', { name: /Play rating\s*1,750/ })).toBeVisible();
});

test('an opponent link prefilters the archive and preserves the filter for replay', async () => {
  const server = fakeServer();
  server.on('api/games', () => ({ ...page, total: games.length }));
  const { location } = renderAt('/games?q=Recent+2');
  expect(await screen.findByDisplayValue('Recent 2')).toBeInTheDocument();
  expect(cards()).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Wins' }));
  expect(location().search).toBe('?q=Recent+2&result=win');
  fireEvent.click(cards()[0]);
  await waitFor(() => expect(location().state).toMatchObject({ returnTo: '/games?q=Recent+2&result=win', library: { card: 2, limit: 6 } }));
});
