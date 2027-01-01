import { fireEvent, screen, waitFor } from '@testing-library/react';
import { fakeServer, renderAt, START, playMove } from '../test/harness';
import { resetAiStatus } from '../lib/ai';
import { SCORING_VERSION } from '../lib/grades';
import type { GameDetail } from '../types';

const SLOW = { timeout: 10000 };
// The walkthrough replays the game before the first stop, which is slow under a full-suite load.
vi.setConfig({ testTimeout: 20000 });

const WALK = {
  id: 1, initialFen: START, user_color: 'white', opponent: 'Duke-BOT', date: '2026.09.05', progress: null,
  moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }, { uci: 'd2d4', san: 'd4' }, { uci: 'e5d4', san: 'exd4' }],
  mistakes: [{ ply: 3, move_number: 2, class: 'mistake', played: 'd2d4', played_san: 'd4', fen: 'x', best: 'g1f3', best_san: 'Nf3' }],
};

const move = (from: string, to: string) => playMove(from, to);
/** The first press circles the piece, the second plays the move. */
const reveal = async () => {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Hint' })).toBeEnabled(), SLOW);
  fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Show the solution' }));
};

test('the walkthrough replays to an error and accepts a better move', async () => {
  const server = fakeServer();
  server.on('api/trainer/mistakes/1', () => WALK);
  server.on('api/games/1/coach', () => ({ slips: [{ ply: 3, line: 'This move left a piece with no defender.',
    idea: 'Before every move, check what your opponent can take for free.' }] }));
  server.on('api/judge', () => ({ verdict: 'good', loss: 0, cp: 40, expected_cp: 40, line: ['Nf3', 'Nc6'], uci: ['g1f3', 'b8c6'] }));
  server.on('api/trainer/mistakes/result', body => ({ best: body?.found, total: body?.total, runs: 1 }));
  renderAt('/train/mistakes/1');
  expect(await screen.findByText(/Find a better move/, undefined, SLOW)).toHaveTextContent('You played d4. This move left a piece with no defender. Find a better move.');
  // The grade shows as it does in the review: its coin, its word and the move.
  expect(document.querySelector('.grade-tag')).toHaveTextContent('MistakeMove 2');
  expect(document.querySelector('.grade-tag img')).toHaveAttribute('src', expect.stringContaining('mistake'));
  await move('White knight on g1', 'Empty f3');
  expect(await screen.findByText(/is the best move/, undefined, SLOW)).toHaveTextContent('Nf3 is the best move. Before every move, check what your opponent can take for free.');
  expect(server.calls.find(c => c.path === 'api/judge')?.body).toMatchObject({ moves: ['e2e4', 'e7e5'], move: 'g1f3', expected: 'g1f3' });
  fireEvent.click(screen.getByRole('button', { name: 'In the game d4' }));
  expect(await screen.findByRole('button', { name: 'White pawn on d4' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reply Nc6' }));
  expect(await screen.findByRole('button', { name: 'Black knight on c6' })).toBeInTheDocument();
  expect(server.calls.some(c => c.path === 'api/engine')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: /See how it went/ }));
  expect(await screen.findByText('You found 1 of 1.')).toBeInTheDocument();
  await waitFor(() => expect(server.calls.find(c => c.path === 'api/trainer/mistakes/result')?.body).toEqual({ gameId: 1, found: 1, total: 1 }));
  // A first run has no best to beat.
  expect(screen.queryByText(/Your best/)).toBeNull();
  for (const way of screen.getAllByRole('link', { name: 'Back to the game' })) expect(way).toHaveAttribute('href', '/games/1');
});

test('a free piece you walked past has its own rule, not the one that guards your pieces', async () => {
  const server = fakeServer();
  server.on('api/trainer/mistakes/1', () => WALK);
  server.on('api/games/1/coach', () => ({ slips: [{ ply: 3, line: 'There was a free piece to take here.',
    idea: 'Before every move, check what your opponent can take for free.', seek: { rule: 'Look for checks, captures and threats.', clue: 'Something is free to take.' } }] }));
  server.on('api/judge', () => ({ verdict: 'good', loss: 0, line: ['Nf3', 'Nc6'], uci: ['g1f3', 'b8c6'] }));
  renderAt('/train/mistakes/1');
  await screen.findByText(/Find a better move/, undefined, SLOW);
  await move('White knight on g1', 'Empty f3');
  expect(await screen.findByText(/is the best move/, undefined, SLOW)).toHaveTextContent('Nf3 is the best move. Look for checks, captures and threats.');
});

test('a move that fails shows what answers it, and can be tried again', async () => {
  const server = fakeServer();
  server.on('api/trainer/mistakes/1', () => ({ ...WALK, mistakes: [{ ...WALK.mistakes[0], best: 'b1c3', best_san: 'Nc3' }] }));
  server.on('api/judge', () => ({ verdict: 'worse', loss: 320, line: ['Nf3', 'Nf6'], uci: ['g1f3', 'g8f6'], motifs: ['hangingPiece'], material: -3 }));
  renderAt('/train/mistakes/1');
  await screen.findByText(/Find a better move/, undefined, SLOW);
  await move('White knight on g1', 'Empty f3');
  expect(await screen.findByText(/doesn’t fix it/)).toHaveTextContent('Nf3 doesn’t fix it. That leaves a piece Black can take for free.');
  expect(await screen.findByRole('button', { name: 'Black knight on f6' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
  expect(await screen.findByText(/Find a better move/)).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'White knight on g1' })).toBeInTheDocument();
});

test('the best move is accepted before the engine has answered', async () => {
  const server = fakeServer();
  let answer = (_: object) => {};
  server.on('api/trainer/mistakes/1', () => WALK);
  server.on('api/judge', () => new Promise(resolve => { answer = resolve; }));
  renderAt('/train/mistakes/1');
  await screen.findByText(/Find a better move/, undefined, SLOW);
  await move('White knight on g1', 'Empty f3');
  expect(await screen.findByText(/is the best move/)).toHaveTextContent('Nf3');
  expect(screen.getByRole('button', { name: /See how it went/ })).toBeEnabled();
  // What the opponent answers joins the moves to look back at when it is known.
  expect(screen.queryByRole('button', { name: /^Reply/ })).toBeNull();
  answer({ verdict: 'good', loss: 0, line: ['Nf3', 'Nc6'], uci: ['g1f3', 'b8c6'] });
  expect(await screen.findByRole('button', { name: 'Reply Nc6' })).toBeInTheDocument();
});

test('another move is on the board while it is checked, and goes back when that fails', async () => {
  const server = fakeServer();
  let fail = (_: Error) => {};
  server.on('api/trainer/mistakes/1', () => ({ ...WALK, mistakes: [{ ...WALK.mistakes[0], best: 'b1c3', best_san: 'Nc3' }] }));
  server.on('api/judge', () => new Promise((_, reject) => { fail = reject; }));
  renderAt('/train/mistakes/1');
  await screen.findByText(/Find a better move/, undefined, SLOW);
  await move('White knight on g1', 'Empty f3');
  expect(await screen.findByText('Checking your move…')).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'White knight on f3' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Hint' })).toBeDisabled();
  fail(new Error('The engine stopped.'));
  expect(await screen.findByText('The engine stopped.')).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'White knight on g1' })).toBeInTheDocument();
  expect(await screen.findByText(/Find a better move/)).toBeInTheDocument();
});

