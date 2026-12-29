import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { playView } from '../components/immersive/views';
import { PHONE_QUERY } from '../hooks/usePhone';
import { loadPlay, savePlay } from '../lib/storage';
import { fakeServer, renderAt, START } from '../test/harness';

beforeEach(() => {
  playView.set('classic');
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => { vi.restoreAllMocks(); });

test('a travel companion only starts a coached practice game when requested', async () => {
  const server = fakeServer();
  server.on('api/coach/hint', () => ({ best: null, threat: null }));
  const { location } = renderAt('/play/bots/engines');
  fireEvent.click((await screen.findByText('Stockfish 18', { selector: '.bot-card strong' })).closest('button')!);
  fireEvent.change(screen.getByLabelText('Table companion'), { target: { value: 'Luisito' } });
  const coach = screen.getByLabelText('Practice with Rooky · no stars');
  expect(coach).not.toBeChecked();
  fireEvent.click(coach);
  fireEvent.click(screen.getByText(/Start game/, { selector: 'button' }));
  await waitFor(() => expect(location().pathname).toBe('/play'));
  expect(loadPlay()).toMatchObject({ botName: 'Luisito', level: 1, coached: true, practice: true });
  expect(loadPlay()?.botId).toBeUndefined();
});

test('Rooky coaches the player while Luisito stays opposite on the phone', async () => {
  const listeners = new Set<() => void>();
  const width = {
    matches: true,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  vi.stubGlobal('matchMedia', (query: string) => query === PHONE_QUERY ? width : { matches: false, addEventListener() {}, removeEventListener() {} });
  const server = fakeServer();
  const hint = vi.fn(() => ({ best: { uci: 'e2e4', san: 'e4', piece: 'pawn', motifs: [] }, threat: null }));
  server.on('api/coach/hint', hint);
  savePlay({ initialFen: START, playerColor: 'white', level: 1, botName: 'Luisito', practice: true, coached: true, moves: [], result: null });
  playView.set('immersive');
  renderAt('/play');
  await screen.findByRole('combobox', { name: 'Board view' });
  expect(document.querySelector('.play-table .seat')).toHaveAccessibleName(/Luisito/);
  expect(document.querySelectorAll('.play-coach[data-helper] .mascot')).toHaveLength(1);
  expect(document.querySelector('.seat-rook, .coach-rook')).toBeNull();
  const ask = screen.getByRole('button', { name: 'Any threats?' });
  await waitFor(() => expect(ask).toBeEnabled());
  fireEvent.click(ask);
  expect(screen.getByText('No immediate threat from Luisito.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
  fireEvent.click(screen.getByRole('button', { name: 'Which piece?' }));
  const board = document.querySelector('#board');
  for (const value of ['classic', 'journey', 'immersive']) {
    fireEvent.change(screen.getByRole('combobox', { name: 'Board view' }), { target: { value } });
    expect(document.querySelector('#board')).toBe(board);
    // In the plain view the phone's action bar asks; at a table Rooky's own buttons do.
    expect(screen.getByRole('button', { name: value === 'classic' ? 'Hint' : 'Show the move' })).toBeEnabled();
    if (value === 'journey') {
      expect(document.querySelector('.journey-table .seat')).toHaveAccessibleName(/Luisito/);
      expect(document.querySelector('.phone-head, .phone-moves, .player-avatar, .phone-dock, .play-table')).toBeNull();
      expect(document.querySelectorAll('.play-coach[data-helper] .mascot')).toHaveLength(1);
      expect(document.querySelector('#table-history')).toBeEnabled();
      expect(document.querySelector('#table-menu')).toBeEnabled();
      const first = () => document.querySelector('.journey-players > div');
      expect(first()).toHaveTextContent('Luisito');
      expect(document.querySelectorAll('.journey-players small')).toHaveLength(1);
      expect(first()?.querySelector('small')).toHaveTextContent('Level 1');
      fireEvent.click(document.querySelector('#flip')!);
      expect(first()).toHaveAttribute('data-color', 'white');
      expect(document.querySelectorAll('.seat img')).toHaveLength(1);
      expect(document.querySelector('.player-avatar')).toBeNull();
      fireEvent.click(document.querySelector('#flip')!);
    }
  }
  fireEvent.click(screen.getByRole('button', { name: 'Show the move' }));
  for (const phone of [false, true]) {
    act(() => {
      width.matches = phone;
      listeners.forEach(fn => fn());
    });
    expect(!!document.querySelector('.play-view-compact')).toBe(phone);
    expect(screen.getByText('The move is pawn to e4.')).toBeVisible();
  }
  expect(hint).toHaveBeenCalledOnce();
  expect(loadPlay()?.moves).toHaveLength(0);
});

test('Rooky keeps the current hint and appears once as the animated opponent', async () => {
  const server = fakeServer();
  const hint = vi.fn(() => ({ best: { uci: 'g1f3', san: 'Nf3', piece: 'knight', motifs: [] }, threat: null }));
  server.on('api/coach/hint', hint);
  savePlay({ initialFen: START, playerColor: 'white', level: 1, botId: 'coach-rooky', coached: true, moves: [], result: null });
  renderAt('/play');
  await screen.findByText(/Hi, I am Rooky/);
  fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
  for (const name of ['Journey', 'Immersive', 'Classic']) {
    fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByRole('button', { name: 'Which piece?' })).toBeEnabled();
    expect(document.querySelectorAll('.cursor-rook')).toHaveLength(1);
    expect(document.querySelector(name === 'Classic' ? '.moves-empty .cursor-rook' : '.seat-rook .cursor-rook')).toBeInTheDocument();
  }
  expect(hint).toHaveBeenCalledOnce();
});

test('switching the view keeps the selected square, engine request, Rooky and review cursor', async () => {
  const server = fakeServer();
  let reply!: () => void;
  const engine = vi.fn(() => new Promise(resolve => { reply = () => resolve({ best: 'e7e5' }); }));
  server.on('api/move', body => ({ uci: body?.move, san: body?.move === 'e2e4' ? 'e4' : 'e5', result: null }));
  server.on('api/engine', engine);
  savePlay({ initialFen: START, playerColor: 'white', level: 1, botName: 'Lucía', moves: [], result: null });
  renderAt('/play');
  const pawn = await screen.findByRole('button', { name: 'White pawn on e2' });
  const view = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const rook = document.querySelector('.cursor-rook');
  expect(rook).toBeInTheDocument();
  await waitFor(() => {
    if (pawn.getAttribute('aria-pressed') !== 'true') fireEvent.click(pawn);
    expect(pawn).toHaveAttribute('aria-pressed', 'true');
  });
  view('Journey');
  expect(document.querySelector('.analysis-panel .play-scene')).toBeInTheDocument();
  view('Immersive');
  expect(document.querySelector('.play-table [data-square="e2"]')).toBe(pawn);
  expect(pawn).toHaveAttribute('aria-pressed', 'true');
  expect(document.querySelector('.cursor-rook')).toBe(rook);
  fireEvent.click(screen.getByRole('button', { name: 'Empty e4' }));
  await waitFor(() => expect(engine).toHaveBeenCalledOnce());
  view('Classic');
  view('Journey');
  view('Immersive');
  await act(async () => reply());
  await waitFor(() => expect(loadPlay()?.moves.map(m => m.uci)).toEqual(['e2e4', 'e7e5']));
  expect(engine).toHaveBeenCalledOnce();
  expect(document.querySelector('.coach-rook')).toBeInTheDocument();
  expect(document.querySelector('#previous')).toBeNull();
  fireEvent.click(document.querySelector('#table-history')!);
  fireEvent.click(document.querySelector('#previous')!);
  await screen.findByRole('button', { name: 'Black pawn on e7' });
  expect(document.querySelector('.play-table, .table-bar, .play-views')).toBeNull();
  expect(playView.get()).toBe('immersive');
  fireEvent.click(document.querySelector('#live-return')!);
  await screen.findByRole('button', { name: 'Black pawn on e5' });
  expect(document.querySelector('.play-table [data-square="e2"]')).toBe(pawn);
  expect(engine).toHaveBeenCalledOnce();
  expect(loadPlay()?.moves).toHaveLength(2);
});

test('phone selector retains the chosen bot’s portrait when switching to the table', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  fakeServer();
  savePlay({ initialFen: START, playerColor: 'white', level: 1, botId: 'the-archivist', elo: 1920, moves: [], result: null });
  renderAt('/play');
  const picker = await screen.findByRole('combobox', { name: 'Board view' });
  const board = document.querySelector('#board');
  fireEvent.change(picker, { target: { value: 'journey' } });
  const avatar = document.querySelector('.journey-mini .seat img');
  expect(avatar).toHaveAttribute('alt', 'The Archivist');
  // Journey replaces the Classic phone header with the shared table controls.
  expect(document.querySelectorAll('.seat img, .player-avatar img')).toHaveLength(1);
  fireEvent.change(screen.getByRole('combobox', { name: 'Board view' }), { target: { value: 'immersive' } });
  expect(document.querySelector('.play-table .seat img')).toHaveAttribute('src', avatar!.getAttribute('src'));
  expect(document.querySelector('.play-table #board')).toBe(board);
  expect(loadPlay()?.botId).toBe('the-archivist');
});
