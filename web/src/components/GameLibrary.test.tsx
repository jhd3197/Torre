import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, renderAt, START, type FakeServer } from '../test/harness';
import type { GameSummary } from '../types';

afterEach(() => { vi.useRealTimers(); });

const saved = (index: number, extra: Partial<GameSummary> = {}) => ({
  id: String(index), opponent: `Rival ${index}`, user_color: 'white', user_result: 1, date: '2026.10.01',
  diary: { final: START, last: 'e2e4', end: 'checkmate', moves: 24, accuracy: 80, turn: null }, ...extra,
} as unknown as GameSummary);
/** An archive of 42 games, newest first, that answers for any part of itself. */
const ARCHIVE = Array.from({ length: 42 }, (_, i) => saved(i));
const overview = { counts: { win: 21, draw: 11, loss: 10 }, form: [], rated: [] };
const part = (games: GameSummary[], body?: Record<string, unknown>) => ({
  engine: true, revision: 'v1', overview, total: 42, matched: games.length,
  games: games.slice(Number(body?.offset ?? 0), Number(body?.offset ?? 0) + Number(body?.limit ?? 6)),
});
const show = (path = '/games', handler: Parameters<FakeServer['on']>[1] = body => part(ARCHIVE, body)) => {
  const server = fakeServer();
  server.on('api/games', handler);
  return { server, asked: () => server.calls.filter(call => call.path === 'api/games' && call.body?.diary).map(call => call.body), ...renderAt(path) };
};
const entries = () => Array.from(document.querySelectorAll('.diary-entry'), entry => entry.id.replace('archive-', ''));