test('the inaccuracies are a second round, offered at the end', async () => {
  const server = fakeServer();
  const small = { ...WALK.mistakes[0], ply: 1, move_number: 1, class: 'inaccuracy', played: 'e2e4', played_san: 'e4' };
  server.on('api/trainer/mistakes/1', () => WALK);
  server.on('api/trainer/mistakes/1?inaccuracies=1', () => ({ ...WALK, mistakes: [small, ...WALK.mistakes] }));
  server.on('api/trainer/mistakes/result', body => ({ best: body?.found, total: body?.total, runs: 1 }));
  renderAt('/train/mistakes/1');
  await screen.findByText(/Find a better move/, undefined, SLOW);
  expect(screen.queryByText(/inaccurac/)).toBeNull();
  await reveal();
  fireEvent.click(screen.getByRole('button', { name: /See how it went/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Look at 1 inaccuracy too' }));
  expect(await screen.findByText(/Find a better move/, undefined, SLOW)).toHaveTextContent('You played e4.');
  expect(document.querySelector('.grade-tag')).toHaveTextContent('InaccuracyMove 1');
});

test('the coach names the mistake the way the page writes moves', async () => {
  resetAiStatus();
  const server = fakeServer();
  server.on('api/trainer/mistakes/1', () => ({ ...WALK, mistakes: [{ ...WALK.mistakes[0], played: 'd1b3', played_san: 'Qb3' }] }));
  server.on('api/ai/status?feature=explain', () => ({ available: true }));
  server.on('api/explain', body => (body as { cachedOnly?: boolean }).cachedOnly ? { answer: null } : { answer: { text: 'Qb3 leaves a knight on e4.' } });
  renderAt('/train/mistakes/1');
  await screen.findByText(/Find a better move/, undefined, SLOW);
  await reveal();
  fireEvent.click(await screen.findByRole('button', { name: 'Why was Qb3 a mistake?' }, SLOW));
  expect(await screen.findByText('Qb3 leaves a knight on e4.', {}, SLOW)).toBeInTheDocument();
  // The page may look for a saved answer again at any time. The question itself goes out once.
  expect(server.calls.filter(c => c.path === 'api/explain' && !(c.body as { cachedOnly?: boolean }).cachedOnly).map(c => c.body)).toEqual([{ fen: 'x', move: 'Qb3' }]);
  resetAiStatus();
});

test('Why? opens the explanation without a second tap, in Rooky’s bubble', async () => {
  resetAiStatus();
  const server = fakeServer();
  server.on('api/trainer/mistakes/1', () => WALK);
  server.on('api/ai/status?feature=explain', () => ({ available: true }));
  server.on('api/explain', body => (body as { cachedOnly?: boolean }).cachedOnly ? { answer: null } : { answer: { text: 'Your pawn on d4 can be taken.' } });
  renderAt('/train/mistakes/1');
  await screen.findByText(/Find a better move/, undefined, SLOW);
  await reveal();
  expect(screen.queryByText('Your pawn on d4 can be taken.')).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: 'Why?' }, SLOW));
  const said = await screen.findByText('Your pawn on d4 can be taken.', {}, SLOW);
  expect(said.closest('.coach-bubble')).toHaveTextContent('MistakeMove 2');
  // Asked once, and hiding it keeps the answer.
  expect(server.calls.filter(c => c.path === 'api/explain' && !c.body?.cachedOnly)).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
  expect(screen.getByRole('button', { name: 'Why?' })).toBeInTheDocument();
  resetAiStatus();
});

