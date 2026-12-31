import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, playMove, renderAt, START } from '../test/harness';
import { loadPlay, savePlay, type PlaySave } from '../lib/storage';
import { availableMove, rememberMove } from '../lib/returnMove';
import { puzzlePath } from '../lib/routes';

const loss: PlaySave = {
  initialFen: START, playerColor: 'white', level: 4, result: '0-1', resigned: true,
  moves: [{ uci: 'g1f3', san: 'Nf3' }, { uci: 'd7d5', san: 'd5' }], botId: 'granny-rose',
};

test('a one-move retry survives leaving the results and disappears once solved, without another game save', async () => {
  const server = fakeServer();
  server.on('api/played/moment', () => ({ moment: {
    goal: 'defend', fen: START, played: 'g1f3', choices: { g1f3: 'Nf3', e2e4: 'e4' },
    replies: { g1f3: { uci: 'd7d5', san: 'd5' } }, answers: ['e2e4'],
  } }));
  savePlay(loss);
  const game = renderAt('/play');
  await screen.findByText('Can you stop mate in one?');
  const saved = loadPlay();
  expect(availableMove(saved)).toBeGreaterThan(0);
  game.unmount();
  const home = renderAt('/');
  fireEvent.click(await screen.findByRole('link', { name: /Try one move against/ }));
  await playMove('White pawn on e2', 'Empty e4');
  expect(await screen.findByText(/You stopped every immediate checkmate/)).toBeInTheDocument();
  fireEvent.click(screen.getByText(/Back to results/));
  expect(await within(await screen.findByRole('dialog')).findByText('Rematch')).toBeVisible();
  expect(availableMove(loadPlay())).toBe(0);
  expect(loadPlay()).toEqual(saved);
  expect(server.calls.filter(c => c.path === 'api/played')).toHaveLength(1);
  home.unmount();
});

test('a replacement game takes precedence over the last retry and due tasks', async () => {
  const server = fakeServer();
  server.on('api/puzzles', () => ({ review_id: 'due', themes: [] }));
  rememberMove({ ...loss, rewarded: true, gameId: 'old' });
  savePlay({ initialFen: START, moves: [], result: null, level: 4, playerColor: 'white' });
  const { container } = renderAt('/');
  expect(await screen.findByRole('link', { name: /Continue.*Stockfish|Stockfish.*Continue/i })).toHaveAttribute('href', '/play');
  expect(container.querySelector('.home-recall')).toBeNull();
});

test('the current Story lesson keeps its step and Story navigation on return', async () => {
  const server = fakeServer();
  server.on('api/lessons', () => ({ lessons: [
    { slug: 'first', title: 'The pieces', category: 'basics', step: 2, steps: 4, updated: '2026-12-29' },
  ] }));
  renderAt('/');
  expect((await screen.findByText('Continue The pieces')).closest('a')).toHaveAttribute('href', '/story/lesson/first/3');
});

test('a newer puzzle session resumes its last playable theme ahead of an older lesson', async () => {
  const server = fakeServer();
  server.on('api/lessons', () => ({ lessons: [
    { slug: 'first', category: 'basics', step: 2, steps: 4, updated: '2026-12-28' },
  ] }));
  server.on('api/puzzles', () => ({
    recent: [{ themes: ['Forks'], at: '2026-12-29' }],
    themes: [{ slug: 'pin', title: 'Pins', attempted: 15, count: 20 }, { slug: 'fork', title: 'Forks', attempted: 1, count: 20 }],
  }));
  const { container } = renderAt('/');
  await waitFor(() => expect(container.querySelector('.home-recall')).toHaveAttribute('href', puzzlePath('fork')));
});

test.each([
  [{ source: 'lesson', lesson_title: 'Knight forks' }, 'Review a lesson move', '/train?only=lessons'],
  [{ opponent: 'Taylor' }, 'Revisit a move from your game', '/train'],
] as const)('suggests a real scheduled exercise from %o', async (card, label, to) => {
  const server = fakeServer();
  server.on('api/lessons', () => ({ lessons: [{ slug: 'fork', category: 'tactics', completed: '2026-12-29' }] }));
  server.on('api/drills', () => ({ card }));
  renderAt('/');
  expect((await screen.findByText(label)).closest('a')).toHaveAttribute('href', to);
});