test('before the first game the diary asks for one, or for games from somewhere else', async () => {
  fakeServer();
  renderAt('/games');
  expect(await screen.findByRole('heading', { name: 'You haven’t played yet' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Play a game' })).toHaveAttribute('href', '/play/bots');
  expect(screen.getAllByRole('link').map(link => link.getAttribute('href')).filter(href => href?.startsWith('/import')))
    .toEqual(['/import?source=chesscom', '/import?source=lichess', '/import?source=file']);
});

test('the newest game leads: how it went, what decided it, a review and a rematch', async () => {
  // A date of another year says the year as well.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T12:00:00') });
  const turn = { by: 'them', move: 'Bxe4', number: 27, cost: 'n' };
  show('/games', () => part([
    saved(1, { opponent: 'Granny Rose', bot_id: 'granny-rose', diary: { ...saved(1).diary, turn } } as Partial<GameSummary>),
    saved(2, { user_result: 0, date: '2026.09.30', diary: { ...saved(2).diary, end: 'resigned', moves: 31 } } as Partial<GameSummary>),
  ]));
  const lead = within(await screen.findByRole('article'));
  expect(lead.getByText('Won')).toHaveAttribute('data-result', 'win');
  expect(lead.getByText('against Granny Rose')).toBeInTheDocument();
  expect(lead.getByText('Their Bxe4 on move 27 lost a knight.')).toBeInTheDocument();
  expect(lead.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/games/1');
  expect(lead.getByRole('link', { name: 'Play again' })).toHaveAttribute('href', expect.stringMatching(/bot=granny-rose$/));
  // The older one is a single link, under its own day.
  expect(screen.getByRole('link', { name: /Lost.*against Rival 2.*You resigned on move 31/ })).toHaveAttribute('href', '/games/2');
  expect(screen.getAllByRole('heading', { level: 2 }).map(day => day.textContent)).toEqual(['Thursday, October 1', 'Wednesday, September 30']);
});

test('the pages turn, and only the games of the next one are read', async () => {
  const { asked, location } = show();
  await waitFor(() => expect(entries()).toHaveLength(7));
  fireEvent.click(screen.getByRole('button', { name: 'Older games' }));
  await waitFor(() => expect(entries()).toEqual(['7', '8', '9', '10', '11', '12', '13', '14']));
  expect(asked().map(body => [body?.offset, body?.limit])).toEqual([[0, 7], [7, 8]]);
  expect(location().search).toBe('?page=1');
  fireEvent.click(screen.getByRole('button', { name: 'Newer games' }));
  await waitFor(() => expect(entries()[0]).toBe('0'));
  expect(asked()).toHaveLength(2);
});

test('the tabs and the search ask the whole archive, stay in the address, and a late answer changes nothing', async () => {
  let release: (page: unknown) => void = () => {};
  const { location } = show('/games', body => body?.q === 'slow' ? new Promise(resolve => { release = resolve; })
    : body?.q ? part([saved(39, { opponent: 'Rook & Pawn', user_result: 0 })], body) : part(ARCHIVE, body));
  await waitFor(() => expect(entries()).toHaveLength(7));
  const search = screen.getByLabelText('Search games by opponent');
  fireEvent.change(search, { target: { value: 'slow' } });
  await waitFor(() => expect(release).toHaveLength(1));
  fireEvent.change(search, { target: { value: 'Rook & Pawn' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lost 10' }));
  await waitFor(() => expect(entries()).toEqual(['39']));
  expect(location().search).toBe('?q=Rook+%26+Pawn&result=loss');
  await act(async () => { release(part(ARCHIVE)); });
  expect(entries()).toEqual(['39']);
  // The review knows the way back to this very search.
  fireEvent.click(document.querySelector('.diary-actions a')!);
  await waitFor(() => expect(location().state).toMatchObject({ returnTo: '/games?q=Rook+%26+Pawn&result=loss', library: { card: '39' } }));
});

test('a search without a result says so and shows everything again', async () => {
  show('/games?q=nobody', body => body?.q ? part([], body) : part(ARCHIVE, body));
  expect(await screen.findByText('No games match this search.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Show all games' }));
  await waitFor(() => expect(entries()).toHaveLength(7));
});

test('a page that did not load keeps the games before it and tries again', async () => {
  let broken = true;
  show('/games', body => { if (body?.offset && broken) throw new Error('offline'); return part(ARCHIVE, body); });
  await waitFor(() => expect(entries()).toHaveLength(7));
  fireEvent.click(screen.getByRole('button', { name: 'Older games' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Your game library could not be loaded.');
  expect(entries()).toHaveLength(7);
  broken = false;
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(entries()[0]).toBe('7'));
});

test('games added in between are read from the newest again, never mixed', async () => {
  let added = false;
  const { asked } = show('/games', body => {
    if (body?.offset) added = true;
    return added ? { ...part([saved(99), ...ARCHIVE], body), revision: 'v2' } : part(ARCHIVE, body);
  });
  await waitFor(() => expect(entries()).toHaveLength(7));
  fireEvent.click(screen.getByRole('button', { name: 'Older games' }));
  await waitFor(() => expect(entries()[0]).toBe('6'));
  expect(asked().at(-1)).toMatchObject({ offset: 0, limit: 15 });
});

test('?bot= shows the games against one bot, with that record, until it is taken off', async () => {
  const rose = saved(5, { opponent: 'granny-rose', bot_id: 'granny-rose' });
  const { location } = show('/games?bot=granny-rose', body => body?.bot
    ? { ...part(body.result === 'loss' ? [] : [rose], body), counts: { win: 1, draw: 0, loss: 0 } } : part(ARCHIVE, body));
  await waitFor(() => expect(entries()).toEqual(['5']));
  expect(screen.getByRole('region', { name: 'Your games with Granny Rose' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Won 1' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Lost/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Only games against Granny Rose. Show all games' }));
  await waitFor(() => expect(entries()).toHaveLength(7));
  expect(location().search).toBe('');
});

test('export and compact wait behind More, and compact asks first', async () => {
  const { server } = show();
  server.on('api/library/compact', () => ({ beforeBytes: 8500, afterBytes: 2000, games: 42 }));
  server.on('api/library/export.jdm', () => { throw new Error('No saved games to export.'); });
  expect(await screen.findByRole('link', { name: 'Bring in games' })).toHaveAttribute('href', '/import');
  const more = async (name: string) => { fireEvent.click(screen.getByRole('button', { name: 'More' })); fireEvent.click(await screen.findByRole('menuitem', { name })); };
  await more('Export JDM');
  expect(await screen.findByText('No saved games to export.')).toBeInTheDocument();
  await more('Compact library');
  expect(screen.getByText('torre compact --restore')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(server.calls.some(call => call.path === 'api/library/compact')).toBe(false);
  await more('Compact library');
  fireEvent.click(screen.getByRole('button', { name: 'Compact now' }));
  expect(await screen.findByText(/Saved 6.5 kB across 42 games/)).toBeInTheDocument();
});