test('repeating the game move is a miss; the answer waits until it is asked for', async () => {
  const server = fakeServer();
  server.on('api/trainer/mistakes/1', () => WALK);
  server.on('api/trainer/mistakes/result', body => ({ best: body?.found, total: body?.total, runs: 1 }));
  renderAt('/train/mistakes/1');
  await screen.findByText(/Find a better move/, undefined, SLOW);
  await move('White pawn on d2', 'Empty d4');
  expect(await screen.findByText(/is the move you played/)).toBeInTheDocument();
  expect(screen.queryByText(/Nf3/)).toBeNull();
  expect(server.calls.some(c => c.path === 'api/judge')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
  expect(await screen.findByText(/Find a better move/)).toBeInTheDocument();
  await reveal();
  expect(await screen.findByText(/is the best move/)).toHaveTextContent('Nf3');
  fireEvent.click(await screen.findByRole('button', { name: /See how it went/ }));
  expect(await screen.findByText('You found 0 of 1.')).toBeInTheDocument();
});

test('a game without errors says so', async () => {
  const server = fakeServer();
  server.on('api/trainer/mistakes/1', () => ({ ...WALK, mistakes: [] }));
  renderAt('/train/mistakes/1');
  expect(await screen.findByText(/No mistakes or blunders/)).toBeInTheDocument();
  for (const way of screen.getAllByRole('link', { name: 'Back to the game' })) expect(way).toHaveAttribute('href', '/games/1');
});

test('an analyzed game with errors links to the walkthrough', async () => {
  const server = fakeServer();
  const detail: GameDetail = {
    initialFen: START, moves: WALK.moves, headers: { White: 'me', Black: 'Duke-BOT', Result: '0-1' },
    record: { id: 77, user_color: 'white', opponent: 'Duke-BOT' },
    analysis: { id: 77, scoring_version: SCORING_VERSION, moves: [{ ply: 3, san: 'd4', class: 'mistake', best: false, brilliant: false, accuracy: 40 }], worst_moves: [] },
  } as unknown as GameDetail;
  server.on('api/games/77', () => detail);
  renderAt('/games/77');
  fireEvent.click(await screen.findByRole('button', { name: 'More' }));
  expect(await screen.findByRole('menuitem', { name: 'Learn from mistakes' })).toHaveAttribute('href', '/train/mistakes/77');
});

const MASTER_GAME = {
  index: 0, master: 'Testmaster', name: 'Ann Tester', side: 'white', initialFen: START, white: 'Ann Tester', black: 'Bob Other',
  year: 1990, result: '1-0', event: 'Training', progress: null,
  moves: [{ uci: 'e2e4', san: 'e4' }, { uci: 'e7e5', san: 'e5' }, { uci: 'g1f3', san: 'Nf3' }],
};

test('guess the move scores each guess, pauses on a critical moment and saves the score', async () => {
  const server = fakeServer();
  server.on('api/trainer/masters/Testmaster/0', () => MASTER_GAME);
  server.on('api/trainer/guess', body => body?.move === body?.expected
    ? { exact: true, critical: false, san: 'e4', master: 'e2e4', master_san: 'e4', best: 'e2e4', best_san: 'e4', points: 10, loss: 0 }
    : { exact: false, critical: true, san: 'd4', master: 'g1f3', master_san: 'Nf3', best: 'g1f3', best_san: 'Nf3', points: 3, loss: 160 });
  server.on('api/trainer/masters/result', body => ({ best: body?.score, runs: 1, improved: true }));
  renderAt('/train/guess/Testmaster/0');
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
  expect(await screen.findByText(/What did Ann Tester play here/)).toBeInTheDocument();
  await move('White pawn on e2', 'Empty e4');
  expect(await screen.findByText(/Exactly what was played/)).toHaveTextContent('+10');
  expect(server.calls.find(c => c.path === 'api/trainer/guess')?.body).toMatchObject({ moves: [], move: 'e2e4', expected: 'e2e4' });
  // Black's reply plays itself, then it is White's turn again.
  await waitFor(() => expect(screen.getByRole('button', { name: 'White pawn on d2' })).toBeInTheDocument(), SLOW);
  await screen.findByText(/What did Ann Tester play here/, undefined, SLOW);
  await move('White pawn on d2', 'Empty d4');
  expect(await screen.findByText(/Critical moment/)).toHaveTextContent('Nf3 was the only good move here.');
  expect(screen.getByText(/Ann Tester played/)).toHaveTextContent('Your d4 is 160 cp worse. +3');
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('You scored 13 of 20 (65%).')).toBeInTheDocument();
  await waitFor(() => expect(server.calls.find(c => c.path === 'api/trainer/masters/result')?.body)
    .toEqual({ masterId: 'Testmaster', index: 0, score: 13, max: 20 }));
  expect(await screen.findByText('A new best for this game!')).toBeInTheDocument();
});

