import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { meetings, recordMeeting } from '../lib/rivalry';
import { recordStars } from '../lib/stars';
import { loadPlay, savePlay } from '../lib/storage';
import { fakeServer, playMove, renderAt, START } from '../test/harness';

test('existing stars unlock character challenges without blocking Classic or Adaptive', async () => {
  const server = fakeServer();
  recordStars('granny-rose', 1);
  renderAt('/play/bots/always?bot=granny-rose');
  fireEvent.click(await screen.findByRole('button', { name: 'More options' }));
  const select = screen.getByLabelText('Match style');
  expect(select).toHaveValue('classic');
  expect(within(select).getByText('Adaptive')).toBeEnabled();
  expect(within(select).getByText(/All-out attack/)).toBeDisabled();
  fireEvent.change(select, { target: { value: 'fortress' } });
  fireEvent.click(screen.getByText('Black', { selector: 'button' }));
  fireEvent.click(screen.getByRole('button', { name: /Start game/ }));
  await waitFor(() => expect(server.calls.find(call => call.path === 'api/engine')?.body).toMatchObject({
    play: true, style: { quirk: 'fortress', chance: 0.85 }, elo: 2600,
  }));
  expect(loadPlay()?.rivalMode).toBe('fortress');
});

test('adaptive play is opt-in and applies the latest result only on rematch', async () => {
  fakeServer();
  recordMeeting('granny-rose', 'earlier', 'loss');
  savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }], playerColor: 'white', level: 4,
    result: '1-0', resigned: true, botId: 'granny-rose', elo: 2525, rivalMode: 'adaptive' });
  renderAt('/play');
  expect(await screen.findByText(/New match style unlocked/)).toBeInTheDocument();
  expect(loadPlay()?.elo).toBe(2525);
  expect(meetings('granny-rose')).toHaveLength(2);
  fireEvent.click(within(screen.getByRole('dialog')).getByText('Rematch'));
  await waitFor(() => expect(loadPlay()).toMatchObject({ moves: [], elo: 2600, rivalMode: 'adaptive', result: null }));
  expect(await screen.findByText(/I remember that win/)).toBeInTheDocument();
});

test('the turning point compares the reply and best line, accepts alternatives, and leaves the completed game alone', async () => {
  const server = fakeServer();
  server.on('api/played/report', () => ({
    phases: { opening: { you: null, bot: null }, middlegame: { you: null, bot: null }, endgame: { you: null, bot: null } },
    overall: { you: null, bot: null }, slips: [], luckySlips: 0, ratings: {},
    retry: { ply: 1, san: 'Nf3', class: 'mistake', fen: START, played: 'g1f3',
      line: { cp: 32, mate: null, moves: ['e4', 'e5', 'Nf3'], uci: ['e2e4', 'e7e5', 'g1f3'] },
      answer: { cp: -10, mate: null, moves: ['d5'], uci: ['d7d5'] } },
  }));
  server.on('api/judge', () => ({ verdict: 'good', line: ['d4', 'Nf6'], uci: ['d2d4', 'g8f6'], loss: 8 }));
  savePlay({ initialFen: START, moves: [{ uci: 'g1f3', san: 'Nf3' }, { uci: 'd7d5', san: 'd5' }],
    playerColor: 'white', level: 4, result: '0-1', resigned: true, botId: 'granny-rose', elo: 2600 });
  renderAt('/play');
  fireEvent.click(await screen.findByText('Find a better move than Nf3'));
  const finalGame = loadPlay();
  fireEvent.click(await screen.findByText('Your move · Nf3'));
  expect(await screen.findByText(/d5 is the engine/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Try again'));
  await playMove('White pawn on e2', 'Empty e4');
  expect(await screen.findByText(/You found e4/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('e5'));
  expect(await screen.findByRole('button', { name: 'Black pawn on e5' })).toBeInTheDocument();
  fireEvent.click(screen.getByText('Find the next move'));
  await playMove('White knight on g1', 'Empty f3');
  expect(await screen.findByText(/You found Nf3/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Start over'));
  await playMove('White pawn on d2', 'Empty d4');
  expect(await screen.findByText(/That works too/)).toBeInTheDocument();
  expect(server.calls.find(call => call.path === 'api/judge')?.body).toMatchObject({ move: 'd2d4', expected: 'e2e4' });
  fireEvent.click(screen.getByText(/Back to results/));
  expect(await screen.findByText('Find a better move than Nf3')).toBeInTheDocument();
  expect(server.calls.filter(call => call.path === 'api/played/report')).toHaveLength(1);
  expect(server.calls.filter(call => call.path === 'api/played')).toHaveLength(1);
  expect(loadPlay()).toEqual(finalGame);
});

test('one-turn review accepts another verified defense and preserves the finished game', async () => {
  const server = fakeServer();
  server.on('api/played/moment', () => ({ moment: {
    goal: 'defend', fen: START, played: 'g1f3', choices: { g1f3: 'Nf3', e2e4: 'e4', d2d4: 'd4' },
    replies: { g1f3: { uci: 'd7d5', san: 'd5' } }, answers: ['e2e4', 'd2d4'],
  } }));
  savePlay({ initialFen: START, moves: [{ uci: 'g1f3', san: 'Nf3' }, { uci: 'd7d5', san: 'd5' }],
    playerColor: 'white', level: 4, result: '0-1', resigned: true, botId: 'granny-rose', elo: 2600 });
  renderAt('/play');
  fireEvent.click(await screen.findByText('Can you stop mate in one?'));
  const saved = loadPlay();
  await playMove('White pawn on d2', 'Empty d4');
  expect(await screen.findByText(/You stopped every immediate checkmate/)).toBeInTheDocument();
  fireEvent.click(screen.getByText(/Back to results/));
  expect(await within(await screen.findByRole('dialog')).findByText('Rematch')).toBeInTheDocument();
  expect(loadPlay()).toEqual(saved);
  expect(server.calls.filter(c => c.path === 'api/played')).toHaveLength(1);
});
