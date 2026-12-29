import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { loadPlay, savePlay } from '../lib/storage';
import { boardAfter, fakeServer, playMove, renderAt, START } from '../test/harness';

function hostedGame() {
  const count = vi.fn();
  vi.stubGlobal('torreBotCounts', true);
  vi.stubGlobal('torreMeasure', count);
  const server = fakeServer();
  server.on('api/move', body => ({ uci: body?.move, san: String(body?.move).slice(2), result: null }));
  return { count, server, events: () => count.mock.calls.map(args => args[0]) };
}

test('desktop suggestion counts at Start, then the first human move and response even when playing Black', async () => {
  const { count, server, events } = hostedGame();
  server.on('api/engine', body => ({ best: (body?.moves as string[]).length ? 'g1f3' : 'e2e4' }));
  const { router } = renderAt('/play/bots');
  fireEvent.click(await screen.findByText('Try Toby Bright'));
  fireEvent.click(await screen.findByText('Black', { selector: 'button' }));
  expect(events()).toEqual([]);
  fireEvent.click(screen.getByText('Start game', { selector: 'button' }));
  await waitFor(() => expect(loadPlay()?.moves).toHaveLength(1));
  expect(count.mock.calls).toEqual([['started', 'bot-under500', 0], ['suggested', 'bot-under500', 0]]);
  await playMove('Black pawn on e7', 'Empty e5');
  await waitFor(() => expect(loadPlay()?.moves).toHaveLength(3));
  await act(async () => { await router.navigate('/play/bots'); });
  await act(async () => { await router.navigate('/play'); });
  expect(events()).toEqual(['started', 'suggested', 'first_move', 'first_reply']);
}, 15000);

test('phone coach counts requested help and undo once, excluding automatic reads, held moves and retries', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const { count, server, events } = hostedGame();
  server.on('api/coach/hint', () => ({ best: { uci: 'g1f3', san: 'Nf3', piece: 'knight', motifs: ['fork'] }, threat: null }));
  server.on('api/coach/check', () => ({ verdict: 'worse', loss: 420, line: ['e4', 'Qh4'], uci: ['e2e4', 'd8h4'],
    motifs: ['fork'], material: -3, best: { uci: 'd2d4', san: 'd4' } }));
  server.on('api/engine', () => ({ best: 'e7e5' }));
  renderAt('/play/bots');
  fireEvent.click(await screen.findByText('Practice with hints'));
  fireEvent.click(await screen.findByText('Start game', { selector: 'button' }));
  await screen.findByText(/Hi, I am Rooky/);
  expect(count.mock.calls).toEqual([['started', 'bot-coach', 0], ['suggested', 'bot-coach', 0]]);
  // On a phone the hint and the threat are in the action bar, beside Undo.
  const hint = screen.getByText('Hint', { selector: '.phone-actions button' });
  fireEvent.click(hint);
  expect(await screen.findByText('One of your pieces can attack two things at once.')).toBeInTheDocument();
  fireEvent.click(hint);
  expect(await screen.findByText('Move your knight.')).toBeInTheDocument();
  fireEvent.click(hint);
  expect(await screen.findByText('The move is knight to f3.')).toBeInTheDocument();
  expect(hint).toBeDisabled();
  fireEvent.click(screen.getByText('Threat?', { selector: '.phone-actions button' }));
  await playMove('White pawn on e2', 'Empty e4');
  const anyway = await screen.findByText('Play it anyway');
  expect(events()).toEqual(['started', 'suggested', 'hint']);
  fireEvent.click(anyway);
  await waitFor(() => expect(loadPlay()?.moves).toHaveLength(2));
  for (let i = 1; i <= 2; i++) {
    await waitFor(() => expect(screen.getByText('Undo', { selector: 'button' })).toBeEnabled());
    fireEvent.click(screen.getByText('Undo', { selector: 'button' }));
    await waitFor(() => expect(loadPlay()?.takebacks).toBe(i));
    if (i === 1) {
      await playMove('White pawn on e2', 'Empty e4');
      fireEvent.click(await screen.findByText('Play it anyway'));
      await waitFor(() => expect(loadPlay()?.moves).toHaveLength(2));
    }
  }
  expect(events()).toEqual(['started', 'suggested', 'hint', 'first_move', 'first_reply', 'undo']);
}, 15000);

test('an explicit Story boss start replaces the old game at its own level, leaving early never infers a loss', async () => {
  const { count } = hostedGame();
  savePlay({ initialFen: START, moves: [], playerColor: 'white', level: 1, result: null });
  renderAt('/story/boss/first-moves');
  fireEvent.click(await screen.findByText('Start the fight'));
  fireEvent.click(await screen.findByRole('button', { name: 'Leave game' }));
  await waitFor(() => expect(loadPlay()).toBeNull());
  expect(count.mock.calls).toEqual([['replaced', 'bot-other', 0], ['started', 'bot-practice', 0]]);
});

test.each([true, false])('finish, server recording (%s) and rematch are separate actions', async recorded => {
  const { server, events } = hostedGame();
  let finish!: () => void;
  server.on('api/played', () => new Promise(resolve => { finish = () => resolve({ recorded, improved: [] }); }));
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }],
    playerColor: 'white', level: 4, elo: 900, result: null });
  renderAt('/play');
  fireEvent.click(await screen.findByRole('button', { name: /Resign/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Yes, resign' }));
  const dialog = await screen.findByRole('dialog');
  expect(events()).toEqual(['finished']);
  await act(async () => { finish(); });
  fireEvent.click(within(dialog).getByText('Rematch'));
  await waitFor(() => expect(loadPlay()?.moves).toHaveLength(0));
  expect(events()).toEqual(['finished', ...(recorded ? ['saved'] : []), 'started', 'rematch']);
});

test('a reopened, rewarded result emits no new lifecycle counts', async () => {
  const { events } = hostedGame();
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }], playerColor: 'white', level: 4,
    result: '0-1', resigned: true, rewarded: true, gameId: 'already-saved' });
  renderAt('/play');
  await screen.findByText('Rematch', { selector: 'button' });
  expect(events()).toEqual([]);
});

test('rematching after checkmate starts a clean board without counting the old result again', async () => {
  const { server, events } = hostedGame();
  const line = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  server.on('api/position', body => {
    const moves = body?.moves as string[];
    return moves.length === line.length ? { ...boardAfter(moves), result: '0-1', termination: 'checkmate' } : boardAfter(moves);
  });
  server.on('api/played', () => ({ recorded: true, improved: [] }));
  savePlay({ initialFen: START, moves: line.map(uci => ({ uci, san: uci })), playerColor: 'white', level: 4, result: '0-1' });
  renderAt('/play');
  const dialog = await screen.findByRole('dialog');
  await waitFor(() => expect(events()).toEqual(['finished', 'saved']));
  await act(async () => { fireEvent.click(within(dialog).getByText('Rematch')); });
  expect(loadPlay()).toMatchObject({ moves: [], result: null });
  expect(events()).toEqual(['finished', 'saved', 'started', 'rematch']);
});
