import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createHash, webcrypto } from 'node:crypto';
import { fakeServer, renderAt } from '../test/harness';
import { rangeStart, type ImportStatus } from './ImportPage';
import * as jdm from '../lib/jdm';

const idle: ImportStatus = {
  phase: 'idle', source: null, username: null, done: 0, total: 0, label: null, error: null,
  games: [], failed: [], added: 0, duplicates: 0,
};
const games = [
  { id: '11', date: '2026.09.20', opponent: 'Rival', user_color: 'white' as const, user_result: 1, plies: 40, exists: false },
  { id: '12', date: '2026.09.19', opponent: 'Old friend', user_color: 'black' as const, user_result: 0, plies: 31, exists: true },
];

test('a range starts that many days back; all time has no start', () => {
  const today = new Date('2026-10-05T12:00:00Z');
  expect(rangeStart('month', today)).toBe('2026-09-04');
  expect(rangeStart('all', today)).toBeNull();
});

test('chess.com: fetch, preview with new games ticked, import, then offer analysis', async () => {
  const server = fakeServer();
  let status: ImportStatus = idle;
  server.on('api/import/status', () => status);
  server.on('api/setup', () => ({ onboarded: true, accounts: { chesscom: 'jhd3197', lichess: null } }));
  server.on('api/import/fetch', () => {
    status = { ...idle, phase: 'ready', source: 'chesscom', username: 'jhd3197', games,
      failed: [{ where: '#3', white: 'A', black: 'B', error: 'Neither player is you.' }] };
    return status;
  });
  server.on('api/import/commit', () => ({ ...status, phase: 'done', added: 1, addedIds: ['11'], duplicates: 0 }));
  renderAt('/import');

  const username = await screen.findByLabelText('Your Chess.com username');
  expect(screen.getByRole('radio', { name: /Chess.com/ }).querySelector('img')).toBeNull();
  expect(screen.getByRole('radio', { name: /Lichess/ }).querySelector('img')).toBeNull();
  expect(screen.getByRole('radio', { name: /PGN file/ }).querySelector('img')).toHaveAttribute('src', 'art/topics/import.webp');
  expect(await screen.findByDisplayValue('jhd3197')).toBe(username);
  fireEvent.click(screen.getByRole('button', { name: 'All time' }));
  fireEvent.click(screen.getByRole('button', { name: 'Find games' }));

  expect(await screen.findByRole('heading', { name: '2 games found' })).toBeInTheDocument();
  const fetch = server.calls.find(c => c.path === 'api/import/fetch');
  expect(fetch?.body).toEqual({ source: 'chesscom', username: 'jhd3197', since: null });
  expect(screen.getByRole('checkbox', { name: /Rival/ })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: /Old friend/ })).not.toBeChecked();
  expect(screen.getByText('In library')).toBeInTheDocument();
  expect(screen.getByText('1 game could not be read')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Import 1 game' }));
  expect(await screen.findByRole('heading', { name: '1 game added to your library' })).toBeInTheDocument();
  expect(document.querySelector('.import-done img')).toHaveAttribute('src', 'art/topics/games.webp');
  expect(screen.getByRole('link', { name: /Review game against Rival/ })).toHaveAttribute('href', '/games/11');
  expect(server.calls.find(c => c.path === 'api/import/commit')?.body).toEqual({ ids: ['11'] });
  expect(screen.getByRole('button', { name: 'Analyse new games' })).toBeEnabled();
  expect(screen.getByRole('link', { name: 'Open games' })).toHaveAttribute('href', '/games');
});

test('a duplicate-only import explains the count without awarding a reward', async () => {
  fakeServer().on('api/import/status', () => ({ ...idle, phase: 'done', duplicates: 2 }));
  renderAt('/import');
  expect(await screen.findByText('2 were already there.')).toBeVisible();
  expect(screen.getByRole('heading', { name: '0 games added to your library' })).toBeVisible();
  expect(document.querySelector('.import-done img')).toBeNull();
});

