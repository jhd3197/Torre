import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import i18n from '../i18n';
import { betterWords, playedWords, runName, runOf, runQuery, tellingReply } from '../components/mistakes/row';
import { resetAiStatus } from '../lib/ai';
import { fakeServer, playMove, renderAt, START } from '../test/harness';
import type { DrillAnswer, DrillCard, DrillDeck } from '../types';

const card: DrillCard = {
  id: '7:12', game_id: 7, ply: 12, fen: START, class: 'blunder', move_number: 6, opponent: 'Duke-BOT', date: '2026.09.05',
  played: 'Qh5', played_uci: 'd1h5', win_before: 62, win_after: 31,
};
const place = (id: string, status: DrillDeck['row'][number]['status'] = null) => ({ id, status, opponent: `Rival ${id}` });
const deck = (extra: Partial<DrillDeck> = {}): DrillDeck => ({
  total: 5, learned: 0, due: 0, new: 5, new_total: 5, new_per_day: 10, next_due: null, card,
  row: [place('7:12'), place('8:20')], xp: 0, solved: 0, more: 0, ...extra,
});
const answer = (extra: Partial<DrillAnswer> = {}): DrillAnswer => ({
  correct: false, verdict: 'blunder', san: 'd4', best_san: 'e4', best: 'e2e4', played: 'Qh5', game_id: 7, ply: 12, win: 40,
  why: { best_wins: null, reply: 'g8f6', reply_san: 'Nf6', reply_wins: 'q' }, next_review: new Date(Date.now() + 6e5).toISOString(),
  next: deck({ row: [place('7:12', 'missed'), place('8:20')] }), ...extra,
});
const t = i18n.getFixedT('en', 'train');

describe('what Rooky says', () => {
  test('the better move by what it wins, then what the old one cost', () => {
    expect(betterWords(card, answer(), t)).toEqual(['Better was e4.', 'After Qh5 they play Nf6 and win the queen.']);
    expect(betterWords(card, answer({ correct: true, verdict: 'best', san: 'e4', why: { best_wins: 'n', reply: null, reply_san: null, reply_wins: null } }), t))
      .toEqual(['Right! e4 wins a knight.', 'Qh5 took your chances from 62% to 31%.']);
    expect(betterWords({ ...card, mate: 2 }, answer({ why: null }), t)[0]).toBe('Better was e4: it leads to checkmate.');
  });

  test('the rule of a weakness goes with the move that would have used it, never with a tactic you allowed', () => {
    const why = { best_wins: null, reply: 'g8f6', reply_san: 'Nf6', reply_wins: null, skill: 'fork', rule: 'Look for forks.' };
    expect(betterWords(card, answer({ why: { ...why, kind: 'missed' } }), t)).toEqual(['Better was e4.', 'Look for forks.']);
    expect(betterWords(card, answer({ why: { ...why, kind: 'allowed' } }), t)).not.toContain('Look for forks.');
  });

  test('about the old move: the known tactic, else what it lost, and the answer that shows it', () => {
    const line = 'That let them fork your king and rook.';
    const allowed = answer({ why: { best_wins: null, reply: 'g8f6', reply_san: 'Nf6', reply_wins: null, kind: 'allowed', line } });
    expect(playedWords(card, allowed, t)).toEqual([line]);
    expect(tellingReply(allowed)).toBe('g8f6');
    expect(playedWords(card, answer(), t)).toEqual(['After Qh5 they play Nf6 and win the queen.']);
    expect(tellingReply(answer({ why: { best_wins: null, reply: 'g8f6', reply_san: 'Nf6', reply_wins: 'p' } }))).toBeNull();
  });

  test('the address says which row it is', () => {
    expect(runOf(new URLSearchParams('skill=fork'))).toEqual({ skill: 'fork' });
    expect(runOf(new URLSearchParams('phase=nowhere'))).toEqual({});
    expect(runQuery({ phase: 'endgame' })).toBe('phase=endgame');
    expect(runName({ skill: 'fork' }, deck({ title: 'Forks' }), t)).toBe('Forks');
    expect(runName({}, deck(), t)).toBeNull();
  });
});

test('a miss shows the better move, the old one on request, and goes on to the next position', async () => {
  const server = fakeServer();
  server.on('api/drills', () => deck());
  server.on('api/drills/answer', () => answer({ next: deck({ card: { ...card, id: '8:20', opponent: 'Rival', move_number: 10 }, row: [place('7:12', 'missed'), place('8:20')] }) }));
  renderAt('/train');
  // The board and the question are there at once, with the move from the game.
  expect(await screen.findByText('You played Qh5.')).toBeInTheDocument();
  expect(screen.getByText('Move 6 against Duke-BOT')).toBeInTheDocument();
  expect(within(screen.getByRole('list', { name: 'The positions of this round' })).getAllByRole('listitem').map(item => item.textContent))
    .toEqual([expect.stringContaining('on the board'), expect.stringContaining('still to come')]);
  await playMove('White pawn on d2', 'Empty d4');
  expect(await screen.findByText('Better was e4.', {}, { timeout: 4000 })).toBeInTheDocument();
  expect(server.calls.find(call => call.path === 'api/drills/answer')?.body).toEqual({ id: '7:12', move: 'd2d4' });
  fireEvent.click(screen.getByRole('button', { name: /Your move in the game/ }));
  expect(await screen.findByText('After Qh5 they play Nf6 and win the queen.')).toBeInTheDocument();
  // The review gives the answer away, so its link waits for yours.
  expect(screen.getByRole('link', { name: 'Move 6 against Duke-BOT' })).toHaveAttribute('href', '/games/7/12');
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('Move 10 against Rival')).toBeInTheDocument();
  expect(screen.getByText(/comes again at the end/)).toBeInTheDocument();
});