test('the master picker gives known legends a portrait and keeps imported names without one', async () => {
  fakeServer().on('api/masters', () => ({ masters: [
    { id: 'Carlsen', name: 'Magnus Carlsen', games: 4 }, { id: 'Testmaster', name: 'Ann Tester', games: 2 },
  ], missing: [] }));
  renderAt('/train/guess');
  const carlsen = await screen.findByRole('link', { name: /Magnus Carlsen/ });
  expect(carlsen.querySelector('img')).toHaveAttribute('src', 'art/legends/Carlsen.webp');
  expect(screen.getByRole('link', { name: /Ann Tester/ }).querySelector('img')).toBeNull();
});

test('legends list their games, searchable, with best scores', async () => {
  const server = fakeServer();
  server.on('api/masters', () => ({ masters: [{ id: 'Testmaster', name: 'Ann Tester', games: 2, wins: 1, draws: 0, losses: 1, peak: null, elo: 2500, rated: false, years: null }], missing: [] }));
  server.on('api/trainer/masters/Testmaster', () => ({ master: { id: 'Testmaster', name: 'Ann Tester' }, games: [
    { index: 0, white: 'Ann Tester', black: 'Bob Other', side: 'white', year: 1990, result: '1-0', event: 'Training', moves: 30, best: 42 },
    { index: 1, white: 'Cy Third', black: 'Ann Tester', side: 'black', year: 1991, result: '0-1', event: 'Open', moves: 20, best: null },
  ] }));
  renderAt('/train/guess');
  fireEvent.click(await screen.findByRole('link', { name: /Ann Tester/ }));
  expect(await screen.findByRole('link', { name: /Ann Tester – Bob Other/ })).toHaveTextContent('Best 42');
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search games' }), { target: { value: 'third' } });
  expect(screen.queryByRole('link', { name: /Bob Other/ })).toBeNull();
  expect(screen.getByRole('link', { name: /Cy Third – Ann Tester/ })).toHaveAttribute('href', '/train/guess/Testmaster/1');
});

test('an unfinished master game resumes the next unanswered move and score in the same tab', async () => {
  const server = fakeServer();
  server.on('api/trainer/masters/Testmaster/0', () => MASTER_GAME);
  server.on('api/trainer/guess', () => ({
    exact: true, critical: false, san: 'e4', master: 'e2e4', master_san: 'e4', best: 'e2e4', best_san: 'e4', points: 10, loss: 0,
  }));
  const first = renderAt('/train/guess/Testmaster/0');
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
  await move('White pawn on e2', 'Empty e4');
  await screen.findByRole('button', { name: 'Black pawn on e5' }, SLOW);
  first.unmount();
  renderAt('/train/guess/Testmaster/0');
  fireEvent.click(await screen.findByRole('button', { name: /Resume Ann Tester.*move 2/ }));
  expect(await screen.findByText('Score 10 / 10')).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'Black pawn on e5' })).toBeInTheDocument();
  expect(server.calls.filter(c => c.path === 'api/trainer/guess')).toHaveLength(1);
  sessionStorage.removeItem('torre-master-drill-v1');
});