test('files: asks which player you are when no name is yours', async () => {
  const server = fakeServer();
  server.on('api/import/status', () => idle);
  server.on('api/import/files', body => body?.me
    ? { ...idle, phase: 'ready', source: 'file', games }
    : { ...idle, phase: 'choose', players: [{ name: 'Magnus', games: 3 }, { name: 'Hikaru', games: 1 }] });
  renderAt('/import');

  fireEvent.click(await screen.findByRole('radio', { name: /PGN file/ }));
  fireEvent.change(screen.getByLabelText('PGN game notation'), { target: { value: '[White "Magnus"]\n\n1. e4 *' } });
  fireEvent.click(screen.getByRole('button', { name: 'Read games' }));

  const players = await screen.findByRole('radiogroup', { name: 'Which player are you?' });
  fireEvent.click(within(players).getByRole('radio', { name: /Magnus/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByRole('heading', { name: '2 games found' })).toBeInTheDocument();
  const sent = server.calls.filter(c => c.path === 'api/import/files');
  expect(sent[1].body).toEqual({ files: [{ name: 'pasted.pgn', text: '[White "Magnus"]\n\n1. e4 *' }], me: 'Magnus' });
});

test('portable JDM and PGN share the preview, player selection and commit path', async () => {
  const server = fakeServer();
  // A completed import stays in Studio's status until the next one. A direct file
  // import from Games should open the picker even if a previous summary is cached.
  server.on('api/import/status', () => ({ ...idle, phase: 'done', source: 'chesscom', added: 2 }));
  server.on('api/import/files', body => body?.me
    ? { ...idle, phase: 'ready', source: 'file', games }
    : { ...idle, phase: 'choose', players: [{ name: 'Ana', games: 2 }] });
  server.on('api/import/commit', () => ({ ...idle, phase: 'done', added: 1 }));
  renderAt('/import?source=file');
  const picker = await screen.findByLabelText('choose files');
  expect(picker).toHaveAttribute('accept', expect.stringContaining('.jdm'));
  const binary = Uint8Array.of(74, 68, 88, 50, 0, 255, 128);
  const pgn = '[White "Ana"]\n\n1. e4 *';
  fireEvent.change(picker, { target: { files: [
    new File([binary], 'games.JDM'), new File([pgn], 'club.pgn'),
  ] } });
  expect(await screen.findByText('games.JDM')).toBeVisible();
  expect(server.calls.some(c => c.path === 'api/import/files')).toBe(false);
  fireEvent.click(screen.getByText('Read games'));
  fireEvent.click(await screen.findByRole('radio', { name: /Ana/ }));
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('2 games found');
  const files = [{ name: 'games.JDM', jdm: Buffer.from(binary).toString('base64') }, { name: 'club.pgn', text: pgn }];
  expect(server.calls.filter(c => c.path === 'api/import/files').map(c => c.body)).toEqual([{ files }, { files, me: 'Ana' }]);
  expect(server.calls.some(c => c.path === 'api/import/commit')).toBe(false);
  fireEvent.click(screen.getByText('Import 1 game'));
  expect(await screen.findByText('1 game added to your library')).toBeVisible();
  expect(server.calls.find(c => c.path === 'api/import/commit')?.body).toEqual({ ids: ['11'] });
});

test('oversized and invalid JDM files never skip the import preview', async () => {
  const server = fakeServer();
  server.on('api/import/status', () => idle);
  server.on('api/import/files', () => { throw new Error('Damaged archive'); });
  renderAt('/import?source=file');
  const picker = await screen.findByLabelText('choose files');
  const huge = new File(['JDX2'], 'too-large.jdm');
  Object.defineProperty(huge, 'size', { value: jdm.MAX_ARCHIVE + 1 });
  fireEvent.change(picker, { target: { files: [huge] } });
  expect(await screen.findByRole('alert')).toHaveTextContent('20 MB');
  expect(screen.getByText('Read games')).toBeDisabled();
  fireEvent.change(picker, { target: { files: [new File(['JDX2'], 'damaged.jdm')] } });
  await screen.findByText('damaged.jdm');
  fireEvent.click(screen.getByText('Read games'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Damaged archive');
  expect(screen.getByText('damaged.jdm')).toBeVisible();
  expect(server.calls.some(c => c.path === 'api/import/commit')).toBe(false);
});

test('indexed JDM requires a secure context and never falls back to uploading it', async () => {
  const server = fakeServer();
  server.on('api/import/status', () => idle);
  vi.stubGlobal('crypto', {});
  renderAt('/import?source=file');
  const picker = await screen.findByLabelText('choose files');
  for (const magic of ['JDP2', 'JDP5', 'JDI3']) {
    fireEvent.change(picker, { target: { files: [new File([magic], 'games.jdm')] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTPS');
    expect(screen.getByText('Read games')).toBeDisabled();
  }
  expect(server.calls.some(c => c.path === 'api/import/files')).toBe(false);
});

test('JDM stays local until a selected game is submitted as PGN', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const server = fakeServer();
  server.on('api/import/status', () => idle);
  server.on('api/import/files', () => ({ ...idle, phase: 'ready', source: 'file', games }));
  const get = vi.fn().mockResolvedValue(new TextEncoder().encode('[Event "Test"]\n\n1. e4 *'));
  const close = vi.fn();
  const opened = vi.spyOn(jdm, 'openJdm').mockResolvedValue({
    files: [{ name: 'First.pgn', count: 1, size: 128, sha256: '' }, { name: 'Second.pgn', count: 42, size: 1024, sha256: '' }], get, close,
  });
  try {
    renderAt('/import');
    fireEvent.click(await screen.findByRole('radio', { name: /PGN file/ }));
    const file = new File(['JDI3'], 'collection.jdm');
    fireEvent.change(screen.getByLabelText('choose files'), { target: { files: [file] } });
    fireEvent.change(await screen.findByRole('combobox', { name: 'PGN file' }), { target: { value: 'Second.pgn' } });
    const number = screen.getByRole('spinbutton', { name: 'Game number (1–42)' });
    fireEvent.change(number, { target: { value: '43' } });
    expect(screen.getByText('Add game to list')).toBeDisabled();
    fireEvent.change(number, { target: { value: '42' } });
    fireEvent.click(screen.getByText('Add game to list'));
    expect(await screen.findByText('Second.pgn #42.pgn')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('Second.pgn', 42);
    const legacy = Uint8Array.of(...new TextEncoder().encode('[Event "José"]\n[White "W'), 228,
      ...new TextEncoder().encode('lbers"]\n\n1. d4 *'));
    get.mockResolvedValueOnce(legacy);
    fireEvent.click(screen.getByText('Add game to list'));
    expect(await screen.findByText('Second.pgn #42 (2).pgn')).toBeInTheDocument();
    expect(server.calls.some(c => c.path === 'api/import/files')).toBe(false);
    fireEvent.click(screen.getByText('Read games'));
    await screen.findByRole('heading', { name: '2 games found' });
    expect(server.calls.find(c => c.path === 'api/import/files')?.body).toEqual({
      files: [
        { name: 'Second.pgn #42.pgn', text: '[Event "Test"]\n\n1. e4 *' },
        { name: 'Second.pgn #42 (2).pgn', text: '[Event "José"]\n[White "Wälbers"]\n\n1. d4 *' },
      ],
    });
    expect(close).toHaveBeenCalled();
  } finally {
    opened.mockRestore();
  }
});

test('an indexed archive can add a complete member or all games, verifying each digest', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const server = fakeServer();
  server.on('api/import/status', () => idle);
  server.on('api/import/files', () => ({ ...idle, phase: 'ready', games }));
  const pgn = '[Event "Test"]\n\n1. e4 *\n\n';
  const file = (name: string, count: number) => ({ name, count, size: count * pgn.length,
    sha256: createHash('sha256').update(pgn.repeat(count)).digest('hex') });
  const get = vi.fn().mockResolvedValue(new TextEncoder().encode(pgn));
  const opened = vi.spyOn(jdm, 'openJdm').mockResolvedValue({
    files: [file('One.pgn', 1), file('Two.pgn', 2)], get, close: vi.fn(),
  });
  try {
    renderAt('/import?source=file');
    fireEvent.change(await screen.findByLabelText('choose files'), { target: { files: [new File(['JDI3'], 'games.jdm')] } });
    fireEvent.click(await screen.findByText('Add selected PGN'));
    await screen.findByText('One.pgn');
    expect(get).toHaveBeenCalledTimes(1);
    get.mockResolvedValueOnce(new TextEncoder().encode(pgn.replace('e4', 'd4')));
    fireEvent.click(screen.getByText('Add whole archive'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not read');
    expect(screen.queryByText('Two.pgn')).toBeNull();
    fireEvent.click(screen.getByText('Add whole archive'));
    await screen.findByText('Two.pgn');
    fireEvent.click(screen.getByText('Read games'));
    await screen.findByText('2 games found');
    expect(server.calls.find(c => c.path === 'api/import/files')?.body).toEqual({ files: [
      { name: 'One.pgn', text: pgn }, { name: 'Two.pgn', text: pgn.repeat(2) },
    ] });
  } finally { opened.mockRestore(); }
});

test('a fetch in progress shows the month being read and can be cancelled', async () => {
  const server = fakeServer();
  let status: ImportStatus = { ...idle, phase: 'fetching', source: 'lichess', username: 'someone', done: 0, total: 0 };
  server.on('api/import/status', () => status);
  server.on('api/import/cancel', () => { status = idle; return status; });
  renderAt('/import');
  expect(await screen.findByRole('heading', { name: "Finding someone's games on Lichess" })).toBeInTheDocument();
  expect(screen.getByText('0 games so far')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(await screen.findByRole('radio', { name: /Lichess/ })).toHaveAttribute('aria-checked', 'true');
});

test('an unknown account shows the server message', async () => {
  const server = fakeServer();
  server.on('api/import/status', () => idle);
  server.on('api/import/fetch', () => { throw new Error('There is no chess.com player with that username.'); });
  renderAt('/import');
  fireEvent.change(await screen.findByLabelText('Your Chess.com username'), { target: { value: 'nobody' } });
  fireEvent.click(screen.getByRole('button', { name: 'Find games' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('There is no chess.com player with that username.');
});

test('a pasted game link opens that game’s review, asking which player you were when it must', async () => {
  const server = fakeServer();
  server.on('api/import/status', () => idle);
  server.on('api/setup', () => ({ onboarded: true, accounts: { chesscom: null, lichess: null } }));
  server.on('api/import/link', body => (body?.me ? { id: 'li-abcdEFGH', added: true } : { choose: ['Ana', 'Bea'] }));
  server.on('api/games/li-abcdEFGH', () => new Promise(() => {}));
  const { location } = renderAt('/import');
  fireEvent.change(await screen.findByLabelText('Review one game from its link'), { target: { value: 'https://lichess.org/abcdEFGH' } });
  fireEvent.click(screen.getByRole('button', { name: 'Open the review' }));
  const sides = await screen.findByRole('group', { name: 'Which player were you?' });
  fireEvent.click(within(sides).getByRole('button', { name: 'Bea' }));
  await waitFor(() => expect(location().pathname).toBe('/games/li-abcdEFGH'));
  expect(server.calls.filter(c => c.path === 'api/import/link').map(c => c.body)).toEqual([
    { url: 'https://lichess.org/abcdEFGH' }, { url: 'https://lichess.org/abcdEFGH', me: 'Bea' }]);
});

test('a link the server cannot use says why', async () => {
  const server = fakeServer();
  server.on('api/import/status', () => idle);
  server.on('api/setup', () => ({ onboarded: true, accounts: {} }));
  server.on('api/import/link', () => { throw new Error('That game was not found. It may be private, or the link may be wrong.'); });
  renderAt('/import');
  fireEvent.change(await screen.findByLabelText('Review one game from its link'), { target: { value: 'https://lichess.org/zzzzZZZZ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Open the review' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('That game was not found.');
});