test('"Show me" counts as playing the same move again', async () => {
  const server = fakeServer();
  server.on('api/drills', () => deck());
  server.on('api/drills/answer', () => answer({ san: 'Qh5' }));
  renderAt('/train');
  fireEvent.click(await screen.findByRole('button', { name: 'Show me' }));
  expect(await screen.findByText('Better was e4.', {}, { timeout: 4000 })).toBeInTheDocument();
  expect(server.calls.find(call => call.path === 'api/drills/answer')?.body).toEqual({ id: '7:12', move: 'd1h5' });
});

test('the coach explains the move from the game once you have answered', async () => {
  resetAiStatus();
  const server = fakeServer();
  server.on('api/drills', () => deck());
  server.on('api/ai/status?feature=explain', () => ({ available: true }));
  server.on('api/explain', body => (body?.cachedOnly ? { answer: null } : { answer: { text: 'Qh5 hangs the queen.' } }));
  server.on('api/drills/answer', () => answer());
  renderAt('/train');
  fireEvent.click(await screen.findByRole('button', { name: 'Show me' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Why was Qh5 a mistake?' }, { timeout: 4000 }));
  expect(await screen.findByText('Qh5 hangs the queen.', {}, { timeout: 4000 })).toBeInTheDocument();
  expect(server.calls.filter(call => call.path === 'api/explain').map(call => call.body)).toEqual([
    { fen: START, move: 'Qh5', cachedOnly: true }, { fen: START, move: 'Qh5' }]);
  resetAiStatus();
});

describe('the end of a row', () => {
  const done = (extra: Partial<DrillDeck> = {}) => deck({ card: null, row: [place('7:12', 'right'), place('8:20', 'fixed')], xp: 20, solved: 9, total: 23, more: 5, ...extra });

  test('everything fixed: what it gave, how far you are, and a further row', async () => {
    const server = fakeServer();
    server.on('api/drills', () => done());
    server.on('api/drills/more', () => deck());
    renderAt('/train');
    expect(await screen.findByRole('heading', { name: 'All 2 fixed' })).toBeInTheDocument();
    expect(screen.getByText('9 of 23 mistakes from your games are fixed.')).toBeInTheDocument();
    expect(screen.getByText('+20')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '5 more' }));
    expect(await screen.findByText('You played Qh5.')).toBeInTheDocument();
  });

  test('a row about one weakness leads back to the coach', async () => {
    const server = fakeServer();
    server.on('api/drills?skill=fork', () => done({ title: 'Forks', row: [place('7:12', 'right'), place('8:20', 'later')] }));
    renderAt('/train?skill=fork');
    expect(await screen.findByRole('heading', { name: '1 of 2 fixed' })).toBeInTheDocument();
    expect(screen.getByText('9 of 23 mistakes of this kind are fixed.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Coach' })).toHaveClass('primary');
  });
});

test('without a mistake it says what will wait here, and how to get games in', async () => {
  fakeServer().on('api/drills', () => deck({ total: 0, new: 0, new_total: 0, card: null, row: [] }));
  renderAt('/train');
  expect(await screen.findByRole('heading', { name: 'Nothing to fix yet' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Play a game' })).toHaveAttribute('href', '/play/bots');
  expect(screen.getByRole('link', { name: 'Bring in games' })).toHaveAttribute('href', '/import');
});

test('when all is fixed for now it says when the next one comes back', async () => {
  fakeServer().on('api/drills', () => deck({ card: null, row: [], next_due: new Date(Date.now() + 26 * 3600e3).toISOString() }));
  renderAt('/train');
  expect(await screen.findByRole('heading', { name: 'All fixed for today' })).toBeInTheDocument();
  expect(screen.getByText(/The next one comes back/)).toBeInTheDocument();
});

test('a load that failed says so and tries again', async () => {
  let broken = true;
  fakeServer().on('api/drills', () => { if (broken) throw new Error('offline'); return deck(); });
  renderAt('/train');
  expect(await screen.findByRole('alert')).toHaveTextContent('Your positions did not load.');
  broken = false;
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); });
  await waitFor(() => expect(screen.getByText('You played Qh5.')).toBeInTheDocument());
});
